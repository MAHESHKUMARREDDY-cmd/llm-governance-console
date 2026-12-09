# Security audit and remediation

## Implemented controls

- **Command injection:** [libvirt.py](../backend/app/libvirt.py) passes every `virsh` and `virt-clone` argument through `subprocess.run` with `shell=False`, fixed binaries, a timeout, and strict `^[a-zA-Z0-9_-]+$` validation for VM and snapshot identifiers.
- **Authentication and RBAC:** [security.py](../backend/app/security.py) protects all `/api/*` routes with bearer authentication. Viewer tokens are read-only; admin tokens are required for provisioning, power operations, snapshots, API-key changes, and other destructive routes.
- **Secrets:** API-key secrets are encrypted with Fernet using `LLM_SECRET_KEY`, never returned in API responses, and never logged. Platform configuration responses redact fields containing key, secret, token, password, webhook, or credential.
- **SSRF:** Ollama server registration accepts only loopback, link-local, private RFC1918, or `host.docker.internal` targets. CORS allows only the local development origins and only the required HTTP methods/headers.
- **Frontend resilience:** [demoApi.js](../frontend/src/lib/demoApi.js) provides deterministic simulated data when `VITE_DEMO_MODE=true` or when API requests fail with network/5xx errors. Mutating demo calls update in-memory VM and snapshot state.

## Required production configuration

Set these through a secret manager, not source control:

```text
AUTH_ENABLED=true
ADMIN_AUTH_TOKEN=<random high-entropy token>
VIEWER_AUTH_TOKEN=<different random high-entropy token>
LLM_SECRET_KEY=<Fernet key generated with Fernet.generate_key()>
LIBVIRT_ENABLED=true
LIBVIRT_URI=qemu:///system
```

The local launcher explicitly sets `AUTH_ENABLED=false` for development. Replace the static bearer-token adapter with the enterprise IdP/OIDC integration before exposing the API outside the trusted local network.
