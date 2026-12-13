# Technical Architecture & Data Model Specification
## Dual-Entity System: Company Enrollment Dashboard & Billing & Registration Management Portal

**Document ID:** TRS-DUAL-ENTITY-2026-001  
**Version:** 1.0  
**Status:** Draft for Engineering Review  
**Applies To:** LLM Governance Console — Enterprise Governance & Billing Management  
**Owner:** Product & Engineering — Identity & Access Management (IAM)

---

## 1. Document Overview

### 1.1 Purpose
This specification defines the technical architecture and data model for a dual-entity enterprise system comprising:

1. **Company Enrollment Dashboard** — High-level platform for organizational onboarding, governance, and lifecycle management.
2. **Billing & Registration Management Portal** — Specialized module for reviewing and approving registered company billing profiles, with strict Read-Only access controls for standard users to ensure audit integrity.

### 1.2 Scope

**In Scope:**
- Five-tier administrative hierarchy (Global Admin, Super Admin, System Admin, Std Admin, Std User)
- Organization, module, and resource-level scoping for all permission grants
- Enforcement middleware/interceptors for every API request
- Security constraints: no self-escalation, no cross-tenant leakage, no scope creep
- Lifecycle onboarding workflow (Organization → Users → Resources)
- Integration hooks for OIDC/SAML authentication and IdP synchronization
- Billing & payment processing subsystem
- Mobile and desktop client application support
- Permission matrix and access level semantics

**Out of Scope:**
- Detailed OIDC/SAML implementation (separate specification)
- Detailed IdP synchronization logic (separate specification)
- Mobile/desktop client UI implementation details

---

## 2. System Architecture

