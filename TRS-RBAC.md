# Technical Specification: Administrative Hierarchy & Role-Based Access Control (RBAC)

**Document ID:** TRS-RBAC-2026-001  
**Version:** 1.0  
**Status:** Draft for Engineering Review  
**Applies To:** LLM Governance Console — Centralized Dashboard  
**Owner:** Product & Engineering — Identity & Access Management (IAM)

---

## 1. Document Overview

### 1.1 Purpose
This specification defines a hierarchical Role-Based Access Control (RBAC) system for the LLM Governance Console. The system enforces strict separation of duties, scope-limited grants (organization, module, resource), least privilege, and prevention of privilege escalation across all administrative tiers.

### 1.2 Scope

**In Scope:**
- Five-tier administrative hierarchy with tier-based capabilities
- Organization, module, and resource scoping for all grants
- Enforcement middleware/interceptors for every API request
- Constraint rules preventing self-escalation, cross-tenant leakage, and scope creep
- Lifecycle onboarding workflow (organization → users → resources)

**Out of Scope:**
- Authentication mechanisms (OIDC, SAML, passwords) — covered in separate specs
- Identity provider synchronization — covered in separate specs
- Billing/payment processing for subscriptions
- Mobile or desktop client applications

---

## 2. Organizational Hierarchy & Capabilities

### 2.1 Tier Definitions

| Tier | Role Name | Scope | Primary Capabilities |
|------|-----------|-------|---------------------|
| Tier 1 | Global Admin | Global (all organizations) | Root configuration, organization lifecycle, emergency recovery |
| Tier 2 | Super Admin | Assigned Organizations | Organizational governance, policy management, user administration, financial oversight |
| Tier 3 | System Admin | Assigned Environments | Infrastructure management, service health monitoring, backups, technical operations |
| Delegated | Standard Admin | Specific Modules / Resources | Operational management for explicitly assigned modules or resources |
| Base | Standard User | Own Records | Routine access to approved inventory, reports, personal assignments |

### 2.2 Tier Rank Ordering

| Rank | Tier | Can Grant To | Cannot Grant To |
|------|------|-------------|-----------------|
| 5 | Global Admin | All tiers (including self, restricted) | — |
| 4 | Super Admin | System Admin, Standard Admin, Standard User | Global Admin, Super Admin |
| 3 | System Admin | Standard Admin, Standard User | Global Admin, Super Admin, System Admin |
| 2 | Standard Admin | Standard User | Global Admin, Super Admin, System Admin, Standard Admin |
| 1 | Standard User | None | All |

**Rule:** No tier may grant itself or another user a role at or above its own rank. This is the core anti-escalation constraint.

---

## 3. Permission Matrix

### 3.1 System Action Access Levels

| System Action | Global Admin | Super Admin | System Admin | Std Admin | Std User |
|---------------|-------------|-------------|--------------|-----------|----------|
| **Global Security & Identity Provider** | Full Access | No Access | Status Only | No Access | No Access |
| **Identity & Role Administration** | All | Org-scoped | No Access | Delegated | No Access |
| **Infrastructure & VM Operations** | All | Read Only | Environment-scoped | Resource-scoped | Read Only |
| **Governance Policies** | All | Org-scoped | Read Only | Scoped | Effective Only |
| **Subscriptions & Assignments** | All | Org-scoped | No Access | Scoped | Own Only |

### 3.2 Access Level Semantics

| Access Level | Meaning |
|-------------|---------|
| **Full Access** | Create, read, update, delete across all organizations/resources |
| **All** | Full CRUD within the tier's assigned scope |
| **Org-scoped** | Read/write limited to organizations assigned to the admin |
| **Environment-scoped** | Read/write limited to environments assigned to the admin |
| **Resource-scoped** | Read/write limited to specific resources/modules explicitly assigned |
| **Read Only** | Read access within scope; no write/delete |
| **Status Only** | Read-only health/status information; no configuration changes |
| **Delegated** | Manage only assignments explicitly delegated by a higher tier |
| **Scoped** | Read/write limited to the assigned module/resource boundary |
| **Effective Only** | Read access to policies that apply to the user's scope |
| **Own Only** | Access limited to records owned by the user |
| **No Access** | All requests denied |

---

## 4. Data Model Design

### 4.1 Entity Relationship Diagram (Textual)

