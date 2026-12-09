# Hybrid LLM Infrastructure and Governance Capstone

This repository implements a portfolio-grade capstone for MedLedger Health Analytics, a fictional healthcare enterprise operating under HIPAA, GDPR, and SOC 2 constraints.

## Execution Stages

1. **Governance foundation:** LLM inventory, data classification, private/commercial routing, ownership, and audit requirements.
2. **Private inference:** Ollama/vLLM deployment, model provenance, performance benchmarks, and capacity planning.
3. **Commercial integration:** Azure OpenAI gateway, Entra ID, RBAC, quotas, redaction, and fail-closed routing.
4. **Operations:** Prometheus/Grafana telemetry, token and compute cost allocation, alerts, and SLOs.
5. **Resilience:** Air-gapped artifact transfer, encrypted backups, restore testing, RPO/RTO, and incident runbooks.
6. **Financial governance:** License reconciliation, right-sizing, subscription renewals, and 12/36-month forecasts.

## Current Implementation

The first stage is implemented in the FastAPI backend:

- `LLMAsset` inventory records are exposed at `/api/inventory/assets`.
- `/api/governance/route` enforces the initial classification policy.
- PHI, PII, restricted, and confidential data are private-only.
- Public and internal data may use approved private or commercial providers.
- Unknown classifications fail closed.

## Portfolio Acceptance Criteria

- Every deployed model has an owner, provider, location, license, classification, and security-review record.
- Sensitive requests cannot route to commercial providers.
- Inventory and routing behavior are covered by automated tests.
- Subsequent stages add observable benchmark, cost, backup, and recovery evidence rather than documentation alone.