### 2.1 High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────────────────────────┐
│                              CLIENT LAYER                                           │
├─────────────────────┬───────────────────────────────────────────────────────────────┤
│  Desktop Client     │  Mobile Client (iOS / Android)                                │
│  (Web / Electron)   │  (React Native / Flutter)                                     │
│  ┌───────────────┐  │  ┌───────────────────────────────────────────────────────┐   │
│  │ Enrollment    │  │  │  Billing Portal (Read-Only for Std Users)           │   │
│  │ Dashboard     │  │  │  - View billing profiles                             │   │
│  │               │  │  │  - View invoices & payments                          │   │
│  └───────────────┘  │  └───────────────────────────────────────────────────────┘   │
└─────────────────────┴───────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────────────────┐
│                              API GATEWAY LAYER                                      │
│  ┌───────────────────────────────────────────────────────────────────────────────┐  │
│  │  Authentication (OIDC/SAML/Password)                                        │  │
│  │  Rate Limiting                                                              │  │
│  │  Request Routing                                                            │  │
│  └───────────────────────────────────────────────────────────────────────────────┘  │
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────────────────┐
│                              ENFORCEMENT LAYER                                      │
│  ┌───────────────────────────────────────────────────────────────────────────────┐  │
│  │  RBAC Middleware / Interceptor                                              │  │
│  │  - Tier validation                                                          │  │
│  │  - Scope matching (org / module / resource)                                 │  │
│  │  - Anti-escalation checks                                                   │  │
│  │  - Anti-cross-tenant checks                                                 │  │
│  │  - Anti-scope-creep checks                                                  │  │
│  └───────────────────────────────────────────────────────────────────────────────┘  │
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────────────────┐
│                              SERVICE LAYER                                          │
│  ┌──────────────────┐  ┌──────────────────┐  ┌──────────────────┐  ┌────────────┐ │
│  │  Enrollment      │  │  Billing &       │  │  Identity &      │  │  Audit     │ │
│  │  Service         │  │  Registration    │  │  Access Service  │  │  Service   │ │
│  │  - Org mgmt      │  │  - Billing mgmt  │  │  - User mgmt     │  │  - Events  │ │
│  │  - User mgmt     │  │  - Invoice mgmt  │  │  - Role grants   │  │  - Trail   │ │
│  │  - Resource mgmt │  │  - Payment mgmt  │  │  - Permission    │  │            │ │
│  └──────────────────┘  └──────────────────┘  └──────────────────┘  └────────────┘ │
└─────────────────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────────────────┐
│                              DATA LAYER                                             │
│  ┌───────────────────────────────────────────────────────────────────────────────┐  │
│  │  PostgreSQL (Production) / SQLite (Dev)                                     │  │
│  │  - Row-Level Security (RLS) policies                                          │  │
│  │  - Encrypted at rest                                                        │  │
│  └───────────────────────────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────────────────────────┘
```

### 2.2 Dual-Entity Boundaries

| Entity | Primary Responsibility | Key Subsystems |
|--------|----------------------|----------------|
| **Company Enrollment Dashboard** | Organizational onboarding, governance, lifecycle management | Org management, user provisioning, resource assignment, governance policies |
| **Billing & Registration Management Portal** | Billing profile review, approval, payment tracking | Billing management, invoice management, payment processing, audit trail |

---

## 3. Permission & Access Control Specification

### 3.1 Five-Tier Administrative Hierarchy

| Tier | Role Name | Scope | Primary Capabilities |
|------|-----------|-------|---------------------|
| Tier 1 | Global Admin | Global (all organizations) | Root configuration, organization lifecycle, emergency recovery |
| Tier 2 | Super Admin | Assigned Organizations | Organizational governance, policy management, user administration, financial oversight |
| Tier 3 | System Admin | Assigned Environments | Infrastructure management, service health monitoring, backups, technical operations |
| Delegated | Standard Admin | Specific Modules / Resources | Operational management for explicitly assigned modules or resources |
| Base | Standard User | Own Records | Routine access to approved inventory, reports, personal assignments |

### 3.2 Tier Rank Ordering

| Rank | Tier | Can Grant To | Cannot Grant To |
|------|------|-------------|-----------------|
| 5 | Global Admin | All tiers | — |
| 4 | Super Admin | System Admin, Standard Admin, Standard User | Global Admin, Super Admin |
| 3 | System Admin | Standard Admin, Standard User | Global Admin, Super Admin, System Admin |
| 2 | Standard Admin | Standard User | Global Admin, Super Admin, System Admin, Standard Admin |
| 1 | Standard User | None | All |

**Anti-Escalation Rule:** No tier may grant itself or another user a role at or above its own rank.

### 3.3 Permission Matrix

| System Action | Global Admin | Super Admin | System Admin | Std Admin | Std User |
|---------------|-------------|-------------|--------------|-----------|----------|
| **Global Security & Identity Provider** | Full Access | No Access | Status Only | No Access | No Access |
| **Identity & Role Administration** | All | Org-scoped | No Access | Delegated | No Access |
| **Infrastructure & VM Operations** | All | Read Only | Environment-scoped | Resource-scoped | Read Only |
| **Governance Policies** | All | Org-scoped | Read Only | Scoped | Effective Only |
| **Subscriptions & Assignments** | All | Org-scoped | No Access | Scoped | Own Only |
| **Billing Profile Management** | All | Org-scoped | Read Only | Scoped | **Read-Only (audit)** |
| **Payment Processing** | All | Org-scoped | No Access | Scoped | No Access |

### 3.4 Access Level Semantics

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

**Critical Billing Constraint:** Standard Users have **Read-Only** access to billing profiles in the Billing & Registration Management Portal. They cannot create, update, delete, or approve billing profiles. This ensures audit integrity.

---

## 4. Data Model Design

### 4.1 Entity Relationship Overview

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
     │
     │ (1..N)
     ▼
BILLING_PROFILE ───────────< BILLING_APPROVAL
     │
     │ (1..N)
     ▼
INVOICE ───────────────────< PAYMENT
```

### 4.2 Core Tables

#### 4.2.1 `organizations`

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | UUID | PK | Organization identifier |
| `name` | VARCHAR(255) | NOT NULL | Organization display name |
| `slug` | VARCHAR(100) | NOT NULL, UNIQUE | URL-safe identifier |
| `status` | VARCHAR(20) | NOT NULL, default `active` | `active`, `suspended`, `deleted` |
| `billing_contact_email` | VARCHAR(255) | NULL | Billing contact email |
| `billing_address` | JSONB | NULL | Billing address details |
| `tax_id` | VARCHAR(100) | NULL | Tax identification number |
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
| `is_billing_module` | BOOLEAN | NOT NULL, default false | Flag if module is the billing module |
| `created_at` | TIMESTAMP | NOT NULL, default now() | Creation timestamp |

