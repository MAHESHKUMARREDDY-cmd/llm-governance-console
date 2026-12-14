from datetime import date, datetime, timedelta
import os
import uuid
from fastapi.testclient import TestClient

os.environ.setdefault("AUTH_ENABLED", "false")
from app.main import app

client = TestClient(app)


def unique_email():
    return f"test_{uuid.uuid4().hex[:8]}@example.com"


def unique_name(prefix="Test"):
    return f"{prefix}_{uuid.uuid4().hex[:8]}"


def test_health():
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_system_capabilities():
    response = client.get("/api/system/capabilities")
    assert response.status_code == 200
    data = response.json()
    assert data["telemetry"]["enabled"] is False
    assert "ready" in data["air_gap"]
    assert data["ollama"]["status"] in {"online", "offline"}
    assert data["mcp"]["status"] in {"online", "offline", "not_configured"}


def test_governed_inventory_and_routing():
    asset_id = f"private-llama-{uuid.uuid4().hex[:8]}"
    asset = client.post("/api/inventory/assets", json={
        "asset_id": asset_id,
        "asset_type": "local_model",
        "provider": "ollama",
        "model_name": "llama3.1:8b",
        "model_version": "q4_K_M",
        "hosting_location": "air-gapped-dc-01",
        "data_classification": "phi",
        "license_type": "open-weight",
        "owner_team": "Clinical AI",
        "technical_owner": "platform@example.com",
    })
    assert asset.status_code == 201
    assert asset.json()["asset_id"] == asset_id

    listed = client.get("/api/inventory/assets?provider=ollama")
    assert listed.status_code == 200
    assert any(item["asset_id"] == asset_id for item in listed.json())

    allowed = client.post("/api/governance/route", json={
        "data_classification": "phi",
        "requested_provider": "azure_openai",
    })
    assert allowed.status_code == 200
    assert allowed.json()["decision"] == "blocked"

    private = client.post("/api/governance/route", json={
        "data_classification": "phi",
        "requested_provider": "ollama",
    })
    assert private.json()["decision"] == "allowed"

    unknown = client.post("/api/governance/route", json={
        "data_classification": "unclassified",
    })
    assert unknown.json()["decision"] == "blocked"


def test_create_and_list_subscription():
    platform = client.post("/api/platforms", json={
        "platform": "azure_openai",
        "account_name": "Test Azure",
        "endpoint_url": "https://test.openai.azure.com",
        "region": "eastus"
    })
    assert platform.status_code == 201
    platform_id = platform.json()["id"]

    payload = {
        "platform_id": platform_id,
        "product": "Azure OpenAI GPT-4",
        "tier": "Standard",
        "seats_entitled": 100,
        "seats_active": 72,
        "monthly_cost": 3000,
    }
    created = client.post("/api/subscriptions", json=payload)
    assert created.status_code == 201

    listed = client.get("/api/subscriptions")
    assert listed.status_code == 200
    assert any(item["product"] == "Azure OpenAI GPT-4" for item in listed.json())


def test_ollama_server_crud():
    server = client.post("/api/ollama/servers", json={
        "name": "Local Ollama",
        # Wide port range: earlier test modules leave their own localhost rows
        # in the shared database, and a collision now returns 409.
        "url": f"http://localhost:{20000 + int(uuid.uuid4().hex[:6], 16) % 30000}",
        "description": "Local development server"
    })
    assert server.status_code == 201
    server_id = server.json()["id"]

    listed = client.get("/api/ollama/servers")
    assert listed.status_code == 200
    assert any(s["name"] == "Local Ollama" for s in listed.json())

    get_resp = client.get(f"/api/ollama/servers/{server_id}")
    assert get_resp.status_code == 200
    assert get_resp.json()["name"] == "Local Ollama"

    delete_resp = client.delete(f"/api/ollama/servers/{server_id}")
    assert delete_resp.status_code == 204


