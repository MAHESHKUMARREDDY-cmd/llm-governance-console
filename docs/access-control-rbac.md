# User Access, RBAC, and Partner Tenant Isolation

## Purpose and current state

This design adds managed identities, fine-grained authorization, and an external
partner console without changing the existing local-first console's role or
resource semantics in one disruptive cutover.

### Implemented in this codebase (RBAC v1)

The permission catalog, tier enforcement, partner tenancy, and audit trail
below are **implemented and tested** (`backend/app/security.py`,
`backend/tests/test_rbac.py`):

- **Five internal tiers** — Global Admin, Super Admin, System Admin,
  Standard Admin, Standard User — each mapped to a named permission set in
  `ROLE_PERMISSIONS`. Tiers are not an inheritance chain: System Admin does
  not gain Super Admin's business permissions or vice versa.
- **Granular write guards.** All 40 previously `require_admin`-guarded write
  routes now require a named permission (e.g. VM power → `infrastructure.operate`,
  subscriptions → `subscription.manage`, user creation → `identity.manage`,
  alert acknowledgement → `incident.contain`). `require_admin` remains exported
  for compatibility.
- **Zero-disruption legacy mapping.** `AUTH_ENABLED=false` still yields the
  local-development admin; `ADMIN_AUTH_TOKEN` still yields `role="admin"`
  (now tier `global_admin`) and `VIEWER_AUTH_TOKEN` still yields
  `role="viewer"` (now tier `standard_user`). Optional per-tier tokens
  (`GLOBAL_ADMIN_AUTH_TOKEN`, `SUPER_ADMIN_AUTH_TOKEN`,
  `SYSTEM_ADMIN_AUTH_TOKEN`, `STANDARD_ADMIN_AUTH_TOKEN`,
  `STANDARD_USER_AUTH_TOKEN`) exercise the other tiers without OIDC.
- **Audience separation.** `enforce_audience` runs on every request:
  `/api/partner/*` requires a partner-audience identity (`PARTNER_AUTH_TOKEN`)
  and every other path requires an internal identity. The permission sets are
  disjoint, so cross-audience calls fail with 403 in both directions.
- **Additive data model** (new tables only; existing rows untouched):
  `partner_tenants`, `tenant_memberships` (unique per tenant+subject),
  `role_assignments` (subject, tier, scope, grantor), and append-only
  `access_audit_events`. Grants/revocations/tenant changes write audit rows.
- **Self-escalation impossible:** role-assignment creation rejects grants to
  the caller and grants at/above the caller's own tier (Global Admin exempt);
  revocation of one's own assignment is rejected.
- **Partner endpoints:** `GET /api/partner/me/tenants`,
  `GET /api/partner/tenants/{id}/summary` (404 for non-members — no existence
  leak), `POST/DELETE …/members` gated by the caller's tenant role
  (Tenant Admin cannot grant/remove Tenant Owner). Tenant context is resolved
  from the membership row, never from a caller-supplied tenant id.
- **UI:** the internal Access & Roles page (`/access-control`) now reads
  `/api/access-control/me` and shows the enforced tier; the Partner Console
  (`/partner`) is a standalone shell outside the internal layout that only
  calls `/api/partner/*`.
- **OIDC transport (JWKS/RS256)** — `verify_oidc_token` validates JWT bearers
  against the provider JWKS: RS256 only (rejects `alg=none`/HMAC), signature,
  issuer, audience (internal vs partner, partner checked first), `exp`/`nbf`
  with clock skew, and a TTL cache with one refetch on unknown `kid` for key
  rotation. Configure via `OIDC_ISSUER`/`OIDC_JWKS_URL`, `OIDC_AUDIENCE`,
  `OIDC_PARTNER_AUDIENCE`, `OIDC_ROLES_CLAIM` (default `roles`). Static tokens
  keep working alongside OIDC, so enablement is additive, not a flag day.
  Verified claims feed `identity_from_oidc_claims` (highest mapped tier wins,
  unknown roles default to Standard User; partner claims never map internal).
