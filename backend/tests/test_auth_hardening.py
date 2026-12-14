"""Regression tests for the auth/user hardening fixes.

Covers four findings from docs/security-audit.md:

* sign-in throttling returns 429 once the per-account limit is reached;
* a caller with ``identity.manage`` but below Global Admin cannot write a
  tier-mapped role such as ``Admin``;
* the self-service password change needs the current password;
* ``/api/auth/otp-verify`` does not consume the OTP when no pending
  registration exists.

Local app state is shared with the other test modules (AUTH_ENABLED=false
unless a test monkeypatches app.security), so every case uses a unique email
and clears the in-memory throttle buckets first.
"""

import os
import uuid
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient

os.environ.setdefault("AUTH_ENABLED", "false")

import app.main as main
import app.security as security
from app.main import OTPCode, PendingRegistration, Session, app, engine

client = TestClient(app)

# The registration path needs the seeded five-tier roles.
main._bootstrap_rbac()


def _reset_throttle_buckets():
    main.LOGIN_RATE_LIMIT_EMAIL.clear()
    main.LOGIN_RATE_LIMIT_IP.clear()
    main.OTP_VERIFY_RATE_LIMIT_IP.clear()
    main.ENROLL_RATE_LIMIT_IP.clear()


def _enable_auth(monkeypatch, **tokens):
    monkeypatch.setattr(security, "AUTH_ENABLED", True)
    monkeypatch.setattr(security, "AUTH_TOKEN_SECRET", "test-hardening-secret")
    for name in [
        "ADMIN_AUTH_TOKEN", "VIEWER_AUTH_TOKEN", "GLOBAL_ADMIN_AUTH_TOKEN",
        "SUPER_ADMIN_AUTH_TOKEN", "SYSTEM_ADMIN_AUTH_TOKEN",
        "STANDARD_ADMIN_AUTH_TOKEN", "STANDARD_USER_AUTH_TOKEN", "PARTNER_AUTH_TOKEN",
    ]:
        monkeypatch.setattr(security, name, tokens.get(name, ""))


def _unique_email(prefix: str) -> str:
    return f"{prefix}-{uuid.uuid4().hex[:8]}@example.com"


def _create_user(email: str, *, role="standard_user", password="Old-Pass-1234"):
    payload = {"email": email, "name": "Hardening User", "role": role}
    if password is not None:
        payload["password"] = password
    response = client.post("/api/users", json=payload)
    assert response.status_code == 201, response.text
    return response.json()


def test_login_is_throttled_per_account(monkeypatch):
    """Repeated wrong passwords hit 429 instead of guessing forever."""
    _reset_throttle_buckets()
    email = _unique_email("throttle")
    _enable_auth(monkeypatch)
    # Small limit so the test does not need 10 requests; keep the per-IP
    # budget out of the way so only the per-account counter is exercised.
    monkeypatch.setattr(main, "LOGIN_MAX_ATTEMPTS_PER_EMAIL", 2)
    monkeypatch.setattr(main, "LOGIN_MAX_ATTEMPTS_PER_IP", 1000)

    body = {"email": email, "password": "Wrong-Pass-1234"}
    assert client.post("/api/auth/login", json=body).status_code == 401
    assert client.post("/api/auth/login", json=body).status_code == 401

    blocked = client.post("/api/auth/login", json=body)
    assert blocked.status_code == 429, blocked.text
    assert "Too many sign-in attempts" in blocked.json()["detail"]


def test_successful_login_clears_account_counter(monkeypatch):
    """A good password resets the account budget, so users are not locked out."""
    _reset_throttle_buckets()
    email = _unique_email("throttle-reset")
    _create_user(email, password="Old-Pass-1234")
    _enable_auth(monkeypatch)
    monkeypatch.setattr(main, "LOGIN_MAX_ATTEMPTS_PER_EMAIL", 2)
    monkeypatch.setattr(main, "LOGIN_MAX_ATTEMPTS_PER_IP", 1000)

    assert client.post("/api/auth/login", json={
        "email": email, "password": "Wrong-Pass-1234"}).status_code == 401
    ok = client.post("/api/auth/login", json={
        "email": email, "password": "Old-Pass-1234"})
    assert ok.status_code == 200, ok.text

    # Counter cleared: two more attempts are allowed before the limit bites.
    assert client.post("/api/auth/login", json={
        "email": email, "password": "Wrong-Pass-1234"}).status_code == 401
    assert client.post("/api/auth/login", json={
        "email": email, "password": "Wrong-Pass-1234"}).status_code == 401
    assert client.post("/api/auth/login", json={
        "email": email, "password": "Wrong-Pass-1234"}).status_code == 429


