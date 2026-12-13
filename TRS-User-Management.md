# Technical Requirement Specification (TRS)
## User Management Module — Centralized Governance Dashboard

**Document ID:** TRS-UM-2026-001  
**Version:** 1.0  
**Status:** Draft for Engineering Review  
**Applies To:** LLM Governance Console — Centralized Dashboard  
**Owner:** Product & Engineering — Identity & Access Management (IAM)

---

## 1. Document Overview

### 1.1 Purpose
This Technical Requirement Specification defines the functional, technical, and security requirements for the **User Management Module** within the centralized LLM Governance Console dashboard. The module governs the complete user lifecycle — from identity onboarding through subscription assignment, synchronization with external identity providers, and automated de-provisioning.

### 1.2 Scope
**In Scope:**
- Administrative user lifecycle management (create, read, update, deactivate/delete)
- Granular assignment of LLM subscriptions to individual users and groups
- Plugin/connector-based identity synchronization with Azure AD (Entra ID), On-Premise Active Directory, and Google Workspace
- Automated provisioning and de-provisioning via SCIM, SAML, OIDC, and a proprietary high-security integration
- End-to-end workflows for onboarding, synchronization, and subscription provisioning driven by directory attributes and group memberships
- Manager-level add/remove authority for users and subscriptions

**Out of Scope:**
- Billing/payment processing for LLM subscriptions (referenced only)
- LLM model inference or routing logic
- Mobile or desktop client applications
- Identity provider infrastructure hosting or management

### 1.3 Audience
- Product managers
- Backend and frontend engineers
- Security and compliance architects
- DevOps and platform engineers
- QA and penetration testing teams

---

## 2. Core Functionality

### 2.1 User Lifecycle Management

| Capability | Description | Actor |
|------------|-------------|-------|
| Create User | Provision a new user account with email, name, department, role, and temporary password | Global Admin, Super Admin |
| Read User | View user profile, active subscriptions, assignments, password status, last login | Global Admin, Super Admin, System Admin, Self |
| Update User | Modify user attributes (name, department, role, status) | Global Admin, Super Admin |
| Deactivate User | Soft-delete: set `is_active = false`, revoke all active sessions and assignments | Global Admin, Super Admin |
| Delete User | Hard-delete user record and associated assignments (audit trail retained) | Global Admin |
| Reset Password | Force password reset; user must set new password on next login | Global Admin, Self (self-service reset) |
| Password Change Request | User requests password change; requires admin approval before activation | Self, Global Admin (approver) |
| View Audit Trail | Review all user management actions (who, what, when) | Global Admin, Super Admin, System Admin |

### 2.2 LLM Subscription Assignment

| Capability | Description | Actor |
|------------|-------------|-------|
| Assign Subscription to User | Link an active LLM subscription to a specific user; scope to tier/quota | Global Admin, Super Admin, Standard Admin (assigned scope) |
| Assign Subscription to Group | Link a subscription to an identity group; all group members inherit access | Global Admin, Super Admin |
| Revoke Subscription | Remove subscription assignment; immediate access termination | Global Admin, Super Admin |
| View Assignments | List all user-to-subscription and group-to-subscription mappings | Global Admin, Super Admin, System Admin, Self |
| Bulk Assignment | CSV/JSON import to assign subscriptions to multiple users at once | Global Admin, Super Admin |

### 2.3 Role-Based Access Control (RBAC)

| Tier | Role | Permissions | Scope |
|------|------|-------------|-------|
| Tier 1 | Global Admin | All internal permissions (`INTERNAL_PERMISSIONS`) | Global / Root |
| Tier 2 | Super Admin | Identity, org, system read, infrastructure read, inventory, governance, subscription, usage, budget | Assigned organizations |
| Tier 3 | System Admin | System configure, infrastructure operate, backup manage/restore, incident contain | Assigned environments |
| Delegated | Standard Admin | Identity read/manage, infrastructure operate, inventory manage, governance manage, subscription manage, assignment manage | Module / resource |
| Base | Standard User | Read-only on system, infrastructure, inventory, governance, subscription, usage | Assigned resources |

**Constraint:** A tier cannot grant permissions at or above its own rank (`TIER_RANK` enforcement).

---

## 3. Identity Synchronization Architecture

### 3.1 Architectural Principles