```
ORGANIZATION (1) ──────< (N) USER
     │                      │
     │                      │ (0..N)
     │                      ▼
     │              USER_ROLE_ASSIGNMENT
     │                      │
     │                      │ (N..1)
     │                      ▼
     │              ROLE (tier definition)
     │
     │ (1..N)
     ▼
ENVIRONMENT ───────────────< USER_ENVIRONMENT_ASSIGNMENT
     │
     │ (1..N)
     ▼
MODULE ───────────────────< USER_MODULE_ASSIGNMENT
     │
     │ (1..N)
     ▼
RESOURCE ─────────────────< USER_RESOURCE_ASSIGNMENT
```

### 4.2 Table Schemas

#### 4.2.1 `organizations`

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | UUID | PK | Organization identifier |
| `name` | VARCHAR(255) | NOT NULL | Organization display name |
| `slug` | VARCHAR(100) | NOT NULL, UNIQUE | URL-safe identifier |
| `status` | VARCHAR(20) | NOT NULL, default `active` | `active`, `suspended`, `deleted` |
| `created_at` | TIMESTAMP | NOT NULL, default now() | Creation timestamp |
| `created_by` | VARCHAR(255) | NOT NULL | Email of the Global Admin who created it |
| `deleted_at` | TIMESTAMP | NULL | Soft-delete timestamp |

#### 4.2.2 `environments`

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | UUID | PK | Environment identifier |
| `organization_id` | UUID | FK → organizations.id, NOT NULL | Parent organization |
| `name` | VARCHAR(255) | NOT NULL | Environment name (e.g., "production", "staging") |
| `slug` | VARCHAR(100) | NOT NULL | URL-safe identifier within organization |
| `status` | VARCHAR(20) | NOT NULL, default `active` | `active`, `maintenance`, `deleted` |
| `created_at` | TIMESTAMP | NOT NULL, default now() | Creation timestamp |

#### 4.2.3 `modules`

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | UUID | PK | Module identifier |
| `name` | VARCHAR(255) | NOT NULL | Module name (e.g., "billing", "inventory", "governance") |
| `slug` | VARCHAR(100) | NOT NULL | URL-safe identifier |
| `description` | TEXT | NULL | Module description |
| `created_at` | TIMESTAMP | NOT NULL, default now() | Creation timestamp |

#### 4.2.4 `resources`

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | UUID | PK | Resource identifier |
| `module_id` | UUID | FK → modules.id, NOT NULL | Parent module |
| `organization_id` | UUID | FK → organizations.id, NOT NULL | Owning organization |
| `name` | VARCHAR(255) | NOT NULL | Resource name |
| `type` | VARCHAR(50) | NOT NULL | Resource type (e.g., "server", "database", "subscription") |
| `created_at` | TIMESTAMP | NOT NULL, default now() | Creation timestamp |

#### 4.2.5 `users`

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | UUID | PK | User identifier |
| `email` | VARCHAR(255) | NOT NULL, UNIQUE | User email address |
| `name` | VARCHAR(255) | NOT NULL | User display name |
| `organization_id` | UUID | FK → organizations.id, NULL | Primary organization (for Super Admin scoping) |
| `is_active` | BOOLEAN | NOT NULL, default true | Account active state |
| `created_at` | TIMESTAMP | NOT NULL, default now() | Creation timestamp |
| `deleted_at` | TIMESTAMP | NULL | Soft-delete timestamp |

#### 4.2.6 `roles`

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | UUID | PK | Role identifier |
| `name` | VARCHAR(50) | NOT NULL, UNIQUE | `global_admin`, `super_admin`, `system_admin`, `standard_admin`, `standard_user` |
| `tier_rank` | INTEGER | NOT NULL | Numeric rank (5, 4, 3, 2, 1) |
| `scope_type` | VARCHAR(20) | NOT NULL | `global`, `organization`, `environment`, `module`, `resource`, `own` |
| `description` | TEXT | NULL | Human-readable description |
| `created_at` | TIMESTAMP | NOT NULL, default now() | Creation timestamp |