#### 4.2.4 `resources`

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | UUID | PK | Resource identifier |
| `module_id` | UUID | FK → modules.id, NOT NULL | Parent module |
| `organization_id` | UUID | FK → organizations.id, NOT NULL | Owning organization |
| `name` | VARCHAR(255) | NOT NULL | Resource name |
| `type` | VARCHAR(50) | NOT NULL | Resource type (e.g., "server", "database", "subscription", "billing_profile") |
| `created_at` | TIMESTAMP | NOT NULL, default now() | Creation timestamp |

#### 4.2.5 `users`

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | UUID | PK | User identifier |
| `email` | VARCHAR(255) | NOT NULL, UNIQUE | User email address |
| `name` | VARCHAR(255) | NOT NULL | User display name |
| `organization_id` | UUID | FK → organizations.id, NULL | Primary organization |
| `is_active` | BOOLEAN | NOT NULL, default true | Account active state |
| `is_first_login` | BOOLEAN | NOT NULL, default true | First-time login flag |
| `email_verified` | BOOLEAN | NOT NULL, default false | Email ownership verified |
| `must_change_password` | BOOLEAN | NOT NULL, default true | Force password reset |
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
| `organization_id` | UUID | FK → organizations.id, NULL | Scope: organization |
| `environment_id` | UUID | FK → environments.id, NULL | Scope: environment |
| `module_id` | UUID | FK → modules.id, NULL | Scope: module |
| `resource_id` | UUID | FK → resources.id, NULL | Scope: specific resource |
| `is_active` | BOOLEAN | NOT NULL, default true | Assignment active state |
| `expires_at` | TIMESTAMP | NULL | Optional time-bound grant expiration |
| `created_at` | TIMESTAMP | NOT NULL, default now() | Grant timestamp |
| `revoked_at` | TIMESTAMP | NULL | Revocation timestamp |
| `revoked_by` | UUID | FK → users.id, NULL | Revoking admin |

**Scope Constraint:** Exactly one scope column may be non-null based on the role's `scope_type`. Global Admin has all null (global scope).

#### 4.2.8 `role_permissions` (Role → Permission Mapping)

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `role_id` | UUID | FK → roles.id, NOT NULL | Role |
| `permission_id` | UUID | FK → permission_catalog.id, NOT NULL | Permission |
| `created_at` | TIMESTAMP | NOT NULL, default now() | Assignment timestamp |

**PK:** `(role_id, permission_id)`

#### 4.2.9 `permission_catalog`

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | UUID | PK | Permission identifier |
| `action` | VARCHAR(100) | NOT NULL | e.g., `billing.create`, `billing.read`, `billing.approve` |
| `category` | VARCHAR(50) | NOT NULL | `security`, `identity`, `infrastructure`, `governance`, `subscription`, `billing` |
| `description` | TEXT | NULL | Human-readable description |
| `min_tier_rank` | INTEGER | NOT NULL | Minimum tier rank required |
| `created_at` | TIMESTAMP | NOT NULL, default now() | Creation timestamp |

---

## 5. Billing & Registration Management Data Model

### 5.1 `billing_profiles`

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | UUID | PK | Billing profile identifier |
| `organization_id` | UUID | FK → organizations.id, NOT NULL | Owning organization |
| `company_name` | VARCHAR(255) | NOT NULL | Registered company name |
| `registration_number` | VARCHAR(100) | NOT NULL | Company registration number |
| `billing_email` | VARCHAR(255) | NOT NULL | Billing contact email |
| `billing_address` | JSONB | NOT NULL | Billing address |
| `payment_method_type` | VARCHAR(50) | NOT NULL | `credit_card`, `bank_transfer`, `invoice` |
| `payment_method_details` | JSONB | NULL | Encrypted payment method details |
| `status` | VARCHAR(30) | NOT NULL, default `pending` | `pending`, `approved`, `rejected`, `suspended` |
| `approved_by` | UUID | FK → users.id, NULL | Admin who approved |
| `approved_at` | TIMESTAMP | NULL | Approval timestamp |
| `rejection_reason` | TEXT | NULL | Reason for rejection |
| `created_at` | TIMESTAMP | NOT NULL, default now() | Creation timestamp |
| `updated_at` | TIMESTAMP | NOT NULL, default now() | Last update timestamp |

