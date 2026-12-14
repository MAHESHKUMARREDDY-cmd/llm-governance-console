# Security audit and remediation

## Implemented controls

### Command injection
[libvirt.py](../backend/app/libvirt.py) passes every `virsh` and `virt-clone` argument through `subprocess.run` with `shell=False`, fixed binaries, a timeout, and strict `^[a-zA-Z0-9_-]+$` validation for VM and snapshot identifiers.

### Authentication and RBAC
[security.py](../backend/app/security.py) protects all `/api/*` routes with bearer authentication. Viewer tokens are read-only; admin tokens are required for provisioning, power operations, snapshots, API-key changes, and other destructive routes.

### Secrets
API-key secrets are encrypted with Fernet using `LLM_SECRET_KEY`, never returned in API responses, and never logged. Platform configuration responses redact fields containing key, secret, token, password, webhook, or credential.

### SSRF
Ollama server registration accepts only loopback, link-local, private RFC1918, or `host.docker.internal` targets. CORS allows only the local development origins and only the required HTTP methods/headers.

### Frontend resilience
[demoApi.js](../frontend/src/lib/demoApi.js) provides deterministic simulated data when `VITE_DEMO_MODE=true` or when API requests fail with network/5xx errors. Mutating demo calls update in-memory VM and snapshot state.

### OTP delivery fails closed
`backend/app/email.py` raises when SMTP is not configured, and `request_otp()` turns that into `503 Email delivery is unavailable`, so no code is ever issued that nobody can receive. A code is written to the console only when `DEV_LOG_EMAILS=true`. With `AUTH_ENABLED=true` a second explicit switch, `ALLOW_OTP_IN_LOGS=true`, is also required, and the process prints a warning for each code it logs. A copied development `.env` file alone therefore cannot leak codes through a production log. The local stack without SMTP uses both switches; read a code with `docker compose logs backend`.

### OTP (one-time password) verification
- `POST /api/auth/otp-request` — public endpoint to request an OTP for `first_login`, `password_reset`, or `registration` purposes. Enumeration-safe: identical response whether or not the account exists.
- `POST /api/auth/otp-verify` — verifies the OTP code. For `registration` purpose, creates the user account after email verification. For `first_login`, marks the account as verified so password login proceeds.
- OTP codes are 6-digit numeric, time-limited (configurable via `OTP_EXPIRY_MINUTES`), and stored in the `otp_codes` table.
- First-time login on managed domains returns `otp_required=true` with a pre-auth token; the frontend exchanges the verified OTP for a full login token.
- `PendingRegistration` model holds registration data (hashed password, name) until OTP verification completes; expired pending registrations are cleaned up on startup.

### Strict email validation
All registration, enrollment, OTP, and password-reset request bodies validate email format with a strict RFC-compliant regex (`validate_email_format` in `backend/app/main.py`). Checks include local-part/domain length, consecutive dots, leading/trailing dots, and optional allowlist/blocklist of email domains (`ALLOWED_EMAIL_DOMAINS`, `BLOCKED_EMAIL_DOMAINS` env vars).

### Registration rate limiting
- Per-IP limit: 5 registrations per hour per IP address.
- Per-email limit: 3 registrations per hour per email address.
- Redis-backed when `REDIS_URL` is configured; in-memory fallback otherwise.
- Enforced via `_check_registration_rate_limit()` in `POST /api/auth/register`.

### CAPTCHA / bot protection
- `verify_captcha()` supports reCAPTCHA v3 (score threshold configurable via `CAPTCHA_MIN_SCORE`) and hCaptcha.
- Required for registration when `CAPTCHA_PROVIDER` is set to `recaptcha` or `hcaptcha` with a configured secret key.
- Fail-closed: if CAPTCHA is configured but verification errors, registration is rejected.
- Disabled by default (`CAPTCHA_PROVIDER=none`) for local development.

### HaveIBeenPwned (HIBP) k-anonymity password breach check
- `check_password_breach()` queries the HIBP k-anonymity API (`api.pwnedpasswords.com/range/{prefix}`) using SHA-1 prefix/suffix split.
- Enabled via `PASSWORD_BREACH_CHECK_ENABLED=true`. Disabled by default.
- Runs during `POST /api/auth/register` after password complexity validation. Rejects breached passwords with the breach count.
- Fail-open: if the API is unreachable, registration proceeds with a warning logged.