#### 4.2.7 `user_role_assignments` (The Grant Table)

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | UUID | PK | Assignment identifier |
| `user_id` | UUID | FK → users.id, NOT NULL | Grantee user |
| `role_id` | UUID | FK → roles.id, NOT NULL | Role being granted |
| `granted_by` | UUID | FK → users.id, NOT NULL | Granting admin |
| `organization_id` | UUID | FK → organizations.id, NULL | Scope: organization (Super Admin) |
| `environment_id` | UUID | FK → environments.id, NULL | Scope: environment (System Admin) |
| `module_id` | UUID | FK → modules.id, NULL | Scope: module (Standard Admin) |
| `resource_id` | UUID | FK → resources.id, NULL | Scope: specific resource (Standard Admin) |
| `is_active` | BOOLEAN | NOT NULL, default true | Assignment active state |
| `expires_at` | TIMESTAMP | NULL | Optional time-bound grant expiration |
| `created_at` | TIMESTAMP | NOT NULL, default now() | Grant timestamp |
| `revoked_at` | TIMESTAMP | NULL | Revocation timestamp |
| `revoked_by` | UUID | FK → users.id, NULL | Revoking admin |

**Constraint:** Exactly one of `organization_id`, `environment_id`, `module_id`, `resource_id` may be non-null based on the role's `scope_type`. Global Admin has all null (global scope).

#### 4.2.8 `role_grant_audit` (Immutable Audit Trail)

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | UUID | PK | Audit record identifier |
| `assignment_id` | UUID | FK → user_role_assignments.id | Reference to grant |
| `action` | VARCHAR(20) | NOT NULL | `grant`, `revoke`, `escalation_attempt`, `expire` |
| `actor_id` | UUID | FK → users.id, NOT NULL | Who performed the action |
| `target_user_id` | UUID | FK → users.id, NOT NULL | Who was affected |
| `previous_role_id` | UUID | FK → roles.id, NULL | Role before action |
| `new_role_id` | UUID | FK → roles.id, NULL | Role after action |
| `scope_type` | VARCHAR(20) | NULL | Scope at time of action |
| `scope_id` | UUID | NULL | Scope identifier at time of action |
| `timestamp` | TIMESTAMP | NOT NULL, default now() | Action timestamp |
| `reason` | TEXT | NULL | Justification provided by actor |
| `ip_address` | VARCHAR(45) | NULL | Source IP address |

#### 4.2.9 `permission_catalog` (Reference Data)

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | UUID | PK | Permission identifier |
| `action` | VARCHAR(100) | NOT NULL | e.g., `identity.create`, `infrastructure.delete` |
| `category` | VARCHAR(50) | NOT NULL | `security`, `identity`, `infrastructure`, `governance`, `subscription` |
| `description` | TEXT | NULL | Human-readable description |
| `min_tier_rank` | INTEGER | NOT NULL | Minimum tier rank required to hold this permission |

#### 4.2.10 `role_permissions` (Role → Permission Mapping)

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `role_id` | UUID | FK → roles.id, NOT NULL | Role |
| `permission_id` | UUID | FK → permission_catalog.id, NOT NULL | Permission |
| `created_at` | TIMESTAMP | NOT NULL, default now() | Assignment timestamp |

**PK:** `(role_id, permission_id)`

---

## 5. Authorization Logic & Enforcement

### 5.1 Enforcement Points

Every API request passes through the following enforcement chain:

```
┌─────────────────────────────────────────────────────────────────┐
│  API Gateway / Route Handler                                    │
│  └─▶ 1. Authentication (verify JWT / session)                   │
│  └─▶ 2. Principal Resolution (load user + active role grants)   │
│  └─▶ 3. Scope Resolution (determine org/env/module/resource)    │
│  └─▶ 4. Permission Check (role_permissions + scope match)       │
│  └─▶ 5. Constraint Validation (anti-escalation, anti-creep)     │
│  └─▶ 6. Auditing (log grant/access/deny)                        │
│  └─▶ 7. Route Execution                                         │
└─────────────────────────────────────────────────────────────────┘
```

### 5.2 Principal Resolution

For each authenticated request, the system resolves:

1. **User record** from the JWT subject (email/UUID)
2. **Active role assignments** where `is_active = true` and (`expires_at` is null or `expires_at` > now)
3. **Effective tier** = highest `tier_rank` among active assignments
4. **Effective scope** = the scope (org/env/module/resource) associated with the highest-ranked assignment

### 5.3 Scope Matching Algorithm