**Audit Integrity Rule:** Standard Users can only READ billing profiles. They cannot modify `status`, `approved_by`, or any billing fields.

### 5.2 `billing_approvals`

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | UUID | PK | Approval record identifier |
| `billing_profile_id` | UUID | FK → billing_profiles.id, NOT NULL | Billing profile |
| `approver_id` | UUID | FK → users.id, NOT NULL | Approving admin |
| `decision` | VARCHAR(20) | NOT NULL | `approved`, `rejected` |
| `reason` | TEXT | NULL | Approval/rejection reason |
| `created_at` | TIMESTAMP | NOT NULL, default now() | Approval timestamp |

### 5.3 `invoices`

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | UUID | PK | Invoice identifier |
| `billing_profile_id` | UUID | FK → billing_profiles.id, NOT NULL | Associated billing profile |
| `invoice_number` | VARCHAR(100) | NOT NULL, UNIQUE | Invoice number |
| `amount` | DECIMAL(15, 2) | NOT NULL | Invoice amount |
| `currency` | VARCHAR(3) | NOT NULL, default `USD` | Currency code |
| `status` | VARCHAR(30) | NOT NULL, default `pending` | `pending`, `paid`, `overdue`, `cancelled` |
| `due_date` | DATE | NOT NULL | Payment due date |
| `paid_at` | TIMESTAMP | NULL | Payment timestamp |
| `created_at` | TIMESTAMP | NOT NULL, default now() | Creation timestamp |

### 5.4 `payments`

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | UUID | PK | Payment identifier |
| `invoice_id` | UUID | FK → invoices.id, NOT NULL | Associated invoice |
| `amount` | DECIMAL(15, 2) | NOT NULL | Payment amount |
| `payment_method` | VARCHAR(50) | NOT NULL | Payment method used |
| `transaction_id` | VARCHAR(255) | NOT NULL | External transaction ID |
| `status` | VARCHAR(30) | NOT NULL, default `pending` | `pending`, `completed`, `failed`, `refunded` |
| `processed_at` | TIMESTAMP | NULL | Processing timestamp |
| `created_at` | TIMESTAMP | NOT NULL, default now() | Creation timestamp |

---

## 6. Row-Level Security (RLS) Policies

### 6.1 Policy Framework

All data access is mediated through PostgreSQL Row-Level Security. The application sets session-level variables before each query:

```sql
-- Set context at request start
SET app.user_id = :user_id;
SET app.organization_id = :org_id;
SET app.tier_rank = :tier_rank;
SET app.bypass_rls = :bypass_rls;  -- Global Admin only
```

### 6.2 Table-Level RLS Policies

| Table | Policy | Condition |
|-------|--------|-----------|
| `organizations` | org_isolation | `org.bypass_rls = 'on'` OR `id = app.organization_id` OR `id IN (SELECT organization_id FROM user_role_assignments WHERE user_id = app.user_id AND is_active = true)` |
| `users` | user_org_isolation | `org.bypass_rls = 'on'` OR `organization_id = app.organization_id` OR `id = app.user_id` |
| `billing_profiles` | billing_read_only_std_user | `org.bypass_rls = 'on'` OR `tier_rank >= 4` OR (`tier_rank <= 3` AND `organization_id = app.organization_id`) |
| `billing_profiles` | billing_write_restricted | `org.bypass_rls = 'on'` OR (`tier_rank >= 4` AND `organization_id = app.organization_id`) |
| `environments` | env_isolation | `org.bypass_rls = 'on'` OR `organization_id IN (assigned_orgs)` OR `id IN (SELECT environment_id FROM user_environment_assignments WHERE user_id = app.user_id AND is_active = true)` |
| `modules` | module_isolation | `org.bypass_rls = 'on'` OR `organization_id IN (assigned_orgs)` |
| `resources` | resource_isolation | `org.bypass_rls = 'on'` OR `organization_id IN (assigned_orgs)` OR `id IN (SELECT resource_id FROM user_resource_assignments WHERE user_id = app.user_id AND is_active = true)` |

### 6.3 Billing Read-Only Enforcement for Standard Users