- **Read-endpoint guards and identity scope filtering.** Every GET route now
  carries a named read permission (`identity.read`, `inventory.read`,
  `usage.read`, …; dashboard/reports accept `usage.read` or `budget.read`).
  `/api/users`, `/api/users/assignments`, and `/api/users/{id}/assignments`
  additionally scope non-managers (`identity.manage` holders see all) to the
  business `User` record linked by the caller's verified email claim;
  other users' assignments return the same 404 as a missing user.
- **PostgreSQL row-level security (defense in depth).** Application checks
  remain authoritative; `_rls_context()` also binds transaction-local
  `app.tenant_id`/`app.subject`/`app.bypass_rls` settings on PostgreSQL (no-op
  on SQLite), and `deploy/postgres/rls.sql` enables + FORCES RLS on
  `partner_tenants`, `tenant_memberships`, `access_audit_events`, and
  `role_assignments` with fail-closed policies. Internal tenant-admin and
  role-assignment handlers set the bypass explicitly. The compose
  `rls-init` service applies the script once backend-created tables exist.
  Backends must connect as the non-superuser `govapp` role
  (`deploy/postgres/01-app-role.sql`): superusers bypass RLS
  unconditionally, and the compose bootstrap user is a superuser.
  **Live-verified on PostgreSQL 16** via the `RLS Verify` GitHub Actions
  workflow (`scripts/verify_rls.py` against a postgres service container):
  fail-closed with no context, bypass visibility, tenant/subject scoping,
  cross-tenant INSERT blocked by WITH CHECK, and partner endpoints through
  the app. The local dev machine cannot run PostgreSQL (no Docker, and
  Windows Application Control blocks portable binaries), so the compose
  `rls-init` shell entrypoint itself is the only piece not executed there.
- **Separate partner deployment.** `backend/app/partner_app.py` (run via
  `backend/Dockerfile.partner`) prunes the router to `/api/partner/*` plus
  `/api/health` — internal routes 404 rather than merely rejecting tokens.
  `APP_SURFACE=internal|partner` prunes the combined app the same way.
  `frontend/Dockerfile.partner` builds with `VITE_SURFACE=partner` (only
  `/partner` is routed) and `frontend/nginx.partner.conf` proxies only
  `/api/partner/` (+ health) to `partner-backend`. Compose profiles:
  `partner` (partner-backend `:8001`, partner-frontend `:5175`) and
  `postgres` (PostgreSQL + `rls-init`).

Not yet enforced (tracked rollout work, see "Safe rollout"): partner
exports/jobs/cache isolation verification, step-up MFA challenges, and the
approvals workflow.

### Baseline before RBAC v1

Previously, `backend/app/security.py` supported two static bearer tokens
(`admin` and `viewer`); `AUTH_ENABLED=false` created a local development
admin. The `users` table's `role` field is display metadata, not an
authorization grant. The API had broad `require_admin` checks on many
writes, while some reads were available to any authenticated identity.
These static tokens remain supported only as a transitional/local mechanism,
not as the identity layer for an internet-facing service.

The target design uses centralized OIDC authentication, server-side
permission checks, and resource scopes. Existing endpoints and UI remain the
internal governance application. Partners use a separate console and API
audience with tenant-bound data access; they do not get an account in the
internal admin hierarchy.

## Core authorization rules

1. **Deny by default.** Each API action has an explicit permission requirement.
   Missing identity, permission, scope, or tenant membership denies the request.
2. **Server is authoritative.** Hiding buttons in React is only a usability
   feature; FastAPI checks the permission on every request.
3. **RBAC plus scope (ABAC).** A role grants action classes; organization,
   module, resource, and tenant attributes limit the resources the action can
   touch.
4. **No implicit escalation.** A higher tier may administer lower-tier grants
   only within its boundary. Users cannot grant permissions they do not hold,
   change their own grants, or modify an equal/higher-level administrator.
5. **Least privilege and separation of duties.** Prefer scoped roles, require
   approval for high-impact actions, and separate change initiation from
   approval where feasible.
6. **Tenant context comes from verified membership.** Never authorize from a
   caller-supplied `tenant_id`, URL, or unverified token claim alone.
7. **Sensitive values are not role-readable.** Secret values are write-only or
   brokered; even administrators see metadata, masked values, and audit events,
   not reusable plaintext credentials.

## Internal identity and authorization structure

### Role tiers