```
FUNCTION authorize(request, principal):
    # 1. Determine the target resource's scope
    target_org = extract_organization(request)
    target_env = extract_environment(request)
    target_module = extract_module(request)
    target_resource = extract_resource(request)

    # 2. Find principal's active assignments
    assignments = get_active_role_assignments(principal.user_id)

    # 3. Check each assignment for scope coverage
    FOR assignment IN assignments:
        IF assignment.role.tier_rank < required_min_rank(request.action):
            CONTINUE  # Insufficient tier rank

        IF assignment.role.scope_type == "global":
            RETURN ALLOW  # Global Admin covers everything

        IF assignment.role.scope_type == "organization":
            IF assignment.organization_id == target_org:
                RETURN ALLOW

        IF assignment.role.scope_type == "environment":
            IF assignment.environment_id == target_env:
                RETURN ALLOW

        IF assignment.role.scope_type == "module":
            IF assignment.module_id == target_module:
                RETURN ALLOW

        IF assignment.role.scope_type == "resource":
            IF assignment.resource_id == target_resource:
                RETURN ALLOW

        IF assignment.role.scope_type == "own":
            IF target_resource.owner_id == principal.user_id:
                RETURN ALLOW

    RETURN DENY
```

### 5.4 Middleware/Interceptor Implementation

**Middleware Responsibilities:**
- Extract tenant/organization context from request headers or JWT claims
- Load principal's active role assignments (cached per request)
- Resolve target resource scope from route parameters or request body
- Execute scope matching algorithm
- Log allow/deny decisions to `role_grant_audit`
- Return `403 Forbidden` with structured error on denial

**Example (pseudo-code):**
```python
@rbac_enforce(action="identity.create", category="identity")
async def create_user(request, current_user):
    # current_user is already resolved with active assignments
    # target_org extracted from request body or URL
    pass
```

---

## 6. Constraint & Security Rules

### 6.1 Anti-Privilege Escalation Rules

**Rule R1 — No Self-Grant at Same or Higher Rank:**
A user with tier rank `N` cannot create a `user_role_assignment` for themselves (or anyone) where the target role's `tier_rank >= N`.

```
IF grant.actor.tier_rank <= grant.target_role.tier_rank:
    DENY with "Privilege escalation not permitted"
    AUDIT action="escalation_attempt"
```

**Rule R2 — No Cross-Tier Grant Above Grantor:**
A Global Admin (rank 5) is the only role that can grant Global Admin. Super Admin (rank 4) cannot grant Super Admin or Global Admin.

```
IF grant.target_role.tier_rank >= grant.actor.tier_rank:
    DENY
```

**Rule R3 — Scope Cannot Exceed Grantor's Scope:**
An admin cannot grant a role with a scope wider than their own. A Super Admin scoped to Org A cannot grant a Standard Admin scoped to Org B.

```
IF grant.scope_organization NOT IN actor.assigned_organizations:
    DENY with "Cross-organization grant not permitted"
```

**Rule R4 — No Self-Escalation via Role Assignment:**
A user cannot modify their own `user_role_assignments` to elevate their tier. All self-modifications are limited to `standard_user` scope or below.

```
IF grant.target_user_id == grant.actor_id:
    IF grant.target_role.tier_rank > 1:  # standard_user rank
        DENY with "Self-escalation not permitted"
```

### 6.2 Anti-Cross-Tenant Rules

**Rule R5 — Organization Isolation:**
All queries and mutations must be filtered by the principal's assigned organization(s). A Super Admin assigned to Org A cannot see or modify users/resources in Org B.

```
WHERE organization_id IN (SELECT organization_id FROM user_role_assignments WHERE user_id = ? AND is_active = true)
```

**Rule R6 — Resource Ownership Boundary:**
Standard Users can only access resources where `owner_id == user_id` or where they have an explicit `user_resource_assignment`.

### 6.3 Anti-Scope Creep Rules

**Rule R7 — Module Boundary Enforcement:**
A Standard Admin scoped to Module X cannot perform actions on resources belonging to Module Y, even if they share the same organization.

```
IF assignment.module_id IS NOT NULL:
    IF target_module_id != assignment.module_id:
        DENY
```

**Rule R8 — Time-Bound Grants:**
All non-global grants must have an optional `expires_at`. Expired grants are automatically inactive and excluded from authorization checks.

```
IF assignment.expires_at IS NOT NULL AND assignment.expires_at < now:
    TREAT AS INACTIVE
```

---

## 7. Lifecycle Workflow

### 7.1 Initial Onboarding Flow

