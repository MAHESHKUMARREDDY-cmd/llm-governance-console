"""RBAC + partner tenancy tests.

Runs against the same local app used by test_api.py (AUTH_ENABLED=false
unless a test monkeypatches app.security to exercise real tokens).
"""

import base64
import json
import os
import subprocess
import sys
import textwrap
import time
import uuid
from pathlib import Path

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

os.environ.setdefault("AUTH_ENABLED", "false")

import app.security as security
from app.main import app
from app.security import ROLE_PERMISSIONS, identity_from_oidc_claims

client = TestClient(app)


def test_catalog_and_me_local_development():
    me = client.get("/api/access-control/me")
    assert me.status_code == 200
    data = me.json()
    assert data["role"] == "admin"  # legacy local-development identity preserved
    assert data["tier"] == "global_admin"
    assert data["audience"] == "internal"
    assert "access.grant" in data["permissions"]

    catalog = client.get("/api/access-control/catalog")
    assert catalog.status_code == 200
    assert set(catalog.json()["tiers"]) == {
        "global_admin", "super_admin", "system_admin", "standard_admin", "standard_user",
    }


def test_tier_permission_matrix():
    # System Admin operates infrastructure but does not manage business data.
    assert "infrastructure.operate" in ROLE_PERMISSIONS["system_admin"]
    assert "subscription.manage" not in ROLE_PERMISSIONS["system_admin"]
    assert "identity.manage" not in ROLE_PERMISSIONS["system_admin"]
    # Super Admin governs the organization but cannot touch root config.
    assert "system.configure" not in ROLE_PERMISSIONS["super_admin"]
    assert "tenant.manage" not in ROLE_PERMISSIONS["super_admin"]
    assert "backup.restore" not in ROLE_PERMISSIONS["super_admin"]
    # Standard User is read-only.
    assert "inventory.read" in ROLE_PERMISSIONS["standard_user"]
    assert "inventory.manage" not in ROLE_PERMISSIONS["standard_user"]


def test_oidc_claims_mapping():
    identity = identity_from_oidc_claims({"sub": "user-1", "roles": ["system_admin"]})
    assert identity["tier"] == "system_admin"
    assert identity["audience"] == "internal"

    fallback = identity_from_oidc_claims({"sub": "user-2", "roles": ["something_else"]})
    assert fallback["tier"] == "standard_user"


def test_role_assignment_grant_revoke_and_audit():
    subject = f"oidc-{uuid.uuid4().hex[:8]}"
    created = client.post("/api/access-control/role-assignments", json={
        "subject": subject, "tier": "standard_admin", "scope_type": "module", "scope_id": "vm",
    })
    assert created.status_code == 201
    assignment_id = created.json()["id"]

    audit = client.get("/api/access-control/audit")
    assert audit.status_code == 200
    assert any(event["action"] == "role_assignment.create" for event in audit.json())

    revoked = client.delete(f"/api/access-control/role-assignments/{assignment_id}")
    assert revoked.status_code == 204


def test_admin_password_reset_by_email_is_not_shadowed():
    """PATCH /api/users/reset-password-by-email must reach its own handler.

    FastAPI matches routes in registration order, so a literal path declared
    after PATCH /api/users/{user_id} is read as a user id and fails with 422.
    """
    email = f"reset-{uuid.uuid4().hex[:8]}@example.com"
    created = client.post("/api/users", json={"email": email, "name": "Reset Target"})
    assert created.status_code == 201

    weak = client.patch("/api/users/reset-password-by-email", json={
        "email": email, "password": "weakpass1",
    })
    assert weak.status_code == 400  # policy error, not a path-parsing 422
    assert "valid integer" not in weak.text

    reset = client.patch("/api/users/reset-password-by-email", json={
        "email": email, "password": "Reset-Target-2026!",
    })
    assert reset.status_code == 200, reset.text
    assert reset.json()["email"] == email
    assert reset.json()["must_change_password"] is True

    missing = client.patch("/api/users/reset-password-by-email", json={
        "email": f"missing-{uuid.uuid4().hex[:8]}@example.com", "password": "Reset-Target-2026!",
    })
    assert missing.status_code == 404


