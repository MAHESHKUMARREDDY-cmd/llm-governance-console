"""Regression tests for the second round of security findings.

Covers:

* request bodies above ``MAX_REQUEST_BODY_BYTES`` are refused with 413;
* every state-changing API call writes an access-audit row (VM, API-key and
  other handlers no longer depend on each route remembering to audit);
* an API-key secret is stored as a one-way digest, not a reversible ciphertext;
* the configured ``PASSWORD_HISTORY_COUNT`` is enforced (no instant reuse);
* the interactive API docs are not served when ``AUTH_ENABLED=true``;
* ``LLM_SECRET_KEY_PREVIOUS`` keeps old encrypted values readable during a key
  rotation;
* rejected and throttled requests produce a security WARNING line.
"""

import logging
import os
import subprocess
import sys
import uuid

from cryptography.fernet import Fernet
from fastapi.testclient import TestClient

os.environ.setdefault("AUTH_ENABLED", "false")

import app.main as main
import app.security as security
from app.main import APIKey, AccessAuditEvent, Session, app, engine

client = TestClient(app)

main._bootstrap_rbac()


def _unique_email(prefix: str) -> str:
    return f"{prefix}-{uuid.uuid4().hex[:8]}@example.com"


def _create_user(email: str, password: str) -> dict:
    response = client.post("/api/users", json={
        "email": email, "name": "Followup User", "role": "standard_user",
        "password": password,
    })
    assert response.status_code == 201, response.text
    return response.json()


def _new_platform() -> int:
    response = client.post("/api/platforms", json={
        "platform": "openai", "account_name": f"Audit Org {uuid.uuid4().hex[:6]}",
    })
    assert response.status_code == 201, response.text
    return response.json()["id"]


def test_oversized_request_body_is_rejected():
    too_big = b"x" * (main.MAX_REQUEST_BODY_BYTES + 1)
    response = client.post("/api/auth/login", content=too_big)
    assert response.status_code == 413, response.text
    assert "too large" in response.json()["detail"].lower()


def test_state_changing_request_writes_audit_row():
    platform_id = _new_platform()
    with Session(engine) as session:
        row = session.query(AccessAuditEvent).filter(
            AccessAuditEvent.resource_id == "/api/platforms",
            AccessAuditEvent.action == "http.post",
        ).order_by(AccessAuditEvent.id.desc()).first()
        assert row is not None, "mutating request left no audit row"
        assert row.outcome == "success"
        assert row.details["status"] == 201
        assert row.actor_subject


def _audit_row_count(path: str) -> int:
    with Session(engine) as session:
        return session.query(AccessAuditEvent).filter(
            AccessAuditEvent.resource_id == path,
        ).count()


def test_unauthenticated_burst_writes_no_audit_rows(monkeypatch):
    path = "/api/platforms"
    before = _audit_row_count(path)
    monkeypatch.setattr(security, "AUTH_ENABLED", True)
    for _ in range(10):
        response = client.post(path, json={
            "platform": "openai", "account_name": f"Anon {uuid.uuid4().hex[:6]}",
        })
        assert response.status_code == 401, response.text
    assert _audit_row_count(path) == before, "anonymous request wrote an audit row"


def test_api_key_secret_is_stored_as_a_one_way_digest():
    platform_id = _new_platform()
    secret = f"sk-live-{uuid.uuid4().hex}"
    created = client.post(f"/api/platforms/{platform_id}/api-keys", json={
        "name": "Digest Key", "secret": secret,
    })
    assert created.status_code == 201, created.text

    with Session(engine) as session:
        stored = session.query(APIKey).filter(APIKey.id == created.json()["id"]).one()
        assert stored.key_hash is not None
        assert secret not in stored.key_hash
        assert len(stored.key_hash) == 64
        int(stored.key_hash, 16)  # hex digest
        assert not stored.key_hash.startswith("gAAAAA"), "value is still Fernet ciphertext"


def test_password_history_blocks_reuse():
    email = _unique_email("reuse")
    user = _create_user(email, "First-Pass-1234")

    same = client.patch(f"/api/users/{user['id']}", json={
        "email": email, "name": "Followup User", "password": "First-Pass-1234",
    })
    assert same.status_code == 400, same.text
    assert "used recently" in same.json()["detail"]

    changed = client.patch(f"/api/users/{user['id']}", json={
        "email": email, "name": "Followup User", "password": "Second-Pass-1234",
    })
    assert changed.status_code == 200, changed.text

    back = client.patch(f"/api/users/{user['id']}", json={
        "email": email, "name": "Followup User", "password": "First-Pass-1234",
    })
    assert back.status_code == 400, back.text
    assert "used recently" in back.json()["detail"]


def test_docs_are_not_served_when_auth_is_enabled(tmp_path):
    backend_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    env = dict(os.environ)
    env.update({
        "AUTH_ENABLED": "true",
        "AUTH_TOKEN_SECRET": "x" * 48,
        "DATABASE_URL": f"sqlite:///{tmp_path / 'docs.db'}",
    })
    result = subprocess.run(
        [sys.executable, "-c",
         "import app.main as m; print(m.app.docs_url, m.app.redoc_url, m.app.openapi_url)"],
        cwd=backend_dir, env=env, capture_output=True, text=True, timeout=120,
    )
    assert result.returncode == 0, result.stderr
    assert result.stdout.strip() == "None None None"


def test_previous_secret_key_decrypts_old_values(monkeypatch):
    old_key = Fernet.generate_key()
    old_fernet = Fernet(old_key)
    encrypted = old_fernet.encrypt(b"rotation-test").decode()

    monkeypatch.setattr(main, "_fernet", Fernet(Fernet.generate_key()))
    monkeypatch.setattr(main, "_previous_fernet", old_fernet)

    assert main.decrypt_secret(encrypted) == "rotation-test"


def test_security_alert_logs_a_warning(caplog):
    with caplog.at_level(logging.WARNING, logger="app.security"):
        security.security_alert("auth", "invalid_bearer")
    assert any("security_alert" in record.message for record in caplog.records)