```sql
-- Standard Users (tier_rank = 1) can only SELECT billing_profiles
CREATE POLICY billing_std_user_read_only ON billing_profiles
    FOR SELECT
    TO app_user
    USING (
        app.tier_rank = 1
        AND organization_id = app.organization_id
    );

-- Standard Users cannot INSERT/UPDATE/DELETE billing_profiles
CREATE POLICY billing_std_user_no_write ON billing_profiles
    FOR INSERT, UPDATE, DELETE
    TO app_user
    USING (false);
```

---

## 7. Authorization Logic & Enforcement

### 7.1 Enforcement Middleware Chain

Every API request passes through the following enforcement chain:

```
┌─────────────────────────────────────────────────────────────────┐
│  API Request                                                    │
│  └─▶ 1. Authentication (OIDC / SAML / Password)                 │
│  └─▶ 2. Principal Resolution (user + active role grants)        │
│  └─▶ 3. Scope Resolution (org / env / module / resource)        │
│  └─▶ 4. Permission Check (role_permissions + scope match)       │
│  └─▶ 5. Constraint Validation (anti-escalation, anti-creep)     │
│  └─▶ 6. RLS Context Binding (SET app.user_id, etc.)             │
│  └─▶ 7. Auditing (log grant/access/deny)                        │
│  └─▶ 8. Route Execution                                         │
└─────────────────────────────────────────────────────────────────┘
```

### 7.2 Scope Matching Algorithm

```
FUNCTION authorize(request, principal):
    target_org = extract_organization(request)
    target_env = extract_environment(request)
    target_module = extract_module(request)
    target_resource = extract_resource(request)

    assignments = get_active_role_assignments(principal.user_id)

    FOR assignment IN assignments:
        IF assignment.role.tier_rank < required_min_rank(request.action):
            CONTINUE

        IF assignment.role.scope_type == "global":
            RETURN ALLOW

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

### 7.3 Enforcement Middleware (Pseudo-code)

```python
@rbac_enforce(action="billing.read", category="billing", min_tier_rank=1)
async def get_billing_profile(request, current_user):
    # current_user resolved with active assignments
    # target org extracted from request
    # RLS context bound automatically
    pass

@rbac_enforce(action="billing.approve", category="billing", min_tier_rank=4)
async def approve_billing_profile(request, current_user, profile_id):
    # Only Super Admin (rank 4) and Global Admin (rank 5) can approve
    pass
```

---

## 8. Constraint & Security Rules

### 8.1 Anti-Privilege Escalation Rules

| Rule ID | Rule | Enforcement |
|---------|------|-------------|
| R1 | No self-grant at same or higher rank | `grant.actor.tier_rank <= grant.target_role.tier_rank` → DENY |
| R2 | No cross-tier grant above grantor | `grant.target_role.tier_rank >= grant.actor.tier_rank` → DENY |
| R3 | Scope cannot exceed grantor's scope | `grant.scope_org NOT IN actor.assigned_orgs` → DENY |
| R4 | No self-escalation | `grant.target_user_id == grant.actor_id AND grant.target_role.tier_rank > 1` → DENY |

### 8.2 Anti-Cross-Tenant Rules

| Rule ID | Rule | Enforcement |
|---------|------|-------------|
| R5 | Organization isolation | All queries filtered by `organization_id IN (assigned_orgs)` |
| R6 | Resource ownership boundary | Standard Users access only `owner_id == user_id` resources |

### 8.3 Anti-Scope Creep Rules

| Rule ID | Rule | Enforcement |
|---------|------|-------------|
| R7 | Module boundary | Standard Admin scoped to Module X cannot access Module Y resources |
| R8 | Time-bound grants | Expired grants (`expires_at < now`) treated as inactive |

### 8.4 Billing Integrity Rules

| Rule ID | Rule | Enforcement |
|---------|------|-------------|
| B1 | Standard User Read-Only on billing | `tier_rank = 1` → SELECT only on `billing_profiles`, `invoices`, `payments` |
| B2 | Approval requires Super Admin+ | `billing.approve` requires `tier_rank >= 4` |
| B3 | No self-approval | `approver_id != billing_profile.submitted_by` |

---

## 9. Lifecycle Management Workflow

### 9.1 Onboarding State Machine

```
ORGANIZATION: created → active → suspended → deleted
USER:         invited → active → locked → deactivated
ASSIGNMENT:   pending → active → expired → revoked
BILLING:      pending → approved → active / rejected
INVOICE:      pending → paid → overdue → cancelled
```

### 9.2 Onboarding Workflow Sequence

```
Phase 1: Organization Creation
    └─▶ Global Admin creates Organization record
    └─▶ Organization status = active
    └─▶ Audit log: organization.create