def test_self_grant_blocked():
    response = client.post("/api/access-control/role-assignments", json={
        "subject": "local-development", "tier": "global_admin",
    })
    assert response.status_code == 403


def test_grant_to_nonexistent_email_user_rejected():
    """Email subjects must be existing accounts; OIDC subjects may pre-grant.

    Regression: the AccessControl UI allowed granting a tier to any typed
    email (e.g. temp@llm.com with no User row), after which password reset
    for that subject failed with "User not found" — an orphan assignment.
    """
    missing = f"missing-{uuid.uuid4().hex[:8]}@example.com"
    rejected = client.post("/api/access-control/role-assignments", json={
        "subject": missing, "tier": "standard_user",
    })
    assert rejected.status_code == 404

    email = f"grantee-{uuid.uuid4().hex[:8]}@example.com"
    created_user = client.post("/api/users", json={"email": email, "name": "Grantee"})
    assert created_user.status_code == 201

    granted = client.post("/api/access-control/role-assignments", json={
        "subject": email, "tier": "standard_user",
    })
    assert granted.status_code == 201, granted.text
    assert granted.json()["subject"] == email


def _enable_token_auth(monkeypatch, **tokens):
    monkeypatch.setattr(security, "AUTH_ENABLED", True)
    for name in [
        "ADMIN_AUTH_TOKEN", "VIEWER_AUTH_TOKEN", "GLOBAL_ADMIN_AUTH_TOKEN",
        "SUPER_ADMIN_AUTH_TOKEN", "SYSTEM_ADMIN_AUTH_TOKEN",
        "STANDARD_ADMIN_AUTH_TOKEN", "STANDARD_USER_AUTH_TOKEN", "PARTNER_AUTH_TOKEN",
    ]:
        monkeypatch.setattr(security, name, tokens.get(name, ""))


def test_legacy_admin_and_viewer_tokens(monkeypatch):
    _enable_token_auth(monkeypatch, ADMIN_AUTH_TOKEN="legacy-admin", VIEWER_AUTH_TOKEN="legacy-viewer")
    admin = {"Authorization": "Bearer legacy-admin"}
    viewer = {"Authorization": "Bearer legacy-viewer"}

    assert client.get("/api/access-control/me", headers=admin).json()["tier"] == "global_admin"
    assert client.get("/api/access-control/me", headers=viewer).json()["tier"] == "standard_user"

    denied = client.post("/api/users", headers=viewer, json={
        "email": f"viewer-{uuid.uuid4().hex[:8]}@example.com", "name": "Viewer",
    })
    assert denied.status_code == 403

    allowed = client.post("/api/users", headers=admin, json={
        "email": f"admin-{uuid.uuid4().hex[:8]}@example.com", "name": "Admin",
    })
    assert allowed.status_code == 201


def test_system_admin_tier_token_scope(monkeypatch):
    _enable_token_auth(monkeypatch, SYSTEM_ADMIN_AUTH_TOKEN="sys-token")
    headers = {"Authorization": "Bearer sys-token"}

    server = client.post("/api/ollama/servers", headers=headers, json={
        "name": f"sys-{uuid.uuid4().hex[:6]}",
        "url": f"http://localhost:{12000 + int(uuid.uuid4().hex[:3], 16) % 500}",
    })
    assert server.status_code == 201  # inventory.manage granted

    platform = client.post("/api/platforms", headers=headers, json={
        "platform": "openai", "account_name": f"Sys Test {uuid.uuid4().hex[:6]}",
    })
    assert platform.status_code == 403  # subscription.manage not granted


