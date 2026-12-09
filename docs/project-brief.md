# LLM Governance Console — idea brief

## The idea in one sentence

Build a local-first governance console that lets an enterprise inventory, control, monitor, and financially manage self-hosted Ollama/Libvirt workloads alongside commercial LLM subscriptions.

## Original build prompt

> Act as a Principal Full-Stack and DevOps Engineer. Design and implement a production-oriented LLM Governance Console for a hybrid enterprise environment. The console must manage private Ollama deployments, Libvirt VM lifecycle operations, commercial LLM platforms, subscriptions, API-key governance, usage/cost reporting, role-based access, security controls, and disaster-recovery workflows. It must support air-gapped operation, prevent command injection and SSRF, protect secrets, provide a realistic frontend Demo Mode, and deploy as a static public portfolio demonstration without exposing the private backend.

## Why it exists

Enterprises often use both private models for sensitive data and commercial providers for scale. Without one control plane, teams cannot reliably answer which model handled data, who has access, how much it costs, or whether local GPU capacity is healthy.

## Main capabilities

- Hybrid LLM inventory and policy-based routing
- Ollama health and model discovery
- Safe Libvirt VM provisioning, power control, snapshots, and restore
- Commercial platform and subscription tracking
- Encrypted API-key storage with masked responses
- Authentication, admin/viewer access control, and local-first telemetry policy
- Token, utilization, renewal, and cost reporting
- Public Demo Mode with simulated data and interactive UI state

## Deployment boundary

The public demo uses `VITE_DEMO_MODE=true` and never needs access to the private FastAPI, PostgreSQL, Ollama, Libvirt, or secret stores. Real infrastructure operations stay on the trusted local network.
