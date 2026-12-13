# LLM Governance Console — Project Overview & Configuration Reference

**Definitive central reference for all configuration specifications.**
This document is the foundational context for all project-related tasks. Before proposing or implementing **any** modification to the codebase (regardless of access level), you must reference this document and provide a detailed justification for each change, explaining its necessity and impact on existing configuration and dependencies.

---

## 1. Project Overview

- **Name:** LLM Governance Console
- **Purpose:** Local-first portfolio application for managing offline Ollama deployments and paid LLM subscriptions.
- **Git Remote:** `https://github.com/MAHESHKUMARREDDY-cmd/llm-governance-console.git`
- **Branch:** `main` (protected)
- **Project Root:** `C:\Users\mchen\llm-governance-console`
- **Backend Directory:** `C:\Users\mchen\llm-governance-console\backend`
- **Frontend Directory:** `C:\Users\mchen\llm-governance-console\frontend`

---

## 2. Port Numbers & Network Configurations (Exhaustive)

| Service | Port (Host) | Port (Container/Internal) | Protocol | Purpose |
|---------|-------------|---------------------------|----------|---------|
| Backend + Frontend SPA (single container) | 8000 | 8000 | HTTP | Combined FastAPI API + embedded React SPA |
| PostgreSQL (postgres profile) | 5432 | 5432 | TCP | Relational database with tenant RLS |
| Ollama (external dependency) | 11434 | 11434 | HTTP | Local Ollama LLM embedding/inference server |

### Network Configuration Details

**Vite Dev Server** (`frontend/vite.config.js:13-22`):
- `host`: `0.0.0.0`
- `port`: `5173`
- Proxy: `^/api/` → `http://localhost:8000` (`changeOrigin: true`)

**Docker Compose** (`docker-compose.yml`):
- Single service: `backend` (container internal port 8000 mapped to host 8000)
- `--profile postgres`: adds `postgres:5432`
- The React frontend is built at image build time (multi-stage Dockerfile) and its static
  assets (`frontend-dist/`) are embedded in the Python image. FastAPI serves the SPA via
  `/assets` static mount + catch-all route returning `index.html` for client-side routes.
- Ollama URL referenced from host: `http://host.docker.internal:11434`

**Environment Variable Defaults** (`.env.example`):
- `OLLAMA_URL=http://localhost:11434`
- `DATABASE_URL=sqlite:///./llm_governance.db` (default local dev)
- PostgreSQL alternative: `postgresql+psycopg2://govapp:govapp@postgres:5432/governance`
- `POSTGRES_USER`: `governance` (default)
- `POSTGRES_PASSWORD`: `governance` (default)
- `POSTGRES_DB`: `governance` (default)
- `GOVAPP_PASSWORD`: `govapp` (default)

**Authentication (RBAC):**
- `AUTH_ENABLED=false` (local development — all requests run as local admin)
- `AUTH_TOKEN_SECRET`: required in production (falls back to `LLM_SECRET_KEY`, then local-dev default)
- `AUTH_TOKEN_TTL_SECONDS=28800`
- Admin credentials (local dev): `admin@llm.local` / `Admin@123`

---

## 3. Service Dependencies

### Core Runtime Dependencies

| Dependency | Version/Requirement | Role | Connection |
|------------|---------------------|------|------------|
| Python | 3.11+ | Backend runtime | N/A |
| FastAPI | — | Backend web framework | N/A |
| SQLAlchemy | — | ORM / database abstraction | SQLite or PostgreSQL |
| Pydantic | v2 | Data validation/settings | N/A |
| pytest | — | Backend testing | N/A |
| Node.js | — | Frontend runtime (Windows PATH: `C:\Program Files\nodejs`) | N/A |
| npm | — | Frontend package manager | N/A |
| Bun | 1.4.5+ (global via npm under `%APPDATA%\npm`) | freee-mcp build/runtime | N/A |
| React | 18 | Frontend UI framework | N/A |
| Vite | 5.x | Frontend dev server & build tool | N/A |
| Vitest | — | Frontend testing | N/A |
| Recharts | — | Frontend charting library | N/A |
| Ollama | — | Local LLM embedding/inference | `http://localhost:11434` |
| Ollama Model | `nomic-embed-text:latest` | Required embedding model; backend init fails with "Model not found" if absent | N/A |
| PostgreSQL | 16 (Docker `postgres:16-alpine`) | Relational DB with tenant RLS (optional profile) | `postgres:5432` |
| Docker | — | Container orchestration | N/A |
| Docker Compose | — | Multi-service deployment | N/A |