Roles are assigned through `role_assignments`, not the existing free-form
`users.role` display field. Each assignment names a role and a scope. A user
may hold several assignments, and effective permissions are the union of
allowed grants after scope checks. Explicit denies (for example, suspended
identity or revoked tenant membership) always win.

| Role | Boundary and intended responsibility |
|---|---|
| **Tier 1 — Global Admin** | Root control of the platform: global security/configuration, organization and tenant lifecycle, emergency recovery, and all internal scopes. Use only for a small, audited break-glass group; daily accounts should not use this role. |
| **Tier 2 — Super Admin** | Broad organizational governance across assigned organizations: manage organizational admins, users, policy, subscriptions, budgets, and reports. Cannot change root identity-provider trust, global security controls, or another Global Admin. |
| **Tier 3 — System Admin** | Technical operation of assigned environments: service health, Ollama/VM infrastructure, backups, operational configuration, and incident response. Does not automatically receive user, contract, budget, or business-policy administration or access to secret plaintext. |
| **Standard Admin** | Delegated operational management for explicitly assigned organization, module, or resource scopes, such as user assignments, subscription inventory, or a particular Ollama environment. Cannot expand their own scope or manage platform-wide identity/security. |
| **Standard User** | Routine, non-administrative use: read permitted inventory and reports, see own subscription assignments, and use approved governed capabilities. No administration, configuration, or destructive operation by default. |

Tiers describe authority, not a mandatory inheritance chain. For example,
System Admin is not automatically a Super Admin. If a business process needs a
combination, assign separate roles with distinct scopes and log the grant.

### Internal permission matrix

`R` = read; `C/U` = create or update; `D` = delete/deactivate; `X` = execute an
operational action; `A` = administer access; `—` = denied. `Scoped` means only
the role assignment's organization/module/resource scope. `Own` means the
authenticated user's own records. All sensitive writes must be audited.

| System action / data | Global Admin | Super Admin | System Admin | Standard Admin | Standard User |
|---|---:|---:|---:|---:|---:|
| Global security, IdP, auth policy, encryption configuration | R/C/U/X | — | R (operational status only) | — | — |
| Organizations and internal tenant lifecycle | R/C/U/D | R/C/U (assigned orgs) | R (technical identifiers only) | R (assigned scope) | — |
| Create/deactivate internal identities and role assignments | A | A (assigned orgs; not Global Admins) | — | A (delegated module roles only) | — |
| Change own role, scope, or privilege | — | — | — | — | — |
| Service health, telemetry, runtime configuration | R/C/U/X | R | R/C/U/X (assigned environments) | R (assigned module) | R (published status only) |
| Ollama hosts, VM hosts, provisioning, power, snapshots, restore | R/C/U/D/X | R (org scope; selected operations by policy) | R/C/U/D/X (assigned environments) | R/C/U/X (explicit resource scope) | R (approved inventory only) |
| Model inventory and sync | R/C/U/D/X | R/C/U (org scope) | R/C/U/X (assigned environments) | R/C/U/X (assigned scope) | R |
| Governance policies and routing rules | R/C/U/D/X | R/C/U/D/X (org scope) | R (technical status; no policy authorship) | R/C/U (assigned policy scope; approval may be required) | R (effective policy only) |
| Provider/platform and subscription metadata | R/C/U/D | R/C/U/D (org scope) | R (operational subset) | R/C/U/D (assigned module/scope) | R (approved subset) |
| Subscription seat assignments | R/C/U/D | R/C/U/D (org scope) | — | R/C/U/D (assigned users/subscriptions) | R (own assignments) |
| Budget, usage, and cost reports | R | R (org scope) | R (infrastructure metrics only) | R (assigned scope) | R (own/published summary) |
| API-key metadata, rotate/revoke | R/C/U/D | C/U/D (org scope, policy gated) | X (brokered rotation only, where delegated) | C/U/D (assigned scope, approval gated) | R (own key metadata only, if enabled) |
| API-key/connector secret plaintext | — (never returned) | — (never returned) | — (never returned) | — (never returned) | — (never returned) |
| Audit records | R (global) | R (org scope) | R (technical events) | R (assigned scope) | R (own security events only) |
| Restore, destructive operations, security incident containment | X (global emergency) | X (org scope, approval gated) | X (assigned environment, approved runbook) | X (only delegated low-risk actions) | — |

