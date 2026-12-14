"""Per-user login-token revocation.

A token carries the account's ``token_version`` as ``tv``. A password reset, a
role change or a deactivation bumps the stored value, so tokens that were
already issued stop working before their ``exp``.
"""

import os
import uuid
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient

os.environ.setdefault("AUTH_ENABLED", "false")

import app.main as main
import app.security as security
from app.main import OTPCode, Session, app, engine

client = TestClient(app)

PASSWORD = "Start-Pass-1234"


def _enable_auth(monkeypatch, **tokens):
    monkeypatch.setattr(security, "AUTH_ENABLED", True)
    monkeypatch.setattr(security, "AUTH_TOKEN_SECRET", "test-revocation-secret")
    for name in [
        "ADMIN_AUTH_TOKEN", "VIEWER_AUTH_TOKEN", "GLOBAL_ADMIN_AUTH_TOKEN",
        "SUPER_ADMIN_AUTH_TOKEN", "SYSTEM_ADMIN_AUTH_TOKEN",
        "STANDARD_ADMIN_AUTH_TOKEN", "STANDARD_USER_AUTH_TOKEN", "PARTNER_AUTH_TOKEN",
    ]:
        monkeypatch.setattr(security, name, tokens.get(name, ""))
    # Keep the sign-in throttle out of the way of these tests.
    monkeypatch.setattr(main, "LOGIN_MAX_ATTEMPTS_PER_EMAIL", 100)
    monkeypatch.setattr(main, "LOGIN_MAX_ATTEMPTS_PER_IP", 1000)
    main.LOGIN_RATE_LIMIT_EMAIL.clear()
    main.LOGIN_RATE_LIMIT_IP.clear()


def _create_user(email: str, *, role: str = "standard_admin", password: str = PASSWORD) -> dict:
    response = client.post("/api/users", json={
        "email": email, "name": "Token User", "role": role, "password": password,
    })
    assert response.status_code == 201, response.text
    return response.json()


def _login(email: str, password: str = PASSWORD) -> str:
    response = client.post("/api/auth/login", json={"email": email, "password": password})
    assert response.status_code == 200, response.text
    return response.json()["access_token"]


def _me(token: str):
    return client.get("/api/access-control/me", headers={"Authorization": f"Bearer {token}"})


def _issue_password_reset_code(email: str, code: str) -> None:
    with Session(engine) as session:
        session.add(OTPCode(
            email=email,
            code=code,
            purpose="password_reset",
            domain="example.com",
            expires_at=datetime.now(timezone.utc) + timedelta(minutes=10),
        ))
        session.commit()


def test_password_reset_rejects_the_old_token(monkeypatch):
    email = f"revoke-reset-{uuid.uuid4().hex[:8]}@example.com"
    _create_user(email)  # created through the local-development admin, auth off
    _enable_auth(monkeypatch)

    old_token = _login(email)
    assert _me(old_token).status_code == 200

    code = "246813"
    _issue_password_reset_code(email, code)
    reset = client.post("/api/auth/password-reset-confirm", json={
        "email": email, "otp_code": code, "new_password": "Reset-Pass-1234",
    })
    assert reset.status_code == 200, reset.text

    # The session opened with the old password is gone.
    assert _me(old_token).status_code == 401
    # The old password no longer signs in, and the new one issues a working token.
    assert client.post("/api/auth/login", json={"email": email, "password": PASSWORD}).status_code == 401
    assert _me(_login(email, "Reset-Pass-1234")).status_code == 200


def test_role_change_revokes_only_that_users_tokens(monkeypatch):
    suffix = uuid.uuid4().hex[:8]
    target = f"revoke-target-{suffix}@example.com"
    other = f"revoke-other-{suffix}@example.com"
    _create_user(target, role="standard_admin")
    _create_user(other, role="standard_admin")
    _enable_auth(monkeypatch, ADMIN_AUTH_TOKEN="revoke-admin")

    target_token = _login(target)
    other_token = _login(other)

    admin = {"Authorization": "Bearer revoke-admin"}
    listed = client.get("/api/users", headers=admin).json()
    target_id = next(u["id"] for u in listed if u["email"] == target)

    patched = client.patch(f"/api/users/{target_id}", headers=admin, json={
        "email": target, "name": "Token User", "role": "standard_user",
    })
    assert patched.status_code == 200, patched.text

    assert _me(target_token).status_code == 401
    assert _me(other_token).status_code == 200


def test_deactivated_user_token_is_rejected(monkeypatch):
    email = f"revoke-deleted-{uuid.uuid4().hex[:8]}@example.com"
    created = _create_user(email)
    _enable_auth(monkeypatch, ADMIN_AUTH_TOKEN="revoke-admin")
    token = _login(email)
    assert _me(token).status_code == 200

    deleted = client.delete(f"/api/users/{created['id']}",
                            headers={"Authorization": "Bearer revoke-admin"})
    assert deleted.status_code == 204, deleted.text
    assert _me(token).status_code == 401


def test_unrelated_accounts_are_not_revoked(monkeypatch):
    """Sanity check: a reset bumps one account, not the whole table."""
    suffix = uuid.uuid4().hex[:8]
    reset_email = f"revoke-one-{suffix}@example.com"
    kept_email = f"revoke-two-{suffix}@example.com"
    _create_user(reset_email)
    _create_user(kept_email)
    _enable_auth(monkeypatch)
    kept_token = _login(kept_email)

    _issue_password_reset_code(reset_email, "112233")
    reset = client.post("/api/auth/password-reset-confirm", json={
        "email": reset_email, "otp_code": "112233", "new_password": "Reset-Pass-1234",
    })
    assert reset.status_code == 200, reset.text

    assert _me(kept_token).status_code == 200
