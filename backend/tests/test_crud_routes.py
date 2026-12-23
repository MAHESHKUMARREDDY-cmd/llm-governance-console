"""Regression checks for persisted CRUD routes surfaced in the console."""

import os
import uuid

os.environ.setdefault("AUTH_ENABLED", "false")

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_policy_create_update_delete():
    suffix = uuid.uuid4().hex[:8]
    created = client.post("/api/policies", json={
        "name": f"CRUD policy {suffix}",
        "policy_type": "smoke",
        "rules": {"enabled": True},
    })
    assert created.status_code == 201, created.text
    policy_id = created.json()["id"]

    changed = client.patch(f"/api/policies/{policy_id}", json={
        "description": "Persisted policy update",
        "is_active": False,
    })
    assert changed.status_code == 200, changed.text
    assert changed.json()["description"] == "Persisted policy update"
    assert changed.json()["is_active"] is False

    assert client.delete(f"/api/policies/{policy_id}").status_code == 204
    assert client.patch(f"/api/policies/{policy_id}", json={"is_active": True}).status_code == 404


def test_api_key_metadata_partial_update():
    platform = client.post("/api/platforms", json={"platform": "custom", "account_name": f"CRUD key {uuid.uuid4().hex[:8]}"})
    assert platform.status_code == 201, platform.text
    platform_id = platform.json()["id"]
    created = client.post(f"/api/platforms/{platform_id}/api-keys", json={
        "name": "Temporary key", "secret": "temporary-secret-value", "scopes": ["smoke"],
    })
    assert created.status_code == 201, created.text
    key_id = created.json()["id"]

    changed = client.patch(f"/api/platforms/{platform_id}/api-keys/{key_id}", json={"description": "updated metadata"})
    assert changed.status_code == 200, changed.text
    assert changed.json()["description"] == "updated metadata"
    assert client.delete(f"/api/platforms/{platform_id}/api-keys/{key_id}").status_code == 204
    assert client.delete(f"/api/platforms/{platform_id}").status_code == 204


def test_ollama_server_partial_update():
    suffix = uuid.uuid4().hex[:8]
    created = client.post("/api/ollama/servers", json={
        "name": f"CRUD server {suffix}",
        "url": f"http://localhost:{20000 + int(suffix, 16) % 30000}",
    })
    assert created.status_code == 201, created.text
    server_id = created.json()["id"]

    changed = client.patch(f"/api/ollama/servers/{server_id}", json={"description": "Patched"})
    assert changed.status_code == 200, changed.text
    assert changed.json()["description"] == "Patched"
    assert client.delete(f"/api/ollama/servers/{server_id}").status_code == 204


def test_crud_smoke_check_cleans_temporary_records():
    response = client.post("/api/system/crud-smoke-check", json={"checks": []})
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["ok"] is True
    assert body["environment"] == "database"
    assert body["cleanup"].startswith("temporary records removed")
    assert {item["status"] for item in body["checks"]} == {"passed"}
    assert len(body["checks"]) == 10