### Device fingerprinting
- `compute_device_fingerprint()` derives a SHA-256 hash from User-Agent + client IP.
- Enforced when `DEVICE_FINGERPRINT_ENFORCED=true` (disabled by default).
- Pre-auth (OTP step) tokens are explicitly rejected by `verify_login_token()` — they cannot be used as full login tokens.

### Account enumeration protection
- `POST /api/auth/register` always returns the same generic "Verification code sent" message regardless of whether the email already exists or a pending registration exists.
- `POST /api/auth/otp-request` for `password_reset` routes through the enumeration-safe `request_password_reset` path.
- Partner tenant summary returns 404 for both non-existent tenants and non-members (no existence leak).

### Token hardening
- No hard-coded fallback signing key: if `AUTH_TOKEN_SECRET` and `LLM_SECRET_KEY` are unset, a random per-process ephemeral key is used (tokens do not survive restart).
- PBKDF2 iteration count validated (1–5,000,000) in `verify_password()` to prevent denial-of-service via extreme iteration counts.
- OIDC token validation requires `header` and `claims` to be dicts; rejects `alg=none`/HMAC, enforces RS256 only.

### Password complexity
`validate_password_full()` enforces 12-character minimum with upper/lower/digit/special and not-common checks, used on user creation, password reset, and registration.

### Startup secret check
`_check_production_secrets()` runs at import, before the database is touched. With `AUTH_ENABLED=true` the process refuses to start when `AUTH_TOKEN_SECRET` and `LLM_SECRET_KEY` are both empty, when the value is shorter than 32 characters, or when it is a known default such as the old `dev-secret-key-for-local-development-only`. `BOOTSTRAP_ADMIN_PASSWORD`, when set, must pass the password policy. `AUTH_ENABLED=false` (local development) skips the check because authentication is bypassed there.

`docker-compose.yml` ships no credentials: `AUTH_TOKEN_SECRET` and `BOOTSTRAP_ADMIN_PASSWORD` come from the environment and default to empty. A fresh deployment therefore starts with no account anyone knows a password for, until the operator sets one.

## Required production configuration

Set these through a secret manager, not source control:

```text
AUTH_ENABLED=true
ADMIN_AUTH_TOKEN=<random high-entropy token>
VIEWER_AUTH_TOKEN=<different random high-entropy token>
LLM_SECRET_KEY=<Fernet key generated with Fernet.generate_key()>
AUTH_TOKEN_SECRET=<random high-entropy JWT signing secret>
LIBVIRT_ENABLED=true
LIBVIRT_URI=qemu:///system
```

### Optional security hardening (enable in production)

```text
CAPTCHA_PROVIDER=recaptcha          # or hcaptcha
RECAPTCHA_SECRET_KEY=<secret>
CAPTCHA_MIN_SCORE=0.5
PASSWORD_BREACH_CHECK_ENABLED=true
DEVICE_FINGERPRINT_ENFORCED=true
REDIS_URL=redis://localhost:6379/0  # for distributed rate limiting
BLOCKED_EMAIL_DOMAINS=mailinator.com,10minutemail.com
```

The local launcher explicitly sets `AUTH_ENABLED=false` for development. Replace the static bearer-token adapter with the enterprise IdP/OIDC integration before exposing the API outside the trusted local network.

### Sign-in throttling and OTP guessing
- `POST /api/auth/login` was unauthenticated and unthrottled: passwords could be guessed without limit, and every failure wrote an audit row, which is a cheap disk-fill vector. It now counts attempts per account (`LOGIN_MAX_ATTEMPTS_PER_EMAIL`, default 10) and per client address (`LOGIN_MAX_ATTEMPTS_PER_IP`, default 50) over `LOGIN_WINDOW_SECONDS` (default 900), checked before any hash work. A successful sign-in clears the account counter.
- `POST /api/auth/otp-verify` is limited to `OTP_VERIFY_MAX_PER_IP` (default 30) attempts per `OTP_WINDOW_SECONDS` (default 900) per client address, on top of the per-code `max_attempts`.
- `POST /api/auth/enroll` (public, creates an organization plus a super_admin account) is limited to `ENROLL_MAX_PER_IP_PER_HOUR` (default 5) per address.
- One helper, `rate_limit_exceeded()`, counts an attempt for every limiter (sign-in, OTP verify, enrollment, registration). It uses Redis when `REDIS_URL` is set and the in-memory bucket otherwise, so pruning and the 20,000-key cap are written once and apply to every limit. `reset_rate_limit()` clears an identifier in whichever backend is active.

