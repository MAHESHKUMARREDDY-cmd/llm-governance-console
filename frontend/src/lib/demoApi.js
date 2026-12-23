const demoMode = import.meta.env.VITE_DEMO_MODE === "true";

const state = {
  hosts: [{ id: 1, name: "llm-gpu-node", provider: "libvirt", endpoint: "qemu:///system", username: null, cpu_cores: 32, memory_gb: 128, storage_gb: 2048, is_active: true, last_sync_at: new Date().toISOString(), created_at: new Date().toISOString() }],
  ollamaServers: [{ id: 1, name: "Local Ollama", url: "http://localhost:11434", description: "Demo local endpoint", is_active: true, gpu_info: { name: "NVIDIA A10" }, cpu_cores: 32, memory_gb: 128, storage_gb: 2048, created_at: new Date().toISOString(), updated_at: new Date().toISOString() }],
  policies: [
    { id: 1, name: "Data handling policy", description: "Governs sensitive data across model deployments.", policy_type: "data_handling", rules: { classification: "restricted" }, applies_to_platforms: null, applies_to_subscriptions: null, is_active: true, created_at: new Date().toISOString(), updated_at: new Date().toISOString() },
    { id: 2, name: "Model approval policy", description: "Requires review before production deployment.", policy_type: "model_approval", rules: { approval_required: true }, applies_to_platforms: null, applies_to_subscriptions: null, is_active: true, created_at: new Date().toISOString(), updated_at: new Date().toISOString() },
  ],
  vms: [
    { id: 1, host_id: 1, name: "ollama-prod", uuid: "demo-ollama-prod", status: "running", vcpu: 8, memory_mb: 32768, disk_gb: 250, os_type: "linux", os_version: "Ubuntu 24.04", ip_address: "192.168.122.20", auto_start: true, created_at: new Date().toISOString(), last_seen_at: new Date().toISOString() },
    { id: 2, host_id: 1, name: "governance-worker", uuid: "demo-governance-worker", status: "stopped", vcpu: 4, memory_mb: 16384, disk_gb: 120, os_type: "linux", os_version: "Ubuntu 24.04", ip_address: "192.168.122.21", auto_start: false, created_at: new Date().toISOString(), last_seen_at: null },
  ],
  snapshots: [{ id: 1, vm_id: 1, name: "golden-baseline", description: "Validated air-gapped baseline", size_bytes: 0, state: "shutoff", created_at: new Date().toISOString() }],
  platforms: [
    { id: 1, platform: "azure_openai", account_name: "Enterprise Azure", endpoint_url: "https://example.openai.azure.com", region: "eastus", is_active: true, created_at: new Date().toISOString() },
    { id: 2, platform: "ollama", account_name: "Air-gapped Ollama", endpoint_url: "http://localhost:11434", region: "local", is_active: true, created_at: new Date().toISOString() },
  ],
  subscriptions: [{ id: 1, platform_id: 1, product: "Azure OpenAI", tier: "Enterprise", seats_entitled: 100, seats_active: 87, monthly_cost: 3180, currency: "USD", renewal_date: "2027-06-30", billing_cycle: "monthly", status: "active", notes: "Demo subscription", created_at: new Date().toISOString() }],
  users: [{ id: 1, email: "admin@example.com", name: "Demo Administrator", department: "Platform Engineering", role: "admin", is_active: true, created_at: new Date().toISOString() }],
  assignments: [],
  passwordRequests: [],
  apiKeys: [{ id: 1, platform_id: 1, name: "Azure production", key_prefix: "demo-key", scopes: ["chat", "embeddings"], rate_limit: 1000, expires_at: null, is_active: true, created_at: new Date().toISOString() }],
  partnerTenants: [
    { id: 1, name: "Northstar Analytics", slug: "northstar", status: "active", created_by: "admin-token", created_at: new Date().toISOString(), updated_at: new Date().toISOString() },
    { id: 2, name: "Atlas Research Group", slug: "atlas", status: "active", created_by: "admin-token", created_at: new Date().toISOString(), updated_at: new Date().toISOString() },
  ],
  partnerMemberships: [
    { id: 1, tenant_id: 1, subject: "partner-token", partner_role: "tenant_owner", is_active: true },
    { id: 2, tenant_id: 2, subject: "partner-token", partner_role: "tenant_admin", is_active: true },
  ],
  roleAssignments: [],
};