An application-specific permission catalog should back this matrix, rather than
scattering role-name checks through route handlers. Initial permission names:

```text
identity.read, identity.manage, access.grant, access.revoke,
org.read, org.manage, tenant.manage,
system.read, system.configure, infrastructure.read, infrastructure.manage,
infrastructure.operate, inventory.read, inventory.manage,
governance.read, governance.manage,
subscription.read, subscription.manage, assignment.manage,
usage.read, budget.read, api_key.metadata.read, api_key.metadata.manage,
audit.read, backup.manage, backup.restore, incident.contain
```

Partner permissions (disjoint namespace, granted only via tenant role):
`tenant.read`, `tenant.settings.manage`, `tenant.members.manage`,
`tenant.inventory.read`, `tenant.operate`, `tenant.usage.read`,
`tenant.api_key.request`, `tenant.audit.read`.

Add a permission per distinct high-impact operation when endpoint review shows
the operation needs separate approval or scope; do not use a generic
`admin=true` flag for the target system.

## Partner/vendor console

### Partner roles and matrix

Partner users authenticate against the partner identity plane and receive
permissions only through active membership in a tenant. They are never mapped
to one of the five internal roles.

| Partner action / data | Tenant Owner | Tenant Admin | Tenant Operator | Tenant Analyst | Tenant Viewer |
|---|---:|---:|---:|---:|---:|
| Tenant profile and instance settings | R/C/U | R/C/U (delegated settings) | R | R | R |
| Invite/deactivate tenant members and assign partner roles | A | A (cannot grant Owner) | — | — | — |
| View tenant model/instance inventory | R | R | R | R | R |
| Configure tenant-level approved model settings | C/U (policy gated) | C/U (delegated scope) | X (approved runbooks only) | — | — |
| Run tenant-approved operational tasks | X (approval gated) | X (approval gated) | X (allowlisted tasks) | — | — |
| View usage and cost summaries | R | R | R (operational subset) | R | R (published summary) |
| Manage tenant API-key metadata and request rotation | C/U/D (request/approval flow) | C/U/D (request/approval flow) | — | — | — |
| Read secret values, platform-global configuration, other tenants | — | — | — | — | — |
| View global governance rules, internal users, or internal audit | — | — | — | — | — |
| Read tenant audit trail | R | R (delegated subset) | R (own actions) | R (read-only subset) | — |

Tenant Owner does not imply access to internal governance data. Secret rotation
should be performed by a backend secret broker; the partner sees status and a
one-time confirmation, never a stored or re-readable secret.

### Partner login workflow

1. A tenant owner or internal onboarding operator creates a tenant record and
   sends a time-limited, single-use invitation to a verified partner email.
   The tenant remains isolated and inactive until provisioning completes.
2. The invitee follows the partner-console URL (separate origin) and accepts
   the invite. The server validates its signature, expiry, tenant binding, and
   single-use state before adding membership.
3. The user authenticates with the partner OIDC authority (tenant SSO where
   configured; otherwise an approved identity provider). Require MFA and
   verified email. Do not accept internal-console tokens at the partner API.
4. The partner API validates issuer, signature, audience, expiry, nonce, and
   authentication strength. It resolves the user's active tenant membership
   server-side and issues a short-lived session/token for that partner API
   audience only.
5. If the user belongs to multiple tenants, they explicitly select one; the
   server verifies membership and binds the session to that tenant. Switching
   tenants creates a new context and is audited.
6. Each request resolves permissions and tenant context from the verified
   session plus active membership. Queries and mutations are constrained to
   that tenant; a supplied tenant ID is only a resource selector to validate,
   never the source of authority.
7. Logout revokes the session/refresh token as supported. Deactivation,
   membership removal, or tenant suspension invalidates future access and
   revokes active sessions promptly.

### Internal admin login workflow

1. User opens the internal console and is redirected to the configured
   enterprise OIDC provider (Entra ID is the planned production integration).
2. The identity provider authenticates the user, enforces MFA/conditional
   access, and returns an authorization code. The backend exchanges it using
   the confidential-client flow, validating issuer, audience, signature,
   nonce/state, expiry, and PKCE/state protections as applicable.
