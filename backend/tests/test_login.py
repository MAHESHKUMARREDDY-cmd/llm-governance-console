"""Local username/password login tests.

Users are created through the normal identity API while AUTH_ENABLED=false
(local-development admin), then auth is switched on via monkeypatch to
exercise /api/auth/login and the signed login tokens it issues.
"""

import os
import uuid

import pytest
from fastapi.testclient import TestClient

os.environ.setdefault("AUTH_ENABLED", "false")

import app.security as security
from app.main import app

client = TestClient(app)


def _enable_auth(monkeypatch):
    monkeypatch.setattr(security, "AUTH_ENABLED", True)
    monkeypatch.setattr(security, "AUTH_TOKEN_SECRET", "test-login-secret")
    for name in [
        "ADMIN_AUTH_TOKEN", "VIEWER_AUTH_TOKEN", "GLOBAL_ADMIN_AUTH_TOKEN",
        "SUPER_ADMIN_AUTH_TOKEN", "SYSTEM_ADMIN_AUTH_TOKEN",
        "STANDARD_ADMIN_AUTH_TOKEN", "STANDARD_USER_AUTH_TOKEN", "PARTNER_AUTH_TOKEN",
    ]:
        monkeypatch.setattr(security, name, "")


def _create_user(email, *, role="admin", password="Correct-Horse-1", name="Login User"):
    payload = {"email": email, "name": name, "role": role}
    if password is not None:
        payload["password"] = password
    response = client.post("/api/users", json=payload)
    assert response.status_code == 201, response.text
    return response.json()


def test_internal_password_login(monkeypatch):
    email = f"login-admin-{uuid.uuid4().hex[:8]}@example.com"
    created = _create_user(email, role="admin")
    # Password material must never be serialized back.
    assert "password" not in created and "password_hash" not in created
    listed = client.get("/api/users").json()
    assert all("password" not in u and "password_hash" not in u for u in listed)

    _enable_auth(monkeypatch)

    wrong = client.post("/api/auth/login", json={"email": email, "password": "Wrong-Password-1"})
    assert wrong.status_code == 401
    assert wrong.json()["detail"] == "Invalid email or password"

    unknown = client.post("/api/auth/login", json={"email": f"ghost-{uuid.uuid4().hex[:8]}@example.com",
                                                   "password": "Correct-Horse-1"})
    assert unknown.status_code == 401
    assert unknown.json()["detail"] == "Invalid email or password"

    assert client.get("/api/access-control/me").status_code == 401

    ok = client.post("/api/auth/login", json={"email": email, "password": "Correct-Horse-1",
                                              "audience": "internal"})
    assert ok.status_code == 200, ok.text
    body = ok.json()
    assert body["audience"] == "internal" and body["tier"] == "global_admin"
    assert body["email"] == email and body["tenant_ids"] == []
    assert "password" not in body and "password_hash" not in body

    headers = {"Authorization": f"Bearer {body['access_token']}"}
    me = client.get("/api/access-control/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["subject"] == email
    assert me.json()["tier"] == "global_admin"
    assert me.json()["email"] == email

    tampered = body["access_token"][:-1] + ("A" if body["access_token"][-1] != "A" else "B")
    assert client.get("/api/access-control/me",
                      headers={"Authorization": f"Bearer {tampered}"}).status_code == 401

    # Malformed token header (JSON array instead of object) is a clean 401, not a 500.
    malformed = f"Bearer WzFd.{body['access_token'].split('.')[1]}.AAAA"
    assert client.get("/api/access-control/me",
                      headers={"Authorization": malformed}).status_code == 401


def test_health_is_public_when_auth_enabled(monkeypatch):
    _enable_auth(monkeypatch)
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"
    # Public identity grants no access to protected routes.
    assert client.get("/api/users").status_code == 401


def test_partner_password_login_requires_membership(monkeypatch):
    suffix = uuid.uuid4().hex[:8]
    email = f"partner-login-{suffix}@example.com"
    _create_user(email, role="partner", password="Partner-Pass-1", name="Partner Owner")

    tenant = client.post("/api/access-control/tenants", json={"name": f"Login Tenant {suffix}"})
    assert tenant.status_code == 201, tenant.text
    tenant_id = tenant.json()["id"]
    member = client.post(f"/api/access-control/tenants/{tenant_id}/members", json={
        "subject": email, "partner_role": "tenant_owner",
    })
    assert member.status_code == 201, member.text

    _enable_auth(monkeypatch)

    # Partner accounts cannot use the internal workspace.
    internal = client.post("/api/auth/login", json={"email": email, "password": "Partner-Pass-1",
                                                    "audience": "internal"})
    assert internal.status_code == 403

    ok = client.post("/api/auth/login", json={"email": email, "password": "Partner-Pass-1",
                                              "audience": "partner"})
    assert ok.status_code == 200, ok.text
    body = ok.json()
    assert body["audience"] == "partner" and body["tier"] is None
    assert body["tenant_ids"] == [tenant_id]

    headers = {"Authorization": f"Bearer {body['access_token']}"}
    mine = client.get("/api/partner/me/tenants", headers=headers)
    assert mine.status_code == 200
    assert [t["tenant_id"] for t in mine.json()] == [tenant_id]
    assert mine.json()[0]["your_role"] == "tenant_owner"

    # Partner audience is rejected on internal routes.
    assert client.get("/api/users", headers=headers).status_code == 403

    # A partner account with no membership cannot enter the partner workspace.
    orphan_email = f"partner-orphan-{suffix}@example.com"
    monkeypatch.setattr(security, "AUTH_ENABLED", False)
    _create_user(orphan_email, role="partner", password="Partner-Pass-1", name="Orphan Partner")
    monkeypatch.setattr(security, "AUTH_ENABLED", True)
    denied = client.post("/api/auth/login", json={"email": orphan_email, "password": "Partner-Pass-1",
                                                  "audience": "partner"})
    assert denied.status_code == 403


def test_password_rotation_and_passwordless_user(monkeypatch):
    email = f"rotate-{uuid.uuid4().hex[:8]}@example.com"
    created = _create_user(email, role="standard_admin", password=None, name="Rotate User")

    _enable_auth(monkeypatch)
    # No password set yet: login is impossible (same generic 401).
    assert client.post("/api/auth/login", json={"email": email, "password": "Anything-123"}).status_code == 401

    monkeypatch.setattr(security, "AUTH_ENABLED", False)
    rotated = client.patch(f"/api/users/{created['id']}", json={
        "email": email, "name": "Rotate User", "role": "standard_admin", "password": "First-Pass-123",
    })
    assert rotated.status_code == 200, rotated.text
    rotated = client.patch(f"/api/users/{created['id']}", json={
        "email": email, "name": "Rotate User", "role": "standard_admin", "password": "Second-Pass-123",
    })
    assert rotated.status_code == 200, rotated.text

    monkeypatch.setattr(security, "AUTH_ENABLED", True)
    assert client.post("/api/auth/login", json={"email": email, "password": "First-Pass-123"}).status_code == 401
    ok = client.post("/api/auth/login", json={"email": email, "password": "Second-Pass-123"})
    assert ok.status_code == 200
    assert ok.json()["tier"] == "standard_admin"