def test_partner_tenant_isolation(monkeypatch):
    suffix = uuid.uuid4().hex[:8]
    tenant = client.post("/api/access-control/tenants", json={
        "name": f"Partner {suffix}", "slug": f"partner-{suffix}", "status": "active",
    })
    assert tenant.status_code == 201
    tenant_id = tenant.json()["id"]

    member = client.post(f"/api/access-control/tenants/{tenant_id}/members", json={
        "subject": "partner-token", "partner_role": "tenant_owner",
    })
    assert member.status_code == 201

    _enable_token_auth(monkeypatch, ADMIN_AUTH_TOKEN="legacy-admin", PARTNER_AUTH_TOKEN="partner-secret")
    partner = {"Authorization": "Bearer partner-secret"}
    admin = {"Authorization": "Bearer legacy-admin"}

    mine = client.get("/api/partner/me/tenants", headers=partner)
    assert mine.status_code == 200
    assert any(t["tenant_id"] == tenant_id for t in mine.json())

    summary = client.get(f"/api/partner/tenants/{tenant_id}/summary", headers=partner)
    assert summary.status_code == 200
    assert summary.json()["your_role"] == "tenant_owner"

    # Cross-tenant / unknown tenant: identical 404, no existence leak.
    assert client.get("/api/partner/tenants/999999/summary", headers=partner).status_code == 404

    # Audiences are disjoint in both directions.
    assert client.get("/api/users", headers=partner).status_code == 403
    assert client.get("/api/partner/me/tenants", headers=admin).status_code == 403

    # Tenant owner manages members inside their own tenant only.
    invited = client.post(f"/api/partner/tenants/{tenant_id}/members", headers=partner, json={
        "subject": f"partner-user-{suffix}", "partner_role": "tenant_viewer",
    })
    assert invited.status_code == 201