### Client address behind a reverse proxy
Rate limits key on the client address, but behind nginx the direct peer is the proxy, so every user shared one bucket.
- `TRUSTED_PROXIES` takes a comma-separated list of proxy IPs/CIDRs. It is empty by default, so `X-Forwarded-For` is never read unless you configure it.
- When the direct peer is a trusted proxy, `_client_ip()` walks `X-Forwarded-For` from the right (where the proxy appends) and returns the first address that is not itself a trusted proxy. Anything the caller sent further left is ignored, so entries cannot be faked.
- Unparsable entries (`unknown`, a port suffix) are skipped, and at most 20 hops are read.
- Set it to the exact proxy address or network, for example `TRUSTED_PROXIES=172.18.0.0/16` for a Docker bridge. Do not use a broad range you do not control: any address in it can then choose its own bucket.

### Token revocation
A login token used to stay valid until `exp` after a password reset, a role change or a theft. Tokens now carry the account's `token_version` as a `tv` claim, and `security.verify_login_token()` compares it with the stored value through a resolver that the app installs with `security.set_token_version_resolver()`, so the security module keeps no database import.
- Bumped by: `POST /api/auth/password-reset-confirm`, `PATCH /api/users/me/password`, both admin reset routes, and a real role change on `PATCH /api/users/{id}`. Every token issued before the change is rejected on its next use.
- A deactivated or deleted account resolves to `None`, which rejects its tokens.
- Tokens issued before this change carry no `tv` claim and are rejected, so each user signs in once after the upgrade.
- Cost: one indexed lookup on `users.email` per authenticated request.
- The static bearer tokens (`ADMIN_AUTH_TOKEN` and the tier tokens) are configuration, not per-user sessions. Rotate the value to revoke them.

### Privilege escalation through `users.role`
`PATCH /api/users/{id}` and `POST /api/users` write the free-text `role` column, and several labels map to sign-in tiers (`_LEGACY_LOGIN_TIERS`). Any holder of `identity.manage` could therefore promote an account, or their own account, to Global Admin at the next sign-in. `_assert_role_assignable()` rejects a tiered label at or above the caller's own tier. Editing your own record goes through the same rank check, so self-promotion is covered too. Non-tiered labels such as `Developer` still work.

### Password change re-authentication
`PATCH /api/users/me/password` accepted a new password on bearer-token authority alone, so a stolen token meant full account takeover. The route now re-authenticates first:
- an account that already has a password must send `current_password`, checked against the stored PBKDF2 hash (`frontend/src/pages/ResetPassword.tsx` sends it);
- an account with no password yet (an OIDC-only user) must send `otp_code` from `POST /api/auth/password-reset-request`, so a stolen token cannot add password login to that account. The approval gate runs before the code check, so a refused request does not burn the one-time code.

### Query and ordering hardening
- `_find_user_by_email()` and `_login_memberships()` compare case-insensitively in SQL (`lower(email) = :email`) instead of loading every row and filtering in Python; both run on unauthenticated paths.
- `POST /api/auth/otp-verify` now resolves the pending registration before consuming the OTP, so a missing row no longer burns a valid code.

### Secrets are not recoverable from the database
`api_keys.key_hash` used to hold the Fernet ciphertext of the provider secret, so anyone with `LLM_SECRET_KEY` and a database copy or backup could read every live key. The column now holds an HMAC-SHA256 digest keyed by `LLM_SECRET_KEY`/`AUTH_TOKEN_SECRET` (`_hash_api_key()`); the secret is never stored in a form that can be turned back into the key. The display prefix (`key_prefix`) is still stored in clear, as before. Rows written before this change still contain the old ciphertext; they are not read by any route, and they should be deleted or re-entered.