3. The backend maps the immutable IdP subject to an active internal identity;
   email alone is not the stable identifier. Unknown users are denied or
   admitted only by a controlled, audited just-in-time provisioning policy.
4. The backend loads active role assignments and their scopes from its
   authorization store. Token role/group claims may help identify the user but
   are not trusted as the complete permission source.
5. The backend creates a short-lived session. Every protected request checks
   identity status, required permission, scope, and (where needed) approval.
   High-risk operations may require step-up MFA and re-authentication.
6. Logout, IdP disablement, role removal, or emergency revocation invalidates
   sessions. Log authentication successes/failures, grants, revocations,
   denied high-impact actions, and administrative changes without recording
   bearer tokens or secret material.

During migration, the existing static admin/viewer bearer tokens can be
translated to narrowly defined legacy permissions behind a compatibility
adapter. Keep them only for local/trusted deployments, give them a removal
date, and do not accept them at partner endpoints. Preserve `AUTH_ENABLED=false`
for local development only; production and any network-exposed environment
must fail closed when identity configuration is missing.

## Architectural distinction and tenant boundary

```text
Internal browser (internal origin)
  -> Internal BFF/API (internal OIDC audience)
     -> internal authorization service and governance data

Partner browser (partner origin)
  -> Partner BFF/API (partner OIDC audience; separate deployment identity)
     -> tenant membership/authorization check
     -> tenant-filtered partner data adapter
     -> tenant-isolated data store or database schema

Partner API has no route, credential, or network path to internal admin APIs.
```

The two consoles may share presentation components, but must not share an
authorization boundary. Use separate application registrations/audiences,
cookies (host-only, `Secure`, `HttpOnly`, `SameSite`), CSRF protections, API
routers, service identities, and deployment configuration. Do not put an
internal access token in browser storage or forward it to a partner service.
Network policies should permit partner services to reach only the partner
data adapter and explicitly approved brokers.

**Tenant storage:** Add immutable tenant IDs to partner-owned records and
memberships. For a PostgreSQL deployment, enforce tenant predicates in the
service/data-access layer and use PostgreSQL row-level security as defense in
depth; set tenant context transaction-locally so pooled connections cannot
leak context. For high-assurance or regulated partners, allow separate schemas
or databases as a stronger isolation option. Do not retrofit `tenant_id` onto
global Ollama hosts, secrets, or internal policy data unless ownership is
explicitly tenant-scoped. Shared global reference data must be read-only and
filtered to an approved partner-safe projection.

**Request path:** Resolve identity -> validate active membership -> compute
permissions -> bind tenant context -> execute scoped query/mutation -> emit
audit event. Any missing step fails closed. The data access layer must require
tenant context for partner-owned tables so a newly added endpoint cannot
accidentally issue an unscoped query.

## Data model additions

Use schema migrations before enabling new auth paths. Suggested logical tables
(names are illustrative):

| Entity | Important fields and constraints |
|---|---|
| `identities` | `id`, unique `(issuer, subject)`, status, display profile, created/last-auth timestamps. Do not use mutable email as the key. |
| `roles` / `permissions` / `role_permissions` | Stable role and permission identifiers; versioned, reviewed role-to-permission mapping. |
| `role_assignments` | identity, role, scope type/id, grantor, start/end, reason, approval reference; active assignments are revocable and auditable. |
| `organizations` | Internal organizational boundary and status; separate from external partner tenancy. |
| `tenants` | Partner tenant ID, status, onboarding metadata, approved configuration references. |
| `tenant_memberships` | tenant, identity, partner role, status, inviter, timestamps; unique active membership per identity/tenant/role as appropriate. |
| `sessions` / `revocations` | Session/token identifier hash, audience, expiry, revocation metadata; never store raw bearer tokens. |
| `access_approvals` | Requester, approver, permission/resource, reason, expiry, decision; requester cannot approve own request. |
| `audit_events` | Actor, action, resource, scope/tenant, outcome, timestamp, correlation ID, safe change summary; append-only with retention controls. |

Existing `users` remain the business subscription-assignment records during
the first migration. Link them to `identities` with a nullable stable identity
reference only after data reconciliation; do not silently interpret the
free-form `User.role` as a privileged RBAC grant.

## API and UI integration

- Replace direct `require_admin` checks incrementally with dependencies such as
  `require_permission("subscription.manage")`; keep policy definitions
  centralized and type-checked.