const DEMO_CATALOG = {
  tiers: {
    global_admin: ["identity.read", "identity.manage", "access.grant", "access.revoke", "org.read", "org.manage", "tenant.manage", "system.read", "system.configure", "infrastructure.read", "infrastructure.manage", "infrastructure.operate", "inventory.read", "inventory.manage", "governance.read", "governance.manage", "subscription.read", "subscription.manage", "assignment.manage", "usage.read", "budget.read", "api_key.metadata.read", "api_key.metadata.manage", "audit.read", "backup.manage", "backup.restore", "incident.contain"],
    super_admin: ["identity.read", "identity.manage", "access.grant", "access.revoke", "org.read", "org.manage", "system.read", "infrastructure.read", "inventory.read", "inventory.manage", "governance.read", "governance.manage", "subscription.read", "subscription.manage", "assignment.manage", "usage.read", "budget.read", "api_key.metadata.read", "api_key.metadata.manage", "audit.read"],
    system_admin: ["system.read", "system.configure", "infrastructure.read", "infrastructure.manage", "infrastructure.operate", "inventory.read", "inventory.manage", "governance.read", "subscription.read", "usage.read", "audit.read", "backup.manage", "backup.restore", "incident.contain"],
    standard_admin: ["identity.read", "infrastructure.read", "infrastructure.operate", "inventory.read", "inventory.manage", "governance.read", "governance.manage", "subscription.read", "subscription.manage", "assignment.manage", "usage.read", "api_key.metadata.read", "api_key.metadata.manage"],
    standard_user: ["system.read", "infrastructure.read", "inventory.read", "governance.read", "subscription.read", "usage.read", "api_key.metadata.read"],
  },
  partner_roles: {
    tenant_owner: ["tenant.read", "tenant.settings.manage", "tenant.members.manage", "tenant.inventory.read", "tenant.operate", "tenant.usage.read", "tenant.api_key.request", "tenant.audit.read"],
    tenant_admin: ["tenant.read", "tenant.settings.manage", "tenant.members.manage", "tenant.inventory.read", "tenant.usage.read", "tenant.api_key.request", "tenant.audit.read"],
    tenant_operator: ["tenant.read", "tenant.inventory.read", "tenant.operate", "tenant.usage.read"],
    tenant_analyst: ["tenant.read", "tenant.inventory.read", "tenant.usage.read", "tenant.audit.read"],
    tenant_viewer: ["tenant.read", "tenant.inventory.read", "tenant.usage.read"],
  },
};

const json = (body, status = 200) => new Response(status === 204 ? null : JSON.stringify(body), { status, headers: status === 204 ? {} : { "Content-Type": "application/json", "X-Demo-Mode": "true" } });
const bodyOf = async (init) => {
  try { return init?.body ? JSON.parse(init.body) : {}; } catch { return {}; }
};

function vmDashboard() {
  const running = state.vms.filter((vm) => vm.status === "running").length;
  return { total_hosts: state.hosts.length, total_vms: state.vms.length, running_vms: running, stopped_vms: state.vms.length - running, total_vcpu: state.vms.reduce((n, vm) => n + (vm.vcpu || 0), 0), total_memory_gb: state.vms.reduce((n, vm) => n + (vm.memory_mb || 0), 0) / 1024, total_disk_gb: state.vms.reduce((n, vm) => n + (vm.disk_gb || 0), 0), providers: { libvirt: state.hosts.length } };
}