1. **Connector Pluggability:** Identity providers are integrated through a plugin interface (`IIdentityConnector`). New providers can be added without modifying core dashboard code.
2. **Source of Truth Separation:** The dashboard maintains a local identity cache; external IdP is authoritative for authentication attributes. The dashboard is authoritative for subscription assignments and governance policies.
3. **Event-Driven Sync:** Synchronization occurs on a scheduled interval (default: 15 minutes) and on-demand via webhook triggers from the IdP.
4. **Conflict Resolution:** Directory attributes (email, group membership) override dashboard-managed identity attributes. Subscription assignments managed in the dashboard are never overwritten by sync.

### 3.2 Supported Identity Providers

| Provider | Protocol | Provisioning | De-provisioning | Group Sync |
|----------|----------|--------------|-----------------|------------|
| Azure AD / Microsoft Entra ID | SCIM 2.0, OIDC, SAML 2.0 | Yes (SCIM) | Yes (SCIM / SAML Logout) | Yes (Entra ID Groups) |
| On-Premise Active Directory | SCIM 2.0 (via gateway), LDAPS, SAML 2.0 | Yes (SCIM gateway) | Yes (SCIM gateway) | Yes (AD Security Groups) |
| Google Workspace | SCIM 2.0, OIDC, SAML 2.0 | Yes (SCIM) | Yes (SCIM) | Yes (Google Groups) |
| Custom / Proprietary | Proprietary REST + mTLS | Yes | Yes | Yes (custom groups) |

### 3.3 Connector Interface (Plugin Contract)

```typescript
interface IIdentityConnector {
  providerId: string;
  providerName: string;
  supportedProtocols: Protocol[];
  
  // Authentication
  authenticate(credentials: AuthRequest): Promise<AuthResult>;
  refreshToken(token: string): Promise<AuthResult>;
  
  // Provisioning
  provisionUser(user: UserRequest): Promise<UserResponse>;
  deprovisionUser(userId: string): Promise<void>;
  updateUser(userId: string, changes: UserPatch): Promise<UserResponse>;
  
  // Group / Subscription Mapping
  listGroups(): Promise<Group[]>;
  getGroupMembers(groupId: string): Promise<User[]>;
  addUserToGroup(userId: string, groupId: string): Promise<void>;
  removeUserFromGroup(userId: string, groupId: string): Promise<void>;
  
  // Synchronization
  fullSync(): Promise<SyncResult>;
  deltaSync(token: string): Promise<DeltaSyncResult>;
  getSyncStatus(): Promise<SyncStatus>;
  
  // Health
  healthCheck(): Promise<HealthResult>;
}
```

### 3.4 Connector Registry

Connectors are registered at startup via configuration:

```yaml
identity_connectors:
  - id: entra-id
    name: "Microsoft Entra ID (Azure AD)"
    protocol: scim
    endpoint: https://graph.microsoft.com/v1.0
    auth: oauth2_client_credentials
    enabled: true
    
  - id: on-prem-ad
    name: "On-Premise Active Directory"
    protocol: scim_gateway
    endpoint: https://scim-gateway.internal.corp/scim/v2
    auth: mtls_cert
    enabled: true
    
  - id: google-workspace
    name: "Google Workspace"
    protocol: scim
    endpoint: https://admin.googleapis.com/admin/directory/v1
    auth: oauth2_service_account
    enabled: true
```

---

## 4. Technical Design Components