### External Integration Dependencies (Separate Projects)

| Integration | Location | Runtime | Credentials | Notes |
|-------------|----------|---------|-------------|-------|
| freee-mcp | `C:\Users\mchen\freee-mcp` | Bun 1.4.5 + Node.js 26.14.0 | `FREEE_CLIENT_ID`, `FREEE_CLIENT_SECRET` (system env vars) | Paid freee account required |
| local-freee-mcp (mock) | `C:\Users\mchen\local-freee-mcp` | Node.js 26.14.0 + TypeScript 5.6 | None (mock data) | 8 tools: list_companies, get_company, list_account_items, list_partners, list_journals, get_journal, create_journal, get_trial_balance |
| Claude Desktop Config | `%APPDATA%\Claude\claude_desktop_config.json` | — | — | Keys: `freee-mcp`, `local-freee` |

---

## 4. Environment Configuration

### Backend (`.env`)
| Variable | Default | Description |
|----------|---------|-------------|
| `OLLAMA_URL` | `http://localhost:11434` | Ollama API endpoint |
| `DATABASE_URL` | `sqlite:///./llm_governance.db` | SQLite (dev) or PostgreSQL (compose postgres profile) |
| `APP_SURFACE` | (unset) | `""` = combined app; `"internal"` prunes `/api/partner/*`; `"partner"` keeps only `/api/partner/*` + `/api/health` |
| `AUTH_ENABLED` | `false` | Enable token-based auth/RBAC |
| `ADMIN_AUTH_TOKEN` | (unset) | Legacy Global Admin token |
| `VIEWER_AUTH_TOKEN` | (unset) | Legacy Standard User token |
| `GLOBAL_ADMIN_AUTH_TOKEN` | (unset) | Per-tier token |
| `SUPER_ADMIN_AUTH_TOKEN` | (unset) | Per-tier token |
| `SYSTEM_ADMIN_AUTH_TOKEN` | (unset) | Per-tier token |
| `STANDARD_ADMIN_AUTH_TOKEN` | (unset) | Per-tier token |
| `STANDARD_USER_AUTH_TOKEN` | (unset) | Per-tier token |
| `PARTNER_AUTH_TOKEN` | (unset) | Partner-audience token |
| `AUTH_TOKEN_SECRET` | (unset, fallback to `LLM_SECRET_KEY`) | JWT signing secret |
| `AUTH_TOKEN_TTL_SECONDS` | `28800` | Token TTL in seconds |
| `BOOTSTRAP_ADMIN_EMAIL` | `admin@llm.local` | First-run admin bootstrap email |
| `BOOTSTRAP_ADMIN_PASSWORD` | (unset) | First-run admin bootstrap password |
| `SEED_DEMO_DATA` | `true` (dev only) | Seed demo logins |
| `SEED_STAFF_PASSWORD` | `Support@123` | Seeded staff password |
| `SEED_PARTNER_PASSWORD` | `Partner@123` | Seeded partner password |
| `OIDC_ISSUER` | (unset) | OIDC issuer URL |
| `OIDC_JWKS_URL` | (unset) | Override default `<OIDC_ISSUER>/.well-known/jwks.json` |
| `OIDC_AUDIENCE` | (unset) | Internal API audience |
| `OIDC_PARTNER_AUDIENCE` | (unset) | Partner API audience |
| `OIDC_ROLES_CLAIM` | `roles` | or `"groups"` |
| `OIDC_JWKS_CACHE_TTL` | `300` | JWKS cache TTL seconds |
| `OIDC_CLOCK_SKEW_SECONDS` | `60` | Clock skew tolerance |
| `PASSWORD_MIN_LENGTH` | `12` | Minimum password length |
| `PASSWORD_REQUIRE_UPPER` | `true` | Require at least one uppercase letter |
| `PASSWORD_REQUIRE_LOWER` | `true` | Require at least one lowercase letter |
| `PASSWORD_REQUIRE_DIGIT` | `true` | Require at least one digit |
| `PASSWORD_REQUIRE_SPECIAL` | `true` | Require at least one special character |
| `PASSWORD_HISTORY_COUNT` | `3` | Password history count |

### Frontend (`.env`, Vite vars prefixed with `VITE_`)
- All frontend environment variables must be prefixed with `VITE_`.

---

## 5. Directory Structure