- Apply authorization to read endpoints as well as writes. In particular,
  `/api/users`, assignment listings, usage, and audit endpoints must filter
  by identity/scope instead of returning global collections to every
  authenticated user.
- Resolve resource ownership before returning `404`/`403` consistently to
  avoid cross-tenant existence leaks. Do not accept arbitrary role strings in
  `UserCreate` as grants.
- Add an internal Access Management view for identities, role/scope
  assignments, approvals, and audit history. Preserve the current Users page
  for subscription assignment workflows; role administration must be a
  separate, permission-gated capability.
- Build the Partner Console as a separate application shell with tenant
  switcher (only when membership allows), partner member management, tenant
  inventory/usage, and approved operational actions. It must not mount internal
  navigation or call internal endpoints.
- Return permission-aware capability summaries for UI rendering, but always
  repeat checks on the API. Display explicit authorization errors and audit
  sensitive denials.

## Implemented endpoints (RBAC v1)

| Endpoint | Guard | Purpose |
|---|---|---|
| `GET /api/access-control/me` | internal audience | Effective identity: subject, tier, permissions, scopes |
| `GET /api/access-control/catalog` | internal audience | Tier → permission catalog for UI rendering |
| `GET /api/access-control/role-assignments` | `identity.read` | List tier grants |
| `POST /api/access-control/role-assignments` | `access.grant` | Grant a tier (self-grant and ≥ own tier rejected), audited |
| `DELETE /api/access-control/role-assignments/{id}` | `access.revoke` | Revoke a grant, audited |
| `GET /api/access-control/audit` | `audit.read` | Append-only access audit trail |
| `GET/POST /api/access-control/tenants` | `tenant.manage` | Partner tenant lifecycle (internal onboarding) |
| `POST/PATCH/DELETE /api/access-control/tenants/{id}/members[/{mid}]` | `access.grant` / `access.revoke` | Internal member administration, audited |
| `GET /api/partner/me/tenants` | partner `tenant.read` | Caller's active tenant memberships |
| `GET /api/partner/tenants/{id}/summary` | partner `tenant.read` + membership | Tenant summary; 404 for non-members |
| `POST/DELETE /api/partner/tenants/{id}/members[/{mid}]` | partner `tenant.members.manage` + tenant role | Self-service member management within own tenant |

Representative write-route permission mapping (all 40 former `require_admin`
routes): inventory/Ollama CRUD → `inventory.manage`; VM create/power →
`infrastructure.operate`, VM host/VM CRUD → `infrastructure.manage`,
snapshots/backups → `backup.manage`, restore → `backup.restore`; platforms,
subscriptions, usage → `subscription.manage`; API-key metadata →
`api_key.metadata.manage`; users → `identity.manage`, seat assignments →
`assignment.manage`; policies → `governance.manage`; alert acknowledgement →
`incident.contain`.

### Deployment surfaces

| Surface | Entrypoint / build | Routes exposed |
|---|---|---|
| Combined (local default) | `app.main:app`, `frontend/Dockerfile` | everything (unchanged) |
| Internal-only | `APP_SURFACE=internal` | all internal routes; no `/api/partner/*` |
| Partner-only API | `app.partner_app:app` (`backend/Dockerfile.partner`) | `/api/partner/*` + `/api/health` |
| Partner-only UI | `frontend/Dockerfile.partner` (`VITE_SURFACE=partner`, `nginx.partner.conf`) | `/partner` only; proxies only `/api/partner/` |

Run the partner surface as its own service/origin with only partner-audience
credentials configured (`PARTNER_AUTH_TOKEN` and/or verified
`OIDC_PARTNER_AUDIENCE` tokens); do not configure internal tokens there.
With PostgreSQL (`--profile postgres`), start the backend once so
`create_all` creates tables, then apply `deploy/postgres/rls.sql`
(the `rls-init` compose service does this automatically and can be re-run).

## Safe rollout without disrupting current functionality

1. **Inventory and tests:** classify every existing route by action, data,
   scope, and current auth behavior. Preserve local/demo behavior and current
   API payloads unless a versioned contract change is necessary. ✅ Done for
   write and read routes.