### 4.1 System Architecture

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         CENTRALIZED GOVERNANCE DASHBOARD                     │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐   │
│  │   API Layer  │  │  Auth Layer  │  │ Sync Engine  │  │ Subscription │   │
│  │ (FastAPI)    │  │ (RBAC/OIDC)  │  │ (Scheduler)  │  │ Engine       │   │
│  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘   │
│         │                 │                 │                 │           │
│         └─────────────────┴─────────────────┴─────────────────┘           │
│                           │                                               │
│         ┌─────────────────┼─────────────────────────────────────┐         │
│         ▼                 ▼                 ▼                   ▼         │
│  ┌─────────────────────────────────────────────────────────────────────┐  │
│  │                    IDENTITY CONNECTOR LAYER                          │  │
│  ├──────────────┬──────────────┬──────────────┬──────────────────────┐  │
│  │ Entra ID     │ On-Prem AD   │ Google Wks   │ Custom Secure Conn   │  │
│  │ Connector    │ Connector    │ Connector    │ (mTLS + Mutual Sig)  │  │
│  └──────┬───────┴──────┬───────┴──────┬───────┴──────────┬──────────┘  │
│         │              │              │                   │             │
│         ▼              ▼              ▼                   ▼             │
│  ┌────────────┐  ┌────────────┐  ┌────────────┐  ┌────────────┐       │
│  │ Microsoft  │  │ Active     │  │ Google     │  │ Proprietary│       │
│  │ Entra ID   │  │ Directory  │  │ Workspace  │  │ IdP / LDAP │       │
│  │ (SCIM/OIDC)│  │ (LDAPS/SCIM│  │ (SCIM/OIDC)│  │ (Custom)   │       │
│  └────────────┘  └────────────┘  └────────────┘  └────────────┘       │
│                                                                         │
│  ┌─────────────────────────────────────────────────────────────────────┐  │
│  │                         LOCAL DATA LAYER                             │  │
│  ├──────────────┬──────────────┬──────────────┬──────────────────────┐  │
│  │ Users Table  │ Roles Table  │ Subscriptions│ PasswordChangeReqs   │  │
│  │ (Local IdP   │ (RBAC tiers) │ Engine       │ (Approval workflow)  │  │
│  │ cache)       │              │              │                      │  │
│  └────────────┬┴──────────────┴──────────────┴──────────┬────────────┘  │
│               │                                         │                 │
│               ▼                                         ▼                 │
│        SQLite (dev)                              PostgreSQL (prod)       │
│        PostgreSQL                                (with RLS + govapp role) │
└─────────────────────────────────────────────────────────────────────────────┘
```

**Data Flow:**
1. IdP → Connector → Sync Engine → Local Users Table (identity attributes only)
2. Dashboard → Subscription Engine → Local Subscription Table (assignments only)
3. User login → Auth Layer validates against IdP (OIDC/SAML) or local cache
4. Manager action → API Layer → Subscription Engine → Assignment record

### 4.2 Integration Methods

#### 4.2.1 SCIM 2.0 (System for Cross-domain Identity Management)
- **Use case:** Automated provisioning/de-provisioning of users and groups
- **Endpoints:** `/Users`, `/Groups`, `/ServiceProviderConfig`, `/Schemas`, `/Bulk`
- **Operations:** CREATE, READ, UPDATE, PATCH, DELETE
- **Security:** Bearer token (OAuth 2.0), mTLS for on-prem gateway

#### 4.2.2 SAML 2.0
- **Use case:** Single Sign-On (SSO) authentication
- **Binding:** HTTP POST, HTTP Redirect
- **NameID format:** `urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress`
- **Attributes:** email, firstName, lastName, groups, department
- **Logout:** Single Logout (SLO) supported

#### 4.2.3 OIDC (OpenID Connect)
- **Use case:** Modern authentication and userinfo retrieval
- **Flow:** Authorization Code Flow with PKCE
- **Endpoints:** Authorization, Token, UserInfo, JWKS
- **Claims:** `sub`, `email`, `email_verified`, `groups`, `name`
- **Token validation:** RS256 signature verification against provider JWKS

#### 4.2.4 Custom High-Security Integration (Recommended for High-Risk Environments)
For organizations with strict threat models (zero-trust, air-gapped, or regulated environments), implement a **mutual authentication and mutual signing** connector:

| Control | Implementation |
|---------|---------------|
| Transport | mTLS 1.3 with client certificates rotated every 90 days |
| Message Integrity | HMAC-SHA256 on every request/response using per-connector secrets |
| Replay Prevention | Nonce + timestamp (5-minute tolerance) in every request header |
| Certificate Pinning | Pin IdP leaf certificate; reject mismatches |
| Network | Connector reachable only via private link / VPN; no public ingress |
| Secret Storage | HashiCorp Vault or AWS KMS for connector credentials |
| Audit | Immutable append-only log of all connector operations (WORM storage) |

**Custom Connector Request Flow:**
```
Dashboard → Generate Nonce + Timestamp → Sign with connector private key
   → mTLS POST to IdP endpoint → IdP verifies signature + nonce + cert
   → IdP processes request → IdP signs response with IdP private key
   → Dashboard verifies IdP signature → Return result to caller
```

### 4.3 Protocol Selection Matrix

| Scenario | Recommended Protocol | Reason |
|----------|---------------------|--------|
| Cloud IdP (Entra ID, Google) | SCIM 2.0 + OIDC | Native support, standards-based |
| On-prem AD without cloud | SCIM Gateway + SAML | Bridging legacy directory to modern dashboard |
| High-security / regulated | Custom mTLS + Mutual Signing | Defense-in-depth, no shared secrets |
| Hybrid (cloud + on-prem) | SCIM 2.0 via gateway | Unified provisioning surface |

---

## 5. Functional Workflows

### 5.1 User Onboarding (Manager-Driven)

```
1. Manager logs into dashboard (Global Admin / Super Admin tier)
2. Manager navigates to User Management → Add User
3. Manager enters: email, name, department, role tier, LLM subscription(s)
4. Dashboard validates:
   - Email uniqueness
   - Password complexity (if password set)
   - Manager's tier >= assigned role tier (TIER_RANK check)
5. Dashboard creates local User record (must_change_password = true)
6. Dashboard provisions identity in connected IdP via Connector (if auto-provision enabled)
7. Dashboard assigns LLM subscription(s) to user
8. Dashboard sends invitation email with temporary credentials
9. User receives email → clicks link → sets strong password (complexity enforced)
10. User logs in → dashboard redirects to /reset-password if must_change_password
11. Audit log records: who, when, what action, source IP
```

### 5.2 Identity Synchronization

```
Schedule: Every 15 minutes (configurable) or on IdP webhook

1. Sync Engine triggers Connector.deltaSync(since_token)
2. Connector queries IdP for changed users/groups since last sync
3. For each changed user:
   a. Map IdP attributes → dashboard User fields (email, name, department, is_active)
   b. If user deactivated in IdP → set dashboard is_active = false, revoke sessions
   c. If user activated in IdP → set dashboard is_active = true
   d. Update group memberships → recalculate inherited subscriptions
4. Sync Engine commits transaction to local database
5. Sync status recorded (success/failure, records processed, errors)
6. Alert on sync failure after 3 consecutive attempts
```

### 5.3 Automated LLM Subscription Provisioning

```
Rule Engine Input: Directory attributes + Group memberships
Rule Engine Output: Subscription assignments

Example Rules:
- IF user.department == "Engineering" AND user.memberOf == "llm-power-users"
    THEN assign subscription: "GPT-Enterprise-Tier-1", quota: 100k tokens/month
- IF user.department == "Legal" AND user.memberOf == "llm-reviewers"
    THEN assign subscription: "Claude-Read-Only", quota: 10k tokens/month
- IF user.managerApproved == true AND user.tier == "Standard Admin"
    THEN assign subscription: "Gemini-Admin-Console"

Workflow:
1. Identity sync completes → updated user/group attributes in local cache
2. Rule Engine evaluates all active users against provisioning rules
3. For each match:
   a. Check if subscription already assigned (skip if yes)
   b. Check subscription availability/seats (reject if exhausted)
   c. Create assignment record (user_id, subscription_id, assigned_by="system")
   d. Notify user via email: "Subscription [X] assigned to you"
4. On user deactivation in IdP → sync marks inactive → rule engine revokes all subscriptions
5. Manager can override: manually add/remove subscriptions in Users page
```

### 5.4 Manager Add / Remove Authority

| Action | Manager Tier | Constraints |
|--------|-------------|-------------|
| Add user | Global Admin, Super Admin | Cannot assign role >= own tier |
| Remove user | Global Admin, Super Admin | Cannot remove self; audit logged |
| Add subscription to user | Global Admin, Super Admin, Standard Admin (assigned scope) | Cannot exceed subscription seat limits |
| Remove subscription from user | Global Admin, Super Admin, Standard Admin (assigned scope) | Immediate revocation; user notified |
| Approve password change | Global Admin, Super Admin | Review reason; approve/reject with comment |

---

## 6. Security Requirements

### 6.1 Authentication Security
- **MFA:** Required for Global Admin and Super Admin tiers; optional but recommended for all users
- **Session Management:** JWT with short TTL (default: 8 hours), refresh token rotation
- **Password Complexity:** Minimum 12 characters, uppercase, lowercase, digit, special character; reject common passwords
- **Password History:** Prevent reuse of last 3 passwords
- **Account Lockout:** 5 failed attempts → lock for 30 minutes

### 6.2 Authorization Security
- **TIER_RANK enforcement:** Caller cannot grant role at or above own rank
- **RLS (Row-Level Security):** Database connections use non-superuser `govapp` role; superusers bypass RLS (prohibited in app logic)
- **Audience separation:** Internal vs Partner audiences are disjoint; tokens validated per audience
- **Least privilege:** Users receive only permissions required for their assigned role

### 6.3 Connector Security
- **Credential storage:** HashiCorp Vault / AWS KMS / Azure Key Vault (never in code or .env committed to git)
- **Certificate rotation:** mTLS certs rotated every 90 days with automated renewal
- **Network isolation:** Connectors accessible only via private network / VPC endpoint
- **Audit logging:** All connector operations logged immutably (provider, operation, target user, result, timestamp, actor)

### 6.4 Data Protection
- **Encryption at rest:** AES-256 for database; TLS 1.3 for all transit
- **PII handling:** Email and name stored in local cache; password hashes never returned in API responses
- **Data minimization:** Sync only required attributes (email, name, groups, status); no unnecessary PII

---

## 7. Non-Functional Requirements

| Requirement | Target |
|-------------|--------|
| User creation latency | < 2 seconds |
| Subscription assignment latency | < 1 second |
| Sync cycle completion | < 5 minutes for 10,000 users |
| Auth latency (login) | < 1 second |
| Concurrent users | 1,000+ |
| Availability | 99.9% (excluding scheduled maintenance) |
| Audit log retention | 7 years (configurable) |
| Password complexity failure message | Specific, non-enumerating (no account enumeration) |

---

## 8. API Endpoints Summary

| Method | Endpoint | Permission | Description |
|--------|----------|------------|-------------|
| GET | `/api/users` | `identity.read` | List users (with role, must_change_password, assignments) |
| POST | `/api/users` | `identity.manage` | Create user (validates password complexity) |
| PATCH | `/api/users/{user_id}` | `identity.manage` | Update user attributes and password |
| DELETE | `/api/users/{user_id}` | `identity.manage` | Soft-delete user (is_active = false) |
| PATCH | `/api/users/me/password` | Authenticated | Self password reset (requires approved request unless must_change_password) |
| PATCH | `/api/users/{user_id}/reset-password` | `identity.manage` | Admin reset another user's password |
| POST | `/api/users/me/password-change-request` | Authenticated | Request password change (needs admin approval) |
| GET | `/api/users/password-change-requests` | `identity.manage` | List pending password change requests |
| PATCH | `/api/users/password-change-requests/{request_id}` | `identity.manage` | Approve or reject password change request |
| GET | `/api/users/assignments` | `identity.read` | List user-subscription assignments |
| POST | `/api/users/{user_id}/assignments` | `assignment.manage` | Assign subscription to user |
| DELETE | `/api/assignments/{assignment_id}` | `assignment.manage` | Revoke subscription assignment |
| GET | `/api/connectors` | `identity.manage` | List configured identity connectors |
| POST | `/api/connectors/{id}/sync` | `identity.manage` | Trigger on-demand identity sync |
| GET | `/api/connectors/{id}/status` | `identity.manage` | Get connector health and sync status |

---

## 9. Configuration Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `PASSWORD_MIN_LENGTH` | `12` | Minimum password length |
| `PASSWORD_REQUIRE_UPPER` | `true` | Require uppercase letter |
| `PASSWORD_REQUIRE_LOWER` | `true` | Require lowercase letter |
| `PASSWORD_REQUIRE_DIGIT` | `true` | Require digit |
| `PASSWORD_REQUIRE_SPECIAL` | `true` | Require special character |
| `PASSWORD_HISTORY_COUNT` | `3` | Password reuse prevention count |
| `SYNC_INTERVAL_MINUTES` | `15` | Identity sync schedule interval |
| `CONNECTOR_CERT_ROTATION_DAYS` | `90` | mTLS certificate rotation period |
| `AUTH_TOKEN_TTL_SECONDS` | `28800` | JWT access token TTL |

---

## 10. Revision History

| Version | Date | Author | Changes |
|---------|------|--------|---------|
| 1.0 | 2026-12-13 | Kilo | Initial TRS for User Management Module |

---

**End of Document.** This TRS is the authoritative specification for engineering implementation of the User Management Module. Any deviation requires product and security review approval.