def test_super_admin_cannot_grant_admin_role(monkeypatch):
    """identity.manage below Global Admin must not write a tiered role."""
    _reset_throttle_buckets()
    _enable_auth(monkeypatch, SUPER_ADMIN_AUTH_TOKEN="super-token")
    headers = {"Authorization": "Bearer super-token"}

    denied = client.post("/api/users", headers=headers, json={
        "email": _unique_email("escalate"), "name": "Escalate Target", "role": "Admin",
    })
    assert denied.status_code == 403, denied.text
    assert "at or above your own tier" in denied.json()["detail"]

    # A tier below the caller's own is still allowed.
    allowed = client.post("/api/users", headers=headers, json={
        "email": _unique_email("delegate"), "name": "Delegate Target", "role": "standard_admin",
    })
    assert allowed.status_code == 201, allowed.text
    assert allowed.json()["role"] == "standard_admin"

    # A free-text label that maps to no tier is unchanged.
    label = client.post("/api/users", headers=headers, json={
        "email": _unique_email("label"), "name": "Label Target", "role": "Developer",
    })
    assert label.status_code == 201, label.text


def test_super_admin_cannot_raise_own_role(monkeypatch):
    """A signed-in manager cannot raise their own tier through their record."""
    _reset_throttle_buckets()
    email = _unique_email("selfrole")
    created = _create_user(email, role="super_admin", password="Old-Pass-1234")
    _enable_auth(monkeypatch)
    monkeypatch.setattr(main, "LOGIN_MAX_ATTEMPTS_PER_EMAIL", 20)
    monkeypatch.setattr(main, "LOGIN_MAX_ATTEMPTS_PER_IP", 1000)

    login = client.post("/api/auth/login", json={"email": email, "password": "Old-Pass-1234"})
    assert login.status_code == 200, login.text
    assert login.json()["tier"] == "super_admin"
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

    response = client.patch(f"/api/users/{created['id']}", headers=headers, json={
        "email": email, "name": "Hardening User", "role": "Admin",
    })
    assert response.status_code == 403, response.text
    assert "at or above your own tier" in response.json()["detail"]

    listed = client.get("/api/users", headers=headers).json()
    stored = next(u for u in listed if u["id"] == created["id"])
    assert stored["role"] == "super_admin"


def test_self_password_change_requires_current_password(monkeypatch):
    """A stolen bearer token must not be enough to replace the password."""
    _reset_throttle_buckets()
    email = _unique_email("selfpw")
    _create_user(email, password="Old-Pass-1234")
    _enable_auth(monkeypatch)
    monkeypatch.setattr(main, "LOGIN_MAX_ATTEMPTS_PER_EMAIL", 20)
    monkeypatch.setattr(main, "LOGIN_MAX_ATTEMPTS_PER_IP", 1000)

    login = client.post("/api/auth/login", json={"email": email, "password": "Old-Pass-1234"})
    assert login.status_code == 200, login.text
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

    missing = client.patch("/api/users/me/password", headers=headers,
                           json={"password": "New-Pass-1234"})
    assert missing.status_code == 400, missing.text
    assert "Current password is required" in missing.json()["detail"]

    wrong = client.patch("/api/users/me/password", headers=headers,
                         json={"password": "New-Pass-1234", "current_password": "Nope-Pass-1234"})
    assert wrong.status_code == 400, wrong.text

    # Old password still works after the rejected attempts.
    assert client.post("/api/auth/login", json={
        "email": email, "password": "Old-Pass-1234"}).status_code == 200

    ok = client.patch("/api/users/me/password", headers=headers,
                      json={"password": "New-Pass-1234", "current_password": "Old-Pass-1234"})
    assert ok.status_code == 200, ok.text
    assert client.post("/api/auth/login", json={
        "email": email, "password": "New-Pass-1234"}).status_code == 200