```
llm-governance-console/
├── backend/              # FastAPI application (Python) + embedded frontend SPA
│   ├── app/
│   │   ├── main.py       # FastAPI app; serves /api/* routes + SPA fallback
│   │   │                 # Pydantic v2 Config warnings (lines 400-726)
│   │   │                 # datetime.utcnow() deprecation (lines 1366, 1549, 1555, 1592, 1598, 1618)
│   │   └── partner_app.py # Partner-only surface
│   ├── Dockerfile        # Multi-stage: builds React frontend + embeds in Python image
│   ├── Dockerfile.partner
│   ├── requirements.txt
│   ├── tests/
│   ├── .env
│   └── .venv/            # Local virtual environment
├── frontend/             # React 18 + Vite source (built at image build time)
│   ├── src/
│   ├── vite.config.js    # Dev server config (port 5173, API proxy to :8000)
│   ├── package.json
│   ├── package-lock.json
│   ├── .env
│   └── node_modules/
├── deploy/
│   └── postgres/
│       ├── 01-app-role.sql    # Creates govapp non-superuser role
│       └── rls.sql            # Row-level security policies
├── docker-compose.yml    # Multi-service orchestration
├── .env.example          # Environment variable template
├── .gitignore
├── AGENTS.md             # Agent instructions (build/test/lint)
├── llm_governance.db     # Local SQLite database
├── netlify.toml
├── README.md
└── PROJECT_OVERVIEW.md   # This document
```

### 5.5 Frontend SPA Serving (single container)

When built as a single container, the React frontend is built at image build
time (multi-stage Dockerfile) and its static assets are copied into
`./frontend-dist/`. FastAPI serves the SPA via:

- `StaticFiles` mount at `/assets` → serves JS/CSS assets from
  `frontend-dist/assets/`
- Catch-all route `/{full_path:path}` → returns `frontend-dist/index.html` for
  all non-API client-side routes (SPA fallback)

All non-`/api/*` paths are treated as public (no authentication required), so the
login page and UI load without a token. Only `/api/*` endpoints require
authentication, with `/api/auth/login` and `/api/health` as explicit public
exceptions (`backend/app/security.py:473`).

---

## 6. Build & Test Commands

### Backend
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python -m pytest tests -v
python -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

### Frontend
```powershell
cd frontend
npm install
npm run dev -- --host 0.0.0.0 --port 5173
npm run build
npm run test -- --run
```

From project root:
```powershell
npm --prefix frontend ci
npm --prefix frontend run test -- --run
npm --prefix frontend run build
```

### Docker
```powershell
docker compose config
docker compose up -d                    # Single container (backend+frontend:8000)
docker compose --profile postgres up -d # Add PostgreSQL (5432)
docker compose down -v                  # Stop and remove volumes (resets DB)
```

### Full CI (GitHub Actions)
```powershell
pytest backend/tests -v
npm --prefix frontend ci
npm --prefix frontend run build
```

---

## 7. Critical Error Patterns to Avoid

1. **Pydantic v2 Config Deprecation:** Use `model_config = ConfigDict(from_attributes=True)` instead of class-based `config`. See `backend/app/main.py` lines 400-726.
2. **datetime.utcnow() Deprecation:** Use timezone-aware `datetime.now(timezone.utc)`. Found in `backend/app/main.py` lines 1366, 1549, 1555, 1592, 1598, 1618.
3. **asyncio.iscoroutinefunction Deprecation:** Use `inspect.iscoroutinefunction()` instead.
4. **Node.js PATH Issues:** On Windows, ensure `C:\Program Files\nodejs` is in PATH for npm/npx.
5. **Ollama Model Requirement:** Backend initialization fails with "Model not found" if `nomic-embed-text:latest` is not pulled in Ollama.
6. **SPA Fallback:** All client-side routes must route to `index.html` in production or pages will fail.
7. **RLS / Superuser:** Backends must connect as non-superuser `govapp` role; superusers bypass RLS unconditionally.

---

## 8. Frontend Routes

| Route | Page |
|-------|------|
| `/access-control` | Access & Roles (Admin) |
| `/partner` | Vendor Management (Admin) |
| `/reset-password` | Password reset (self-reset after first login, or admin reset) |
| Other client-side paths | Require SPA fallback to `index.html` |

### 8.5 Authentication Flow — Password Change on First Login

**Global Admin (single admin account):**
- Bootstrapped on first container start via `BOOTSTRAP_ADMIN_PASSWORD` env var (default email: `admin@llm.local`).
- Created with `must_change_password=true`, so the first login forces a password reset.
- Has `identity.manage` permission: can create, update, delete, and reset passwords for all other users.