export async function demoFetch(input, init = {}) {
  const url = new URL(typeof input === "string" ? input : input.url, window.location.origin);
  const path = url.pathname;
  const method = (init.method || (typeof input !== "string" ? input.method : "GET") || "GET").toUpperCase();
  const payload = await bodyOf(init);

  if (path === "/api/health") return json({ status: "ok", service: "llm-governance-console", demo: true });
  if (path === "/api/demo/smoke-check" && method === "POST") return json({ ok: true, environment: "demo", checks: payload.checks || [] });
  if (path === "/api/system/capabilities") return json({ telemetry: { enabled: false, status: "disabled", policy: "Demo mode emits no analytics." }, air_gap: { ready: true, database_local: true, integrations_local: true }, ollama: { status: "online", configured: true }, mcp: { status: "online", configured: true } });
  if (path === "/api/vm/dashboard") return json(vmDashboard());
  if (path === "/api/vm/hosts") return json(state.hosts);
  if (path === "/api/vm/vms") return json(state.vms);
  if (path === "/api/vm/metrics") return json([]);
  if (path.match(/^\/api\/vm\/vms\/\d+\/snapshots$/)) {
    const vmId = Number(path.split("/")[4]);
    return json(state.snapshots.filter((snapshot) => snapshot.vm_id === vmId));
  }

  if (path === "/api/dashboard") return json({ monthly_cost: 3180, seat_utilization: 87, subscription_count: 6, ollama_status: "online", total_models: 9, total_servers: 1, active_alerts: 0, total_users: 87, total_vms: state.vms.length, running_vms: state.vms.filter((vm) => vm.status === "running").length, total_hosts: state.hosts.length, total_cost: 12480, total_tokens: 18400000, active_subscriptions: 6, local_models: 9, cost_trend: [], usage_trend: [], platform_costs: [] });
  if (path === "/api/alerts") return json([]);
  if (path === "/api/platforms") {
    if (method === "POST") { const item = { ...payload, id: Date.now(), is_active: true, created_at: new Date().toISOString(), updated_at: new Date().toISOString() }; state.platforms.push(item); return json(item, 201); }
    return json(state.platforms);
  }
  if (path === "/api/users/password-change-requests" && method === "GET") return json(state.passwordRequests || []);
  const passwordChange = path.match(/^\/api\/users\/password-change-requests\/(\d+)$/);
  if (passwordChange && method === "PATCH") {
    const request = (state.passwordRequests || []).find((item) => item.id === Number(passwordChange[1]));
    if (!request) return json({ detail: "Password change request not found" }, 404);
    request.status = payload.action === "approve" ? "approved" : "rejected";
    return json(request);
  }
  if (path === "/api/users/assignments" && method === "GET") return json(state.assignments);
  const platformRoute = path.match(/^\/api\/platforms\/(\d+)$/);
  if (platformRoute) {
    const platform = state.platforms.find((item) => item.id === Number(platformRoute[1]));
    if (!platform) return json({ detail: "Platform not found" }, 404);
    if (method === "PATCH" || method === "PUT") { Object.assign(platform, payload, { updated_at: new Date().toISOString() }); return json(platform); }
    if (method === "DELETE") { state.platforms = state.platforms.filter((item) => item.id !== platform.id); return json({}, 204); }
    return json(platform);
  }
  const platformKeys = path.match(/^\/api\/platforms\/(\d+)\/api-keys(?:\/(\d+))?$/);
  if (platformKeys) {
    const platformId = Number(platformKeys[1]);
    if (method === "POST") { const item = { id: Date.now(), platform_id: platformId, name: payload.name, key_prefix: payload.key_prefix || "demo-key", scopes: payload.scopes || [], rate_limit: payload.rate_limit || null, expires_at: payload.expires_at || null, is_active: true, created_at: new Date().toISOString(), updated_at: new Date().toISOString() }; state.apiKeys.push(item); return json(item, 201); }
    const key = platformKeys[2] ? state.apiKeys.find((entry) => entry.id === Number(platformKeys[2]) && entry.platform_id === platformId) : null;
    if (platformKeys[2] && !key) return json({ detail: "API key not found" }, 404);
    if (method === "PATCH" || method === "PUT") { Object.assign(key, payload, { updated_at: new Date().toISOString() }); return json(key); }
    if (method === "DELETE") { state.apiKeys = state.apiKeys.filter((entry) => entry.id !== Number(platformKeys[2])); return json({}, 204); }
    return json(state.apiKeys.filter((entry) => entry.platform_id === platformId));
  }
  if (path === "/api/subscriptions") {
    if (method === "POST") { const item = { ...payload, id: Date.now(), status: "active", created_at: new Date().toISOString(), updated_at: new Date().toISOString() }; state.subscriptions.push(item); return json(item, 201); }
    return json(state.subscriptions);
  }
  const subscriptionRoute = path.match(/^\/api\/subscriptions\/(\d+)$/);
  if (subscriptionRoute) {
    const item = state.subscriptions.find((entry) => entry.id === Number(subscriptionRoute[1]));
    if (!item) return json({ detail: "Subscription not found" }, 404);
    if (method === "PATCH" || method === "PUT") { Object.assign(item, payload, { updated_at: new Date().toISOString() }); return json(item); }
    if (method === "DELETE") { state.subscriptions = state.subscriptions.filter((entry) => entry.id !== item.id); return json({}, 204); }
    return json(item);
  }
  if (path === "/api/users") {
    if (method === "POST") { const { password, ...rest } = payload; const item = { ...rest, has_password: Boolean(password), must_change_password: true, id: Date.now(), is_active: true, created_at: new Date().toISOString(), updated_at: new Date().toISOString() }; state.users.push(item); return json(item, 201); }
    return json(state.users.filter((item) => item.is_active !== false));
  }
  const userRoute = path.match(/^\/api\/users\/(\d+)$/);
  if (userRoute) {
    const item = state.users.find((entry) => entry.id === Number(userRoute[1]));
    if (!item) return json({ detail: "User not found" }, 404);
    if (method === "PATCH" || method === "PUT") { const { password, ...fields } = payload; Object.assign(item, fields, { ...(password ? { has_password: true } : {}), updated_at: new Date().toISOString() }); return json(item); }
    if (method === "DELETE") { item.is_active = false; item.updated_at = new Date().toISOString(); return json({}, 204); }
    return json(item);
  }
  if (path === "/api/users/assignments") return json(state.assignments);
  const userAssignments = path.match(/^\/api\/users\/(\d+)\/assignments$/);
  if (userAssignments && method === "POST") { const item = { ...payload, id: Date.now(), user_id: Number(userAssignments[1]), assigned_at: new Date().toISOString(), is_active: true }; state.assignments.push(item); return json(item, 201); }
  if (path === "/api/reports/license-utilization") return json({ report: [{ subscription_id: 1, product: "Azure OpenAI", tier: "Enterprise", seats_entitled: 100, seats_active: 87, utilization_percent: 87, monthly_cost: 3180, renewal_date: "2027-06-30" }] });
  if (path === "/api/reports/usage-summary") return json({ by_subscription: [] });
  if (path === "/api/reports/upcoming-renewals") return json({ report: [] });
  if (path.match(/^\/api\/ollama\/servers\/\d+\/models$/)) return json([{ id: 1, server_id: 1, name: "llama3.2", tag: "latest", status: "available", size_bytes: 4200000000, parameter_size: "8B", quantization_level: "Q4_K_M", details: {}, pulled_at: new Date().toISOString(), updated_at: new Date().toISOString(), last_used_at: new Date().toISOString() }]);
  const ollamaSync = path.match(/^\/api\/ollama\/servers\/(\d+)\/sync$/);
  if (ollamaSync && method === "POST") return json({ synced: 1, server: state.ollamaServers.find((item) => item.id === Number(ollamaSync[1]))?.name || "Local Ollama" }, 202);
  const ollamaServer = path.match(/^\/api\/ollama\/servers(?:\/(\d+))?$/);
  if (ollamaServer) {
    const id = ollamaServer[1] ? Number(ollamaServer[1]) : null;
    if (!id && method === "GET") return json(state.ollamaServers);
    if (!id && method === "POST") { const item = { ...payload, id: Date.now(), is_active: true, gpu_info: null, created_at: new Date().toISOString(), updated_at: new Date().toISOString() }; state.ollamaServers.push(item); return json(item, 201); }
    const item = state.ollamaServers.find((entry) => entry.id === id);
    if (!item) return json({ detail: "Server not found" }, 404);
    if (method === "PATCH" || method === "PUT") { Object.assign(item, payload, { updated_at: new Date().toISOString() }); return json(item); }
    if (method === "DELETE") { state.ollamaServers = state.ollamaServers.filter((entry) => entry.id !== id); return json({}, 204); }
    return json(item);
  }
  const policyRoute = path.match(/^\/api\/policies(?:\/(\d+))?$/);
  if (policyRoute) {
    if (!policyRoute[1] && method === "GET") return json(state.policies);
    if (!policyRoute[1] && method === "POST") { const item = { ...payload, id: Date.now(), is_active: true, created_at: new Date().toISOString(), updated_at: new Date().toISOString() }; state.policies.push(item); return json(item, 201); }
    const item = state.policies.find((entry) => entry.id === Number(policyRoute[1]));
    if (!item) return json({ detail: "Policy not found" }, 404);
    if (method === "PATCH" || method === "PUT") { Object.assign(item, payload, { updated_at: new Date().toISOString() }); return json(item); }
    if (method === "DELETE") { state.policies = state.policies.filter((entry) => entry.id !== item.id); return json({}, 204); }
    return json(item);
  }

  if (path === "/api/vms/create" && method === "POST") {
    const vm = { id: Date.now(), host_id: 1, name: payload.name, uuid: `demo-${payload.name}`, status: "running", vcpu: 4, memory_mb: 16384, disk_gb: 120, os_type: "linux", os_version: "Ubuntu 24.04", ip_address: null, auto_start: true, created_at: new Date().toISOString(), last_seen_at: new Date().toISOString() };
    state.vms.push(vm);
    return json({ name: vm.name, template: payload.template, status: "running", output: "demo virt-clone and virsh start completed" }, 201);
  }
  const orchestration = path.match(/^\/api\/vms\/([^/]+)\/(power|backups|backup|restore)$/);
  if (orchestration) {
    const [, name, operation] = orchestration;
    const vm = state.vms.find((item) => item.name === name);
    if (operation === "backups" && method === "GET") return json({ name, backups: state.snapshots.filter((item) => item.vm_id === vm?.id).map((item) => item.name) });
    if (operation === "power" && method === "POST") {
      const status = payload.action === "start" || payload.action === "reboot" ? "running" : "stopped";
      if (vm) vm.status = status;
      return json({ name, action: payload.action, status: "accepted", output: "demo virsh command completed" });
    }
    if (operation === "backup" && method === "POST") {
      if (vm) state.snapshots.push({ id: Date.now(), vm_id: vm.id, name: payload.snapshot, description: payload.description || "", size_bytes: 0, state: vm.status, created_at: new Date().toISOString() });
      return json({ name, snapshot: payload.snapshot, status: "created", output: "demo atomic snapshot completed" }, 201);
    }
    if (operation === "restore" && method === "POST") return json({ name, snapshot: payload.snapshot, status: "restored", output: "demo snapshot revert completed" });
  }

  if (path === "/api/access-control/catalog") return json({ ...DEMO_CATALOG, internal_permissions: DEMO_CATALOG.tiers.global_admin, partner_permissions: DEMO_CATALOG.partner_roles.tenant_owner, tier_rank: { global_admin: 50, super_admin: 40, system_admin: 30, standard_admin: 20, standard_user: 10 }, your_permissions: DEMO_CATALOG.tiers.global_admin, your_tier: "global_admin", your_audience: "internal" });
  if (path === "/api/access-control/me") return json({ subject: "local-development", role: "admin", tier: "global_admin", audience: "internal", permissions: DEMO_CATALOG.tiers.global_admin, scopes: { scope: "global" }, tenant_id: null });
  if (path === "/api/auth/login" && method === "POST") return json({ access_token: "demo.eyJleHAiOjQxMDI0NDQ4MDB9.demo", token_type: "bearer", audience: payload.audience === "partner" ? "partner" : "internal", subject: payload.email || "demo", email: payload.email || "demo", tier: payload.audience === "partner" ? null : "global_admin", tenant_ids: payload.audience === "partner" ? [1, 2] : [] });
  if (path === "/api/access-control/role-assignments") {
    if (method === "POST") { const item = { id: Date.now(), subject: payload.subject, tier: payload.tier, scope_type: payload.scope_type || "global", is_active: true, granted_by: "local-development" }; state.roleAssignments.push(item); return json(item, 201); }
    return json(state.roleAssignments);
  }
  if (path === "/api/access-control/audit") return json([]);
  if (path === "/api/users/reset-password-by-email" && method === "PATCH") return json({ id: 1, email: payload.email, name: "Demo user", department: "", role: "standard_user", is_active: true, must_change_password: true });
  const roleRevoke = path.match(/^\/api\/access-control\/role-assignments\/(\d+)$/);
  if (roleRevoke && method === "DELETE") { const item = state.roleAssignments.find((a) => a.id === Number(roleRevoke[1])); if (item) item.is_active = false; return json({}); }
  const tenantMembers = path.match(/^\/api\/access-control\/tenants\/(\d+)\/members$/);
  if (tenantMembers && method === "POST") { const item = { id: Date.now(), tenant_id: Number(tenantMembers[1]), subject: payload.subject, partner_role: payload.partner_role, is_active: true }; state.partnerMemberships.push(item); return json(item, 201); }
  if (path === "/api/access-control/tenants") {
    if (method === "POST") { const item = { ...payload, id: Date.now(), slug: payload.slug || payload.name?.toLowerCase().replace(/\s+/g, "-"), status: payload.status || "provisioning", created_by: "local-development", created_at: new Date().toISOString(), updated_at: new Date().toISOString() }; state.partnerTenants.push(item); return json(item, 201); }
    return json(state.partnerTenants);
  }
  if (path === "/api/partner/me/tenants") return json(state.partnerMemberships.filter((m) => m.is_active).map((m) => { const t = state.partnerTenants.find((x) => x.id === m.tenant_id); return { tenant_id: m.tenant_id, name: t?.name, slug: t?.slug, status: t?.status, your_role: m.partner_role, your_permissions: DEMO_CATALOG.partner_roles[m.partner_role] || [] }; }));
  const partnerSummary = path.match(/^\/api\/partner\/tenants\/(\d+)\/summary$/);
  if (partnerSummary) {
    const tenantId = Number(partnerSummary[1]);
    const membership = state.partnerMemberships.find((m) => m.tenant_id === tenantId && m.is_active);
    const tenant = state.partnerTenants.find((t) => t.id === tenantId);
    if (!membership || !tenant) return json({ detail: "Tenant not found" }, 404);
    return json({ tenant_id: tenant.id, name: tenant.name, slug: tenant.slug, status: tenant.status, your_role: membership.partner_role, your_permissions: DEMO_CATALOG.partner_roles[membership.partner_role] || [], member_count: state.partnerMemberships.filter((m) => m.tenant_id === tenantId).length });
  }

  if (path.match(/^\/api\/vm\/vms\/\d+\/(start|stop|restart)$/) && method === "POST") {
    const [, id, action] = path.match(/^\/api\/vm\/vms\/(\d+)\/(start|stop|restart)$/);
    const vm = state.vms.find((item) => item.id === Number(id));
    if (vm) vm.status = action === "stop" ? "stopped" : "running";
    return json(vm || {}, 200);
  }
  return json({ detail: `No demo API route for ${method} ${path}` }, 501);
}