def _b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def _uint_b64(value: int) -> str:
    return _b64url(value.to_bytes((value.bit_length() + 7) // 8, "big"))


def _make_rsa_jwks():
    from cryptography.hazmat.primitives.asymmetric import rsa

    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    numbers = key.public_key().public_numbers()
    jwk = {
        "kty": "RSA", "kid": "test-key-1", "use": "sig", "alg": "RS256",
        "n": _uint_b64(numbers.n), "e": _uint_b64(numbers.e),
    }
    return key, jwk


def _sign_jwt(key, claims: dict, kid: str = "test-key-1", header_overrides: dict | None = None) -> str:
    from cryptography.hazmat.primitives import hashes
    from cryptography.hazmat.primitives.asymmetric import padding

    header = {"alg": "RS256", "typ": "JWT", "kid": kid}
    header.update(header_overrides or {})
    head = _b64url(json.dumps(header, separators=(",", ":")).encode())
    body = _b64url(json.dumps(claims, separators=(",", ":")).encode())
    signing_input = f"{head}.{body}".encode()
    if header["alg"] == "none":
        signature = b""
    else:
        signature = key.sign(signing_input, padding.PKCS1v15(), hashes.SHA256())
    return f"{head}.{body}.{_b64url(signature)}"


def _configure_oidc(monkeypatch, jwk: dict) -> None:
    monkeypatch.setattr(security, "OIDC_ISSUER", "https://issuer.example")
    monkeypatch.setattr(security, "OIDC_AUDIENCE", "gov-api")
    monkeypatch.setattr(security, "OIDC_PARTNER_AUDIENCE", "gov-partner")
    monkeypatch.setattr(security, "OIDC_JWKS_URL", "")
    monkeypatch.setattr(security, "_fetch_jwks", lambda url: [jwk])
    monkeypatch.setattr(security, "_oidc_jwks_cache", {"keys": [], "fetched_at": 0.0})


def _oidc_claims(**overrides) -> dict:
    now = int(time.time())
    claims = {
        "sub": "oidc-user-1",
        "iss": "https://issuer.example",
        "aud": "gov-api",
        "iat": now,
        "exp": now + 600,
        "roles": ["standard_admin"],
    }
    claims.update(overrides)
    return claims


def test_oidc_jwks_rs256_verification(monkeypatch):
    from app.security import verify_oidc_token

    key, jwk = _make_rsa_jwks()
    _configure_oidc(monkeypatch, jwk)

    claims, audience = verify_oidc_token(_sign_jwt(key, _oidc_claims()))
    assert audience == "internal"
    assert identity_from_oidc_claims(claims, audience)["tier"] == "standard_admin"

    partner_claims, partner_audience = verify_oidc_token(
        _sign_jwt(key, _oidc_claims(aud="gov-partner", roles=["global_admin"]))
    )
    assert partner_audience == "partner"
    # Partner-audience claims never map to an internal tier, whatever roles say.
    assert identity_from_oidc_claims(partner_claims, partner_audience)["audience"] == "partner"

    expired = _oidc_claims(exp=int(time.time()) - 3600)
    with pytest.raises(HTTPException) as exc:
        verify_oidc_token(_sign_jwt(key, expired))
    assert exc.value.status_code == 401

    with pytest.raises(HTTPException) as exc:
        verify_oidc_token(_sign_jwt(key, _oidc_claims(aud="some-other-api")))
    assert exc.value.status_code == 401

    # Signed by a different key under the same kid: signature must fail.
    other_key, _ = _make_rsa_jwks()
    with pytest.raises(HTTPException) as exc:
        verify_oidc_token(_sign_jwt(other_key, _oidc_claims()))
    assert exc.value.status_code == 401

    # alg=none is rejected before any key lookup.
    none_token = _sign_jwt(key, _oidc_claims(), header_overrides={"alg": "none"})
    with pytest.raises(HTTPException) as exc:
        verify_oidc_token(none_token)
    assert exc.value.status_code == 401


def test_scoped_user_reads_for_non_manager(monkeypatch):
    suffix = uuid.uuid4().hex[:8]
    email_a = f"scoped-a-{suffix}@example.com"
    email_b = f"scoped-b-{suffix}@example.com"
    user_a = client.post("/api/users", json={"email": email_a, "name": "Scoped A"}).json()
    user_b = client.post("/api/users", json={"email": email_b, "name": "Scoped B"}).json()

    key, jwk = _make_rsa_jwks()
    _configure_oidc(monkeypatch, jwk)
    _enable_token_auth(monkeypatch)  # AUTH_ENABLED=true, no static tokens
    token = _sign_jwt(key, _oidc_claims(sub="user-a-sub", email=email_a))
    headers = {"Authorization": f"Bearer {token}"}

    # Standard Admin has identity.read but not identity.manage: the users
    # collection is scoped to the record linked by the verified email claim.
    users = client.get("/api/users", headers=headers)
    assert users.status_code == 200
    assert [u["email"] for u in users.json()] == [email_a]

    assignments = client.get("/api/users/assignments", headers=headers)
    assert assignments.status_code == 200
    assert all(a["user_id"] == user_a["id"] for a in assignments.json())

    # Another user's assignments are indistinguishable from a missing user.
    other = client.get(f"/api/users/{user_b['id']}/assignments", headers=headers)
    assert other.status_code == 404
    assert client.get(f"/api/users/{user_a['id']}/assignments", headers=headers).status_code == 200


def test_partner_app_surface_separation_in_subprocess():
    # partner_app mutates the shared app router on import, so exercise both
    # surfaces in fresh subprocesses instead of disturbing this process's app.
    backend_dir = str(Path(__file__).resolve().parents[1])
    env = {**os.environ, "AUTH_ENABLED": "false"}

    def routes_in_subprocess(snippet: str, extra_env: dict | None = None) -> set[str]:
        result = subprocess.run(
            [sys.executable, "-c", textwrap.dedent(snippet)],
            cwd=backend_dir, env={**env, **(extra_env or {})},
            capture_output=True, text=True, timeout=120,
        )
        assert result.returncode == 0, result.stderr
        return set(json.loads(result.stdout.strip().splitlines()[-1]))

    partner_paths = routes_in_subprocess("""
        from app.partner_app import app
        import json
        print(json.dumps(sorted({r.path for r in app.router.routes})))
    """)
    assert "/api/health" in partner_paths
    assert any(p.startswith("/api/partner/") for p in partner_paths)
    assert all(p == "/api/health" or p.startswith("/api/partner/") for p in partner_paths)

    internal_paths = routes_in_subprocess("""
        from app.main import app
        import json
        print(json.dumps(sorted({r.path for r in app.router.routes})))
    """, extra_env={"APP_SURFACE": "internal"})
    assert "/api/health" in internal_paths
    assert any(p.startswith("/api/access-control/") for p in internal_paths)
    assert not any(p.startswith("/api/partner/") for p in internal_paths)


def test_rls_context_noop_on_sqlite():
    from sqlalchemy.orm import Session

    from app.main import _rls_context, engine

    if engine.dialect.name == "postgresql":
        pytest.skip("RLS context is a real no-op only asserted on SQLite")
    with Session(engine) as session:
        _rls_context(session, bypass=True)
        _rls_context(session, tenant_id=1, subject="someone")


if __name__ == "__main__":
    raise SystemExit(pytest.main([__file__, "-q"]))