**New user creation (by Global Admin):**
- `POST /api/users` creates a user with `must_change_password=true`, `is_first_login=true`, and a temporary password.
- The new user logs in with the temporary password. If their email domain is managed (`gmail.com`, `outlook.com`, etc.), the login returns `otp_required=true` with a pre-auth token, and the frontend must complete OTP verification before the password is accepted.
- After OTP verification, the user sets a new strong password via `PATCH /api/users/me/password`, which clears `must_change_password` and `is_first_login`.
- Users on non-managed domains skip OTP and proceed directly to password reset.

**Admin-initiated password reset:**
- `PATCH /api/users/{user_id}/reset-password` (requires `identity.manage`) sets a new temporary password and `must_change_password=true` for the target user.

**First-login OTP flow (managed domains: gmail.com, outlook.com, etc.):**
1. User submits email + password to `POST /api/auth/login`.
2. If `is_first_login=true` and domain is managed, the endpoint returns `otp_required=true` with a pre-auth token (password is not validated yet).
3. Frontend calls `POST /api/auth/otp-request` to send an OTP to the user's email.
4. User enters the OTP; frontend calls `POST /api/auth/otp-verify`. This sets `is_first_login=false` on the user record.
5. User calls `POST /api/auth/login` again with email + password — password is now validated normally and a full JWT is issued.
6. If `must_change_password=true`, the user is redirected to `/reset-password` to set a new strong password.

**Endpoints:**

| Method | Endpoint | Permission | Description |
|--------|----------|------------|-------------|
| POST | `/api/auth/login` | Public | Login with OTP pre-auth for first-time managed-domain users; returns `must_change_password`, `otp_required`, `pre_auth` flags |
| POST | `/api/auth/otp-request` | Public | Request OTP for first-login or password-reset (rate-limited) |
| POST | `/api/auth/otp-verify` | Public | Verify OTP code; clears `is_first_login` for first-login purpose |
| POST | `/api/auth/password-reset-request` | Public | Initiate password reset via OTP (no account enumeration) |
| POST | `/api/auth/password-reset-confirm` | Public | Confirm password reset with new strong password after OTP verification |
| GET | `/api/users` | `identity.read` | Lists users (includes `must_change_password`, `is_first_login`, `email_verified`) |
| POST | `/api/users` | `identity.manage` | Creates user with `must_change_password=true`, `is_first_login=true` |
| PATCH | `/api/users/{user_id}` | `identity.manage` | Updates user (incl. password, enforces complexity) |
| DELETE | `/api/users/{user_id}` | `identity.manage` | Soft-deletes user (is_active=false) |
| PATCH | `/api/users/me/password` | Authenticated | Self password reset (clears `must_change_password`) |
| PATCH | `/api/users/{user_id}/reset-password` | `identity.manage` | Admin resets user password by ID (sets `must_change_password=true`) |
| PATCH | `/api/users/reset-password-by-email` | `identity.manage` | Admin resets user password by email lookup (sets `must_change_password=true`) |
| POST | `/api/users/me/password-change-request` | Authenticated | User requests password change (needs admin approval) |
| GET | `/api/users/password-change-requests` | `identity.manage` | Admin lists pending password change requests |
| PATCH | `/api/users/password-change-requests/{request_id}` | `identity.manage` | Admin approves/rejects a password change request |

### 8.6 Password Security Policy

**Password complexity requirements** (configurable via environment variables):

| Setting | Env Var | Default |
|---------|---------|---------|
| Minimum length | `PASSWORD_MIN_LENGTH` | 12 |
| Require uppercase | `PASSWORD_REQUIRE_UPPER` | true |
| Require lowercase | `PASSWORD_REQUIRE_LOWER` | true |
| Require digit | `PASSWORD_REQUIRE_DIGIT` | true |
| Require special char | `PASSWORD_REQUIRE_SPECIAL` | true |
| Password history count | `PASSWORD_HISTORY_COUNT` | 3 |
| OTP code length | `OTP_CODE_LENGTH` | 6 |
| OTP expiry (minutes) | `OTP_EXPIRY_MINUTES` | 10 |
| OTP rate-limit cooldown (seconds) | `OTP_RATE_LIMIT_COOLDOWN_SECONDS` | 60 |
| OTP max sends per hour | `OTP_MAX_SEND_PER_HOUR` | 5 |

Common weak passwords (e.g. "password", "admin123") are rejected. Password complexity is enforced on all password-setting endpoints: user creation, user update, self-reset, admin reset, and approved change requests.