export function installApiInterceptor() {
  const nativeFetch = window.fetch.bind(window);
  // A login token from /api/auth/login takes precedence over the static
  // VITE_API_TOKEN fallback. Read per-request so sign-in/out applies
  // immediately without reloading the interceptor.
  const configuredToken = () =>
    window.localStorage.getItem("auth_token") || import.meta.env.VITE_API_TOKEN;
  window.fetch = async (input, init) => {
    const url = new URL(typeof input === "string" ? input : input.url, window.location.origin);
    if (!url.pathname.startsWith("/api/")) return nativeFetch(input, init);
    const token = configuredToken();
    const requestInit = token
      ? { ...init, headers: { ...(init?.headers || {}), Authorization: `Bearer ${token}` } }
      : init;
    if (demoMode) return demoFetch(input, requestInit);
    const response = await nativeFetch(input, requestInit);
      if (response.status === 401 && url.pathname !== "/api/auth/login") {
        // Session expired or revoked: drop the token and let the auth
        // gate return to the login page.
        window.localStorage.removeItem("auth_token");
        window.localStorage.removeItem("auth_audience");
        window.dispatchEvent(new Event("auth-expired"));
      }
    // Preserve 4xx/5xx and network failures. The caller can display the real
    // failure rather than receiving unrelated demo data as a false success.
    return response;
  };
}

export const isDemoMode = demoMode;

/** End the local session: drop the login token and return to /login. */
export function signOut() {
  window.localStorage.removeItem("auth_token");
  window.localStorage.removeItem("auth_audience");
  window.localStorage.removeItem("auth_email");
  window.location.assign("/login");
}