```
Phase 1: Organization Creation
    └─▶ Global Admin creates Organization record
    └─▶ Organization status = active
    └─▶ Audit log: organization.create, actor=Global Admin

Phase 2: First Super Admin Assignment
    └─▶ Global Admin assigns Super Admin role to a user
    └─▶ Scope: organization_id = newly created Org
    └─▶ Audit log: role.grant, actor=Global Admin, target=Super Admin user

Phase 3: Environment Provisioning
    └─▶ Super Admin creates Environment records within the Org
    └─▶ Super Admin assigns System Admin to Environments
    └─▶ Audit log: environment.create, role.grant

Phase 4: Module & Resource Provisioning
    └─▶ System Admin creates Modules within Environments
    └─▶ System Admin creates Resources within Modules
    └─▶ System Admin assigns Standard Admin to specific Modules/Resources
    └─▶ Audit log: module.create, resource.create, role.grant

Phase 5: Standard User Onboarding
    └─▶ Standard Admin creates Standard User accounts
    └─▶ Standard Admin assigns subscriptions/assignments to users
    └─▶ User logs in, accesses own records only
    └─▶ Audit log: user.create, subscription.assign
```

### 7.2 Onboarding State Machine

```
ORGANIZATION: created → active → suspended → deleted
USER:         invited → active → locked → deactivated
ASSIGNMENT:   pending → active → expired → revoked
```

### 7.3 First-User Bootstrap

The very first user in the system must be created by a Global Admin via a secure out-of-band process (e.g., CLI bootstrap, seed script, or emergency recovery token). No self-registration is permitted for the first Global Admin.

---

## 8. API Enforcement Examples

### 8.1 Identity & Role Administration

| Request | Principal | Target | Decision | Reason |
|---------|-----------|--------|----------|--------|
| `POST /api/users` | Global Admin | Any org | ALLOW | Tier rank 5, global scope |
| `POST /api/users` | Super Admin | Org A (assigned) | ALLOW | Tier rank 4, org-scoped |
| `POST /api/users` | Super Admin | Org B (not assigned) | DENY | Cross-organization (Rule R5) |
| `POST /api/users` | System Admin | Any | DENY | No Access (matrix) |
| `POST /api/users` | Standard Admin | Delegated module | ALLOW | Delegated scope (Rule R7) |
| `PATCH /api/users/{id}/role` | Standard Admin | Self, higher tier | DENY | Self-escalation (Rule R4) |
| `PATCH /api/users/{id}/role` | Standard Admin | Self, standard_user | ALLOW | Self-management at own tier |

### 8.2 Infrastructure & VM Operations

| Request | Principal | Target | Decision | Reason |
|---------|-----------|--------|----------|--------|
| `DELETE /api/vm/{id}` | System Admin | Env A (assigned) | ALLOW | Environment-scoped |
| `DELETE /api/vm/{id}` | System Admin | Env B (not assigned) | DENY | Cross-environment (Rule R5) |
| `DELETE /api/vm/{id}` | Super Admin | Any VM | DENY | Read Only (matrix) |
| `DELETE /api/vm/{id}` | Std Admin | Resource X (assigned) | ALLOW | Resource-scoped |
| `DELETE /api/vm/{id}` | Std Admin | Resource Y (not assigned) | DENY | Scope creep (Rule R7) |

### 8.3 Governance Policies

| Request | Principal | Target | Decision | Reason |
|---------|-----------|--------|----------|--------|
| `PUT /api/policies/{id}` | Global Admin | Any | ALLOW | Full Access |
| `PUT /api/policies/{id}` | Super Admin | Org A (assigned) | ALLOW | Org-scoped |
| `PUT /api/policies/{id}` | System Admin | Any | DENY | Read Only |
| `PUT /api/policies/{id}` | Std Admin | Module X (assigned) | ALLOW | Scoped |
| `GET /api/policies/effective` | Std User | Own scope | ALLOW | Effective Only |

---

## 9. Configuration Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `RBAC_ENFORCEMENT_MODE` | `strict` | `strict` | `audit_only` (log but don't deny) |
| `RBAC_CACHE_TTL_SECONDS` | `300` | Role assignment cache TTL |
| `RBAC_AUDIT_ALL_REQUESTS` | `true` | Log all authorization decisions |
| `RBAC_MAX_GRANT_DEPTH` | `1` | Maximum chain of grant delegation |

---

## 10. Revision History

| Version | Date | Author | Changes |
|---------|------|--------|---------|
| 1.0 | 2026-12-13 | Kilo | Initial RBAC specification: tier hierarchy, permission matrix, data model, enforcement logic, constraint rules, lifecycle workflow |

---

**End of Document.** This specification is the authoritative reference for implementing the Administrative Hierarchy and RBAC system. All implementation must conform to the constraint rules in Section 6, particularly R1–R8.