def _session_token_for(email: str) -> str:
    """Mint the kind of token an OIDC sign-in produces for this account."""
    return security.issue_login_token({
        "subject": email,
        "role": "standard_user",
        "tier": "standard_user",
        "permissions": list(security.ROLE_PERMISSIONS["standard_user"]),
        "scopes": {"scope": "assigned"},
        "audience": "internal",
        "tenant_id": None,
        "email": email,
    })


def test_first_password_requires_email_step_up(monkeypatch):
    """A passwordless account needs an emailed code, not just a token."""
    _reset_throttle_buckets()
    email = _unique_email("nopassword")
    _create_user(email, password=None)
    _enable_auth(monkeypatch)
    monkeypatch.setattr(main, "LOGIN_MAX_ATTEMPTS_PER_EMAIL", 20)
    monkeypatch.setattr(main, "LOGIN_MAX_ATTEMPTS_PER_IP", 1000)

    headers = {"Authorization": f"Bearer {_session_token_for(email)}"}

    # The session alone is not enough.
    attempt = client.patch("/api/users/me/password", headers=headers,
                           json={"password": "First-Pass-1234"})
    assert attempt.status_code == 400, attempt.text
    assert "verification code required" in attempt.json()["detail"]
    with Session(engine) as session:
        stored = session.query(main.User).filter(main.User.email == email).one()
        assert stored.password_hash is None

    # A wrong code is refused and does not set the password.
    with Session(engine) as session:
        session.add(OTPCode(
            email=email, code="135791", purpose="password_reset", domain="example.com",
            expires_at=datetime.now(timezone.utc) + timedelta(minutes=10),
        ))
        session.commit()
    wrong = client.patch("/api/users/me/password", headers=headers,
                         json={"password": "First-Pass-1234", "otp_code": "000000"})
    assert wrong.status_code == 403, wrong.text

    # The emailed code sets the first password and revokes the old session.
    ok = client.patch("/api/users/me/password", headers=headers,
                      json={"password": "First-Pass-1234", "otp_code": "135791"})
    assert ok.status_code == 200, ok.text
    assert client.get("/api/access-control/me", headers=headers).status_code == 401
    assert client.post("/api/auth/login", json={
        "email": email, "password": "First-Pass-1234"}).status_code == 200


def test_otp_verify_does_not_burn_code_without_pending_registration(monkeypatch):
    """Missing pending row is a clean 404 and the code stays usable."""
    _reset_throttle_buckets()
    _enable_auth(monkeypatch)
    email = _unique_email("otp-nopending")
    code = "424242"

    with Session(engine) as session:
        session.add(OTPCode(
            email=email,
            code=code,
            purpose="registration",
            domain="example.com",
            expires_at=datetime.now(timezone.utc) + timedelta(minutes=10),
        ))
        session.commit()

    missing = client.post("/api/auth/otp-verify", json={
        "email": email, "code": code, "purpose": "registration"})
    assert missing.status_code == 404, missing.text

    with Session(engine) as session:
        otp = session.query(OTPCode).filter(OTPCode.email == email).one()
        assert otp.used_at is None, "OTP was consumed before the pending check"
        assert otp.attempts == 0

    # After the pending registration appears, the same code still works.
    with Session(engine) as session:
        session.add(PendingRegistration(
            email=email,
            name="Pending Person",
            password_hash=security.hash_password("Pending-Pass-1234"),
            expires_at=datetime.now(timezone.utc) + timedelta(minutes=10),
        ))
        session.commit()

    verified = client.post("/api/auth/otp-verify", json={
        "email": email, "code": code, "purpose": "registration"})
    assert verified.status_code == 200, verified.text
    assert verified.json()["verified"] is True
    assert verified.json()["role"] == "standard_user"