def test_user_and_assignment():
    user = client.post("/api/users", json={
        "email": unique_email(),
        "name": unique_name("Test User"),
        "department": "Engineering",
        "role": "Developer"
    })
    assert user.status_code == 201
    user_id = user.json()["id"]

    platform = client.post("/api/platforms", json={
        "platform": "microsoft_365_copilot",
        "account_name": "M365 Tenant"
    })
    assert platform.status_code == 201
    platform_id = platform.json()["id"]

    sub = client.post("/api/subscriptions", json={
        "platform_id": platform_id,
        "product": "Microsoft 365 Copilot",
        "tier": "Enterprise",
        "seats_entitled": 50,
        "seats_active": 0,
        "monthly_cost": 1500,
    })
    assert sub.status_code == 201
    sub_id = sub.json()["id"]

    assignment = client.post(f"/api/users/{user_id}/assignments", json={
        "user_id": user_id,
        "subscription_id": sub_id
    })
    assert assignment.status_code == 201
    assigned_sub = client.get(f"/api/subscriptions/{sub_id}")
    assert assigned_sub.status_code == 200
    assert assigned_sub.json()["seats_active"] == 1

    assignments = client.get(f"/api/users/{user_id}/assignments")
    assert assignments.status_code == 200
    assert len(assignments.json()) == 1

    revoke = client.delete(f"/api/assignments/{assignment.json()['id']}")
    assert revoke.status_code == 204
    refreshed_sub = client.get(f"/api/subscriptions/{sub_id}")
    assert refreshed_sub.json()["seats_active"] == 0

    updated = client.patch(f"/api/users/{user_id}", json={
        "email": user.json()["email"],
        "name": "Updated Test User",
        "department": "Platform",
        "role": "Admin",
    })
    assert updated.status_code == 200
    assert updated.json()["name"] == "Updated Test User"


def test_api_keys():
    platform = client.post("/api/platforms", json={
        "platform": "openai",
        "account_name": "OpenAI Org"
    })
    assert platform.status_code == 201
    platform_id = platform.json()["id"]

    key = client.post(f"/api/platforms/{platform_id}/api-keys", json={
        "name": "Production Key",
        "key_prefix": "sk-proj-abc123",
        "description": "Production API key",
        "scopes": ["chat", "embeddings"],
        "rate_limit": 1000
    })
    assert key.status_code == 201

    keys = client.get(f"/api/platforms/{platform_id}/api-keys")
    assert keys.status_code == 200
    assert len(keys.json()) == 1
    assert client.delete(f"/api/platforms/{platform_id}/api-keys/{key.json()['id']}").status_code == 204


def test_governance_policies():
    policy_name = f"Budget Alert {uuid.uuid4().hex[:8]}"
    policy = client.post("/api/policies", json={
        "name": policy_name,
        "description": "Alert when monthly spend exceeds threshold",
        "policy_type": "budget",
        "rules": {"threshold": 5000, "currency": "USD"},
        "applies_to_platforms": ["azure_openai", "openai"]
    })
    assert policy.status_code == 201

    policies = client.get("/api/policies")
    assert policies.status_code == 200
    assert any(p["name"] == policy_name for p in policies.json())


def test_dashboard():
    response = client.get("/api/dashboard")
    assert response.status_code == 200
    data = response.json()
    assert "monthly_cost" in data
    assert "seat_utilization" in data
    assert "subscription_count" in data
    assert "ollama_status" in data


def test_reports():
    license_report = client.get("/api/reports/license-utilization")
    assert license_report.status_code == 200
    assert "report" in license_report.json()

    usage_report = client.get("/api/reports/usage-summary")
    assert usage_report.status_code == 200
    assert set(("total_api_calls", "total_tokens", "avg_latency_ms", "error_rate", "cost_estimate")) <= usage_report.json()["summary"].keys()
    assert "by_subscription" in usage_report.json()

    renewal_report = client.get("/api/reports/upcoming-renewals")
    assert renewal_report.status_code == 200
    assert "report" in renewal_report.json()