Phase 2: First Super Admin Assignment
    └─▶ Global Admin assigns Super Admin role to a user
    └─▶ Scope: organization_id = newly created Org
    └─▶ Audit log: role.grant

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

Phase 6: Billing Profile Registration
    └─▶ User submits billing profile (status = pending)
    └─▶ Super Admin reviews and approves/rejects
    └─▶ If approved: invoices generated, payments tracked
    └─▶ Audit log: billing_profile.create, billing_profile.approve
```

---

## 10. Integration Readiness

### 10.1 OIDC/SAML Authentication Hooks

| Hook Point | Integration | Description |
|------------|-------------|-------------|
| `/api/auth/oidc/callback` | OIDC Provider | Authorization Code Flow with PKCE |
| `/api/auth/saml/acs` | SAML IdP | SAML Response consumption |
| `/api/auth/sync` | IdP | Just-in-time user provisioning |
| `/api/auth/jwks` | OIDC Provider | JWKS endpoint for token verification |

### 10.2 Identity Provider Synchronization

| Component | Direction | Protocol | Frequency |
|-----------|-----------|----------|-----------|
| User provisioning | IdP → Dashboard | SCIM 2.0 | Real-time / scheduled |
| Group membership | IdP → Dashboard | SCIM 2.0 | Real-time / scheduled |
| User deactivation | IdP → Dashboard | SCIM 2.0 | Real-time |
| Password sync | Dashboard → IdP | SCIM 2.0 PATCH | On password change |

### 10.3 Client Application Support

| Client | Technology | Authentication | Offline Support |
|--------|------------|----------------|-----------------|
| Desktop | Web / Electron | OIDC / SAML / Token | Limited (cached data) |
| Mobile (iOS/Android) | React Native / Flutter | OIDC / Biometric | Limited (cached data) |

---

## 11. API Endpoints Summary

| Method | Endpoint | Permission | Description |
|--------|----------|------------|-------------|
| POST | `/api/organizations` | `identity.manage` | Create organization (Global Admin) |
| GET | `/api/organizations` | `identity.read` | List organizations (scope-limited) |
| POST | `/api/users` | `identity.manage` | Create user |
| PATCH | `/api/users/{user_id}/role` | `identity.manage` | Assign/revoke role |
| POST | `/api/billing/profiles` | `subscription.manage` | Create billing profile |
| GET | `/api/billing/profiles` | `subscription.read` | List billing profiles (Std User: Read-Only) |
| PATCH | `/api/billing/profiles/{id}/approve` | `subscription.manage` | Approve/reject (Super Admin+) |
| GET | `/api/invoices` | `subscription.read` | List invoices |
| POST | `/api/payments` | `subscription.manage` | Process payment |
| GET | `/api/auth/me` | Authenticated | Current user profile |

---

## 12. Configuration Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `RBAC_ENFORCEMENT_MODE` | `strict` | `strict` | `audit_only` |
| `RBAC_CACHE_TTL_SECONDS` | `300` | Role assignment cache TTL |
| `RBAC_AUDIT_ALL_REQUESTS` | `true` | Log all authorization decisions |
| `OIDC_ISSUER` | (unset) | OIDC issuer URL |
| `OIDC_JWKS_URL` | (unset) | OIDC JWKS endpoint |
| `SAML_SSO_URL` | (unset) | SAML SSO endpoint |
| `SAML_ACS_URL` | (unset) | SAML Assertion Consumer Service URL |
| `BILLING_READ_ONLY_STD_USER` | `true` | Enforce Std User Read-Only on billing |

---

## 13. Revision History

| Version | Date | Author | Changes |
|---------|------|--------|---------|
| 1.0 | 2026-12-13 | Kilo | Initial dual-entity architecture and data model specification |

---

**End of Document.** This specification is the authoritative reference for the dual-entity enterprise governance and billing management system. All implementation must conform to the constraint rules in Section 8, particularly R1–R8 and B1–B3.