### Key rotation
`LLM_SECRET_KEY_PREVIOUS` accepts the old Fernet key during a rotation. New values are encrypted with `LLM_SECRET_KEY`; `decrypt_secret()` falls back to the previous key, so existing rows keep working. Remove the old key once every row has been rewritten.

### API documentation is not public
`/docs`, `/redoc` and `/openapi.json` publish the full route and schema map. They are now served only when `AUTH_ENABLED=false`; an authenticated deployment returns 404 for all three.

### Request body limit
A middleware rejects `POST`/`PUT`/`PATCH` bodies above `MAX_REQUEST_BODY_BYTES` (default 1 MiB) with 413. The declared `Content-Length` is checked first, and a chunked body is counted as it arrives, so neither a large header nor a streamed body can exhaust memory.

### Central request audit
The audit trail no longer depends on each handler remembering to write a row. One middleware records every mutating `/api/*` call (except `/api/auth/*`, which keep their own detailed rows) in `access_audit_events`: caller subject, `http.<method>`, path, status, and outcome (`success`, `denied` for 401/403, or `error`). A failure to write the row is logged and never changes the response. A row is written only when an authenticated caller was identified. An unauthenticated request is refused with 401 and raises a security alert, but writes no audit row, so anonymous traffic cannot fill the table.

### Sign-in timing
`POST /api/auth/login` now runs one PBKDF2 verification even for an unknown or inactive account (against a fixed dummy hash), so response time does not show whether an email exists. The generic error message and the audit row are unchanged.

### Password reuse
`PASSWORD_HISTORY_COUNT` (default 3) was configured but unused. The current hash and the last N hashes are now kept in `users.password_history` (additive column, applied to existing databases at startup) and the new password is compared against them. Reuse is refused with 400. This applies to password reset, self-service change, and both admin reset routes.

### Alerting on rejected requests
Rejected and throttled requests now write a `security_alert` WARNING line (`app.security` logger) with event, detail, path and client address. Login, OTP, registration, enrollment and missing/invalid bearer tokens are covered. When `SECURITY_ALERT_WEBHOOK_URL` is set, the same data is POSTed there (best effort, 5-second timeout, never blocks the request) at most once per event/detail pair per `SECURITY_ALERT_MIN_INTERVAL_SECONDS` (default 60). Point your log pipeline at the WARNING line if you do not use the webhook.

### Container hardening
The runtime images run as an unprivileged user (uid 10001 for the backend, the unprivileged nginx image as uid 101 for the frontend, listening on 8080). Both services in `docker-compose.yml` run read-only with a `/tmp` tmpfs, drop all capabilities, set `no-new-privileges`, and pass the unprivileged uid explicitly. The backend has a healthcheck on `/api/health`, and the frontend waits for it, so nginx does not serve 502 while the API starts. Only the `backend-data` volume is writable; it is mounted at `/app/data` so it never hides the code in the image.

### Dependency and secret scanning
`.github/workflows/security.yml` runs `pip-audit` on the backend requirements, `npm audit --audit-level=high` on the frontend, and a gitleaks scan of the full history on every push and pull request, plus weekly.

## Accepted risks and remaining items

- **Step-up MFA challenges.** Tracked; not enforced. A stolen session token still works until `token_version` changes. Recommended next step.
- **Approvals workflow for high-impact operations.** Tracked; not enforced.
- **Partner tenant membership is keyed by the account's email string** (`tenant_memberships.subject`). The subject must match the sign-in email, so changing a user's email would need the membership row updated too. Memberships are only granted by an authenticated administrator and are re-resolved on every request, so this is a data-integrity risk, not an authentication bypass.
- **Internal endpoints set `app.bypass_rls`** on PostgreSQL (`_rls_context(..., bypass=True)`), because the internal console is not tenant scoped. A defect in an internal handler could therefore read partner rows. Partner routes always set the tenant context.
- **Tenant data isolation of exports, jobs and caches** needs an integration check against the deployed stack.
- **Live IdP pilot.** OIDC transport is implemented and unit-tested; a real provider has not been wired yet.