2. **Additive schema:** create identity, role, assignment, approval, tenant,
   membership, and audit tables; leave existing users, subscriptions, and
   local database files untouched. ✅ Done (`partner_tenants`,
   `tenant_memberships`, `role_assignments`, `access_audit_events` via
   `create_all`); identity/approval tables still pending OIDC enrollment.
3. **Authorization service:** introduce permission dependencies and tests.
   Initially map legacy admin to existing write permissions and viewer to
   existing read permissions; retain the old token path only behind the
   compatibility adapter. ✅ Done and covered by `tests/test_rbac.py`.
4. **OIDC internal pilot:** enable the internal OIDC flow behind deployment
   configuration, migrate a small admin cohort, compare authorization
   decisions, and retain a tested rollback path. ✅ JWKS transport + claim
   mapping implemented and unit-tested with a locally generated RSA key/JWKS;
   live IdP pilot still pending.
5. **Complete route coverage:** replace broad checks and protect/filter all
   list, detail, and mutation routes. Add negative tests for role escalation,
   scope crossing, inactive users, and missing permission.    ✅ Done: write
   guards, read guards, identity scope filtering, and negative tests
   (28 backend tests, including local password login).
6. **Partner isolation pilot:** deploy the separate origin/API audience and
   tenant-aware storage; test cross-tenant reads, writes, IDs, exports,
   background jobs, caches, and object storage before onboarding a partner.
   ✅ Separate deployment implemented (partner app/frontend/compose profiles,
   route-pruning tested in a subprocess) and PostgreSQL RLS implemented and
   live-verified on PostgreSQL 16 in CI (RLS Verify workflow);
   ⏳ exports/jobs/cache checks still to verify before onboarding a partner.
7. **Local password login (interim before live IdP):** `POST /api/auth/login`
   verifies PBKDF2-hashed user passwords (`users.password_hash`, additive
   column) and issues HMAC-signed internal/partner tokens whose permissions
   are recomputed from the resolved tier/audience on every request. Tier
   resolution order: explicit `role_assignments` grant, then user profile role
   (partner-profile users can only enter the partner workspace, and only with
   an active tenant membership). Startup bootstrap/seed accounts are opt-in
   via `BOOTSTRAP_ADMIN_PASSWORD` / `SEED_DEMO_DATA` (see `.env.example`);
   passwords are never serialized. `/api/health` is a public liveness probe.
   ✅ Implemented and covered by `tests/test_login.py`; production should
   still prefer OIDC with a secret-managed `AUTH_TOKEN_SECRET`.
8. **Enforce and retire:** require OIDC for production, remove static tokens
   from exposed environments, and enable PostgreSQL row-level security when
   PostgreSQL is the active deployment database. RLS policies ✅ implemented
   (`deploy/postgres/rls.sql`) and live-verified on PostgreSQL 16 in CI.
   Keep `AUTH_ENABLED=false` only for explicit local development.

## Acceptance criteria

Status after RBAC v1 + OIDC/RLS/partner-deployment chunk: permission-per-route
(reads and writes) ✅, identity scope filtering ✅, OIDC JWKS verification ✅
(unit-tested, live IdP pilot pending), no self-escalation ✅, audience
separation both directions ✅, cross-tenant summary/membership denied without
existence leak ✅ (exports/jobs/caches still to verify), tenant context from
membership ✅, PostgreSQL RLS ✅ implemented and live-verified in CI on
PostgreSQL 16 (RLS Verify workflow), separate partner deployment ✅, audited grants ✅, local password login ✅ (28-test backend regression suite,
including `tests/test_login.py`), frontend (combined + partner-surface) builds ✅.

- Every protected endpoint has a named permission and scope rule; no API
  authorization depends only on frontend visibility.
- Internal users cannot grant themselves authority or exceed their
  organization/module scopes.
- Partner credentials are rejected by internal APIs and vice versa.
- Tenant A cannot read, update, delete, enumerate, export, or infer Tenant B's
  records through IDs, filters, background jobs, caches, or error messages.
- Tenant context is bound from verified membership and enforced by both
  application queries and the PostgreSQL isolation layer.
- High-impact changes and grants are attributable, append-only audited, and
  optionally approval-gated.
- Existing local workflows and demo behavior continue to pass regression
  tests throughout rollout.