**OTP / first-login flow:**
- Managed domains requiring OTP on first login: `gmail.com`, `outlook.com`, `outlook.co.uk`, `hotmail.com` (configurable via `MANAGED_LOGIN_DOMAINS` in code).
- OTP codes are single-use, expire after 10 minutes, and allow max 5 attempts.
- OTP requests are rate-limited: 1 per minute, 5 per hour per email.
- Pre-auth tokens (issued when OTP is required) expire after 10 minutes.

**Password change request workflow:**
1. User submits a password change request with a reason via `POST /api/users/me/password-change-request`
2. Global Admin reviews pending requests at `GET /api/users/password-change-requests`
3. Admin approves or rejects via `PATCH /api/users/password-change-requests/{request_id}`
4. Once approved, the user can set their new password via `PATCH /api/users/me/password`
5. First login (bootstrap admin with `must_change_password=true`) allows direct reset without pre-approval

---

## 9. Git Workflow

- **Branch:** `main` (protected)
- **Commit Convention:** Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:`)
- **Pre-push:** Run local tests and lint
- **Secrets:** Never commit `.env`, API keys, or credentials

---

## 10. Mandatory Operational Protocol

**This protocol applies to ALL future interactions regarding this repository.**

### 10.1 Documentation Review Requirement

Before proposing or implementing **any** modification to the codebase—regardless of access level, role, or permission—you must:

1. **Read this `PROJECT_OVERVIEW.md` document in full.**
2. **Internalize** all port numbers, network configurations, service dependencies, environment variables, and critical error patterns contained herein.
3. **Reference this document** as the foundational context for the proposed change.

### 10.2 Change Justification Requirement

For every proposed modification, you must provide a **detailed written justification** that explicitly addresses:

- **Necessity:** Why is this change required? What problem does it solve?
- **Impact on Configuration:** How does this change affect existing port numbers, network configurations, environment variables, or service dependencies?
- **Impact on Dependencies:** Does this change add, remove, or modify any service dependency (Ollama, PostgreSQL, freee-mcp, local-freee-mcp, etc.)?
- **Impact on Error Patterns:** Could this change trigger or resolve any of the Critical Error Patterns listed in Section 7?
- **Risk Assessment:** What is the potential for regression or breakage?

### 10.3 Prohibited Actions

- No codebase modification may proceed without the justification described in 10.2.
- No port number, network configuration, or service dependency may be added, removed, or changed without first consulting Sections 2 and 3 of this document.
- No environment variable may be introduced without updating Section 4 of this document.
- No change may be made that contradicts the Critical Error Patterns in Section 7 without explicit remediation.

---

## 11. Revision History

| Version | Date | Author | Changes |
|---------|------|--------|---------|
| 1.0 | 2026-12-13 | Kilo | Initial comprehensive project overview |
| 1.1 | 2026-12-13 | Kilo | Added `must_change_password` auth flow: new User column, LoginResponse flag, self-reset (`PATCH /api/users/me/password`) and admin-reset (`PATCH /api/users/{user_id}/reset-password`) endpoints, frontend ResetPassword page, Users page status column, login redirect on `must_change_password=true` |
| 1.2 | 2026-12-13 | Kilo | Added password security policy: password complexity validation (length, uppercase, lowercase, digit, special char), common password rejection, `PasswordChangeRequest` model/table, request/approve/reject endpoints, frontend ResetPassword request mode, Users page password change request approval card, password strength feedback |
| 1.3 | 2026-12-13 | Kilo | Added OTP-based first-login authentication for managed domains (gmail.com, outlook.com, etc.): `otp_codes` and `email_verifications` tables, `is_first_login` and `email_verified` User columns, `POST /api/auth/otp-request`, `POST /api/auth/otp-verify`, `POST /api/auth/password-reset-request`, `POST /api/auth/password-reset-confirm` endpoints, pre-auth token issuance/verification, login endpoint OTP pre-auth flow, OTP rate limiting and complexity enforcement on all password-setting endpoints |
| 1.4 | 2026-12-13 | Kilo | Fixed infinite OTP loop: `verify_otp` now sets `is_first_login=false` after successful first-login OTP verification; added `PATCH /api/users/reset-password-by-email` endpoint + `PasswordResetByEmail` schema for admin email-based reset; added `is_first_login`/`email_verified` to `UserRead` schema; rewrote frontend `Login.tsx` with full OTP flow (send → verify → retry login); fixed `ResetPassword.tsx` admin mode to use email-based endpoint; fixed `!mode` boolean bugs |

---

**End of Document.** This file is the definitive central reference for all configuration specifications of the `llm-governance-console` project.