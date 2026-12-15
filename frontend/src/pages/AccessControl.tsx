import { useEffect, useState } from "react";
import {
  ArrowRight,
  Building2,
  Check,
  KeyRound,
  LockKeyhole,
  Network,
  Server,
  Shield,
  ShieldAlert,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const internalRoles = [
  {
    tier: "TIER 1",
    name: "Global Admin",
    detail: "Root configuration, organization lifecycle, and emergency recovery.",
    scope: "Global",
    color: "border-rose-200 bg-rose-50 text-rose-800",
  },
  {
    tier: "TIER 2",
    name: "Super Admin",
    detail: "Organizational governance, policy, users, and financial oversight.",
    scope: "Assigned organizations",
    color: "border-violet-200 bg-violet-50 text-violet-800",
  },
  {
    tier: "TIER 3",
    name: "System Admin",
    detail: "Infrastructure, service health, backups, and technical operations.",
    scope: "Assigned environments",
    color: "border-sky-200 bg-sky-50 text-sky-800",
  },
  {
    tier: "DELEGATED",
    name: "Standard Admin",
    detail: "Operational management for explicitly assigned modules or resources.",
    scope: "Module / resource",
    color: "border-amber-200 bg-amber-50 text-amber-800",
  },
  {
    tier: "BASE",
    name: "Standard User",
    detail: "Routine access to approved inventory, reports, and own assignments.",
    scope: "Own records",
    color: "border-emerald-200 bg-emerald-50 text-emerald-800",
  },
];

const permissionRows = [
  ["Global security & identity provider", "Full", "—", "Status only", "—", "—"],
  ["Identity and role administration", "All", "Org-scoped", "—", "Delegated", "—"],
  ["Infrastructure & VM operations", "All", "Read", "Environment", "Resource", "Read"],
  ["Governance policies", "All", "Org-scoped", "Read", "Scoped", "Effective only"],
  ["Subscriptions & assignments", "All", "Org-scoped", "—", "Scoped", "Own"],
  ["Usage, budget & audit reports", "All", "Org-scoped", "Technical", "Scoped", "Own / published"],
];

const partnerTenants = [
  { name: "Northstar Analytics", members: 8, role: "Tenant Owner", status: "Active" },
  { name: "Atlas Research Group", members: 5, role: "Tenant Admin", status: "Active" },
  { name: "Meridian AI Services", members: 3, role: "Tenant Analyst", status: "Provisioning" },
];

const partnerRoles = [
  { name: "Tenant Owner", access: "Tenant settings, member administration, and approved requests." },
  { name: "Tenant Admin", access: "Delegated member and tenant configuration management." },
  { name: "Tenant Operator", access: "Allowlisted operational tasks; no governance administration." },
  { name: "Tenant Analyst", access: "Tenant-scoped usage, cost, and audit summaries." },
  { name: "Tenant Viewer", access: "Read-only access to approved tenant inventory and summaries." },
];

function Metric({ label, value, icon: Icon }: { label: string; value: string; icon: typeof Shield }) {
  return (
    <Card>
      <CardContent className="flex items-center justify-between p-5">
        <div>
          <p className="text-sm text-muted-foreground">{label}</p>
          <p className="mt-1 text-2xl font-semibold">{value}</p>
        </div>
        <span className="rounded-lg bg-primary/10 p-3 text-primary"><Icon className="h-5 w-5" /></span>
      </CardContent>
    </Card>
  );
}

function AccessLevel({ value }: { value: string }) {
  if (value === "—") return <span className="text-muted-foreground">—</span>;
  return <span className="inline-flex items-center gap-1 text-xs font-medium text-foreground"><Check className="h-3.5 w-3.5 text-emerald-600" />{value}</span>;
}

export function AccessControl() {
  const isDemo = import.meta.env.VITE_DEMO_MODE === "true";
  const [me, setMe] = useState<{ subject: string; tier: string | null; permissions: string[] } | null>(null);
  const [tenants, setTenants] = useState<Array<{ id: number; name: string; slug: string; status: string; created_at?: string }>>([]);
  const [assignments, setAssignments] = useState<Array<{ id: number; subject: string; tier: string; scope_type: string; is_active: boolean; granted_by: string }>>([]);
  const [users, setUsers] = useState<Array<{ id: number; email: string; name?: string }>>([]);
  const [tenantName, setTenantName] = useState("");
  const [tenantSlug, setTenantSlug] = useState("");
  const [tenantMsg, setTenantMsg] = useState("");
  const [memberForm, setMemberForm] = useState({ tenantId: "", subject: "", role: "tenant_admin" });
  const [memberMsg, setMemberMsg] = useState("");
  const [grantForm, setGrantForm] = useState({ subject: "", tier: "standard_admin" });
  const [grantMsg, setGrantMsg] = useState("");
  const [resetForm, setResetForm] = useState({ email: "", password: "" });
  const [resetMsg, setResetMsg] = useState("");
  const [resetOk, setResetOk] = useState(false);
  const [resetConfirm, setResetConfirm] = useState(false);

  const apiError = async (response: Response, fallback: string) => {
    const body = await response.json().catch(() => null);
    return typeof body?.detail === "string" ? body.detail : fallback;
  };

  const refreshTenants = async () => {
    const response = await fetch("/api/access-control/tenants").catch(() => null);
    if (response?.ok) setTenants(await response.json());
  };

  const refreshAssignments = async () => {
    const response = await fetch("/api/access-control/role-assignments").catch(() => null);
    if (response?.ok) setAssignments(await response.json());
  };

  const refreshUsers = async () => {
    const response = await fetch("/api/users").catch(() => null);
    if (response?.ok) setUsers(await response.json());
  };

  useEffect(() => {
    fetch("/api/access-control/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => { if (data?.subject) setMe(data); })
      .catch(() => undefined);
    refreshTenants().catch(() => undefined);
    refreshAssignments().catch(() => undefined);
    refreshUsers().catch(() => undefined);
  }, []);

  const canManageTenants = !!me && me.permissions.includes("tenant.manage");
  const canGrant = !!me && me.permissions.includes("access.grant");
  const canResetPassword = !!me && me.permissions.includes("identity.manage");

  const handleCreateTenant = async (event: React.FormEvent) => {
    event.preventDefault();
    setTenantMsg("");
    const response = await fetch("/api/access-control/tenants", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: tenantName.trim(), slug: tenantSlug.trim() || null }),
    }).catch(() => null);
    if (!response) { setTenantMsg("Could not reach the API."); return; }
    if (!response.ok) { setTenantMsg(await apiError(response, "Could not create tenant.")); return; }
    setTenantMsg("Tenant created.");
    setTenantName(""); setTenantSlug("");
    await refreshTenants();
  };

  const handleAddMember = async (event: React.FormEvent) => {
    event.preventDefault();
    setMemberMsg("");
    if (!memberForm.tenantId) { setMemberMsg("Select a tenant first."); return; }
    const response = await fetch(`/api/access-control/tenants/${memberForm.tenantId}/members`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subject: memberForm.subject.trim(), partner_role: memberForm.role }),
    }).catch(() => null);
    if (!response) { setMemberMsg("Could not reach the API."); return; }
    if (!response.ok) { setMemberMsg(await apiError(response, "Could not add member.")); return; }
    setMemberMsg(`Member ${memberForm.subject.trim()} added as ${memberForm.role.replace(/_/g, " ")}. They can now sign in via the Partner workspace.`);
    setMemberForm({ tenantId: memberForm.tenantId, subject: "", role: "tenant_admin" });
  };

  const handleGrantRole = async (event: React.FormEvent) => {
    event.preventDefault();
    setGrantMsg("");
    const response = await fetch("/api/access-control/role-assignments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subject: grantForm.subject.trim(), tier: grantForm.tier }),
    }).catch(() => null);
    if (!response) { setGrantMsg("Could not reach the API."); return; }
    if (!response.ok) { setGrantMsg(await apiError(response, "Could not grant role.")); return; }
    setGrantMsg(`Granted ${grantForm.tier} to ${grantForm.subject.trim()}. It applies at their next sign-in.`);
    setGrantForm({ subject: "", tier: "standard_admin" });
    await refreshAssignments();
  };

  // Step 1: the form only asks for confirmation. Nothing changes yet.
  const handleResetPassword = (event: React.FormEvent) => {
    event.preventDefault();
    setResetMsg("");
    setResetOk(false);
    setResetConfirm(true);
  };

  // Step 2: only the confirmed action sends the request.
  const confirmResetPassword = async () => {
    setResetConfirm(false);
    const response = await fetch("/api/users/reset-password-by-email", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: resetForm.email.trim(), password: resetForm.password }),
    }).catch(() => null);
    if (!response) { setResetMsg("Could not reach the API."); return; }
    const body = await response.json().catch(() => null);
    if (!response.ok) {
      const detail = body?.detail;
      setResetMsg(typeof detail === "string" ? detail : Array.isArray(detail) && detail[0]?.msg ? String(detail[0].msg) : "Could not reset the password.");
      return;
    }
    setResetOk(true);
    setResetMsg(`Temporary password set for ${body?.email ?? resetForm.email.trim()}. The user must change it at next sign-in; existing sessions end.`);
    setResetForm({ email: "", password: "" });
  };

  const handleRevokeRole = async (assignmentId: number) => {
    setGrantMsg("");
    const response = await fetch(`/api/access-control/role-assignments/${assignmentId}`, { method: "DELETE" }).catch(() => null);
    if (!response?.ok) { setGrantMsg(response ? await apiError(response, "Could not revoke role.") : "Could not reach the API."); return; }
    setGrantMsg("Role assignment revoked.");
    await refreshAssignments();
  };

  const tenantRows = tenants.length
    ? tenants.map((t) => ({ name: t.name, members: "—" as string | number, role: "—", status: t.status === "active" ? "Active" : t.status }))
    : isDemo ? partnerTenants : [];

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-3xl font-bold tracking-tight">Access &amp; Roles</h1>
            {me ? (
              <Badge variant="outline" className="border-emerald-300 bg-emerald-50 text-emerald-800">Enforced by API</Badge>
            ) : (
              <Badge variant="outline" className="border-amber-300 bg-amber-50 text-amber-800">Design preview</Badge>
            )}
          </div>
          <p className="mt-1 text-muted-foreground">Internal administrative access and isolated partner workspaces</p>
        </div>
        {me ? (
          <div className="inline-flex max-w-md items-center gap-2 self-start rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
            <Shield className="h-4 w-4 shrink-0" />
            <span>Signed in as <strong>{me.subject}</strong> · tier <strong>{me.tier ?? me.subject}</strong> · {me.permissions.length} permissions enforced server-side.</span>
          </div>
        ) : (
          <div className="inline-flex items-center gap-2 self-start rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span>Preview only — roles are not yet enforced by the API.</span>
          </div>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Internal role tiers" value="5" icon={Shield} />
        <Metric label="Partner tenant roles" value="5" icon={Users} />
        <Metric label="Tenant boundary" value="Isolated" icon={LockKeyhole} />
        <Metric label="Sign-in direction" value="OIDC-ready" icon={KeyRound} />
      </div>

      <Tabs defaultValue="internal" className="space-y-5">
        <TabsList className="h-auto flex-wrap justify-start">
          <TabsTrigger value="internal">Internal access</TabsTrigger>
          <TabsTrigger value="partners">Partner console</TabsTrigger>
          <TabsTrigger value="tenants">Tenant admin</TabsTrigger>
        </TabsList>

        <TabsContent value="internal" className="space-y-5">
          <div className="grid gap-5 xl:grid-cols-[0.9fr_1.1fr]">
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Shield className="h-5 w-5 text-primary" />
                  <CardTitle className="text-lg">Administrative hierarchy</CardTitle>
                </div>
                <p className="text-sm text-muted-foreground">Role grants are constrained by organization, module, and resource scope.</p>
              </CardHeader>
              <CardContent className="space-y-3">
                {internalRoles.map((role) => (
                  <div key={role.name} className="flex gap-3 rounded-lg border p-3">
                    <span className={`mt-0.5 h-fit rounded border px-2 py-1 text-[10px] font-bold tracking-wide ${role.color}`}>{role.tier}</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-semibold">{role.name}</p>
                        <span className="text-xs text-muted-foreground">{role.scope}</span>
                      </div>
                      <p className="mt-1 text-sm text-muted-foreground">{role.detail}</p>
                    </div>
                  </div>
                ))}
                <div className="flex items-start gap-2 rounded-md bg-muted/60 p-3 text-xs text-muted-foreground">
                  <LockKeyhole className="mt-0.5 h-4 w-4 shrink-0" />
                  <p>No self-escalation. Technical administration does not automatically grant business or identity administration.</p>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Permission overview</CardTitle>
                <p className="text-sm text-muted-foreground">Illustrative access levels; every API request must enforce permission and scope.</p>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[690px] text-left text-xs">
                    <thead>
                      <tr className="border-b text-muted-foreground">
                        <th className="pb-3 pr-3 font-medium">System action</th>
                        {["Global", "Super", "System", "Std Admin", "Std User"].map((heading) => <th key={heading} className="px-2 pb-3 font-medium">{heading}</th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {permissionRows.map(([action, ...levels]) => (
                        <tr key={action} className="border-b last:border-0">
                          <td className="py-3 pr-3 font-medium">{action}</td>
                          {levels.map((level, index) => <td key={`${action}-${index}`} className="px-2 py-3"><AccessLevel value={level} /></td>)}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Role assignments</CardTitle>
              <p className="text-sm text-muted-foreground">Server-side tier grants by account email. A grant applies at the user&apos;s next sign-in and overrides their profile role; grants and revocations are audited.</p>
            </CardHeader>
            <CardContent className="space-y-4">
              {canGrant ? (
                <form onSubmit={handleGrantRole} className="flex flex-wrap items-end gap-2">
                  <div className="grid gap-1">
                    <label className="text-xs font-medium" htmlFor="grant-subject">Account email</label>
                    {users.length > 0 ? (
                      <Select value={grantForm.subject} onValueChange={(v) => setGrantForm({ ...grantForm, subject: v })}>
                        <SelectTrigger id="grant-subject" className="w-56"><SelectValue placeholder="Select a user" /></SelectTrigger>
                        <SelectContent>
                          {users.map((u) => (
                            <SelectItem key={u.id} value={u.email}>{u.email}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <Input id="grant-subject" type="email" value={grantForm.subject} onChange={(e) => setGrantForm({ ...grantForm, subject: e.target.value })} placeholder="user@company.com" required className="w-56" />
                    )}
                  </div>
                  <div className="grid gap-1">
                    <label className="text-xs font-medium">Tier</label>
                    <Select value={grantForm.tier} onValueChange={(v) => setGrantForm({ ...grantForm, tier: v })}>
                      <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="global_admin">Global Admin</SelectItem>
                        <SelectItem value="super_admin">Super Admin</SelectItem>
                        <SelectItem value="system_admin">System Admin</SelectItem>
                        <SelectItem value="standard_admin">Standard Admin</SelectItem>
                        <SelectItem value="standard_user">Standard User</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <Button type="submit">Grant role</Button>
                </form>
              ) : (
                <p className="text-sm text-muted-foreground">Your account does not hold the access.grant permission, so grants are read-only here.</p>
              )}
              {grantMsg && <p className="text-sm text-muted-foreground" role="status">{grantMsg}</p>}
              {canResetPassword && (
                <div className="rounded-lg border bg-muted/40 p-3">
                  <p className="text-sm font-medium">Reset a user password</p>
                  <p className="mt-1 text-xs text-muted-foreground">Sets a temporary password for the account email. The user must change it at next sign-in and existing sessions end.</p>
                  <form onSubmit={handleResetPassword} className="mt-3 flex flex-wrap items-end gap-2">
                    <div className="grid gap-1">
                      <label className="text-xs font-medium" htmlFor="reset-email">Account email</label>
                      <Input id="reset-email" type="email" autoComplete="off" value={resetForm.email} onChange={(e) => { setResetConfirm(false); setResetForm({ ...resetForm, email: e.target.value }); }} placeholder="user@company.com" required className="w-56" />
                    </div>
                    <div className="grid gap-1">
                      <label className="text-xs font-medium" htmlFor="reset-new-password">Temporary password</label>
                      <Input id="reset-new-password" type="password" autoComplete="new-password" value={resetForm.password} onChange={(e) => { setResetConfirm(false); setResetForm({ ...resetForm, password: e.target.value }); }} required minLength={12} className="w-56" />
                    </div>
                    <Button type="submit" variant="outline">Reset password</Button>
                  </form>
                  <p className="mt-2 text-xs text-muted-foreground">Use 12 or more characters with upper case, lower case, a digit and a symbol.</p>
                  {resetConfirm && (
                    <div className="mt-3 rounded-md border border-amber-300 bg-amber-50 p-3 text-amber-950" role="alertdialog">
                      <p className="text-sm">Reset the password for <strong>{resetForm.email.trim()}</strong>? This forces a password change at next sign-in and ends the user&apos;s current sessions.</p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        <Button type="button" size="sm" onClick={confirmResetPassword}>Yes, reset password</Button>
                        <Button type="button" size="sm" variant="outline" onClick={() => setResetConfirm(false)}>Cancel</Button>
                      </div>
                    </div>
                  )}
                  {resetMsg && <p className={`mt-2 text-sm ${resetOk ? "text-emerald-700" : "text-red-600"}`} role="status">{resetMsg}</p>}
                </div>
              )}
              {assignments.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[560px] text-left text-sm">
                    <thead>
                      <tr className="border-b text-muted-foreground">
                        <th className="pb-2 pr-3 font-medium">Subject</th>
                        <th className="pb-2 pr-3 font-medium">Tier</th>
                        <th className="pb-2 pr-3 font-medium">Scope</th>
                        <th className="pb-2 pr-3 font-medium">Granted by</th>
                        <th className="pb-2 font-medium">State</th>
                      </tr>
                    </thead>
                    <tbody>
                      {assignments.map((assignment) => (
                        <tr key={assignment.id} className="border-b last:border-0">
                          <td className="py-3 pr-3 font-medium">{assignment.subject}</td>
                          <td className="py-3 pr-3">{assignment.tier}</td>
                          <td className="py-3 pr-3">{assignment.scope_type}</td>
                          <td className="py-3 pr-3">{assignment.granted_by}</td>
                          <td className="py-3">
                            <div className="flex flex-wrap items-center gap-2">
                              {assignment.is_active && canGrant ? (
                                <Button variant="outline" size="sm" onClick={() => handleRevokeRole(assignment.id)}>Revoke</Button>
                              ) : (
                                <Badge variant={assignment.is_active ? "secondary" : "outline"}>{assignment.is_active ? "Active" : "Revoked"}</Badge>
                              )}
                              {canResetPassword && users.some((u) => u.email.toLowerCase() === assignment.subject.toLowerCase()) && (
                                <Button variant="ghost" size="sm" onClick={() => { setResetMsg(""); setResetOk(false); setResetConfirm(false); setResetForm({ email: assignment.subject, password: "" }); }}>Reset password</Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No explicit role assignments yet — sign-in tiers currently come from user profile roles.</p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <KeyRound className="h-5 w-5 text-primary" />
                <CardTitle className="text-lg">Internal sign-in flow</CardTitle>
              </div>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4 md:grid-cols-4">
                {[
                  ["1", "Enterprise SSO", "OIDC sign-in with MFA and conditional access."],
                  ["2", "Resolve identity", "Match immutable IdP subject to an active account."],
                  ["3", "Load scoped roles", "Resolve server-side grants; do not trust UI claims."],
                  ["4", "Authorize each action", "Check permission, resource scope, and approval."],
                ].map(([step, title, detail], index) => (
                  <div key={step} className="relative rounded-lg border p-4">
                    <span className="mb-3 inline-flex h-7 w-7 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">{step}</span>
                    <p className="font-medium">{title}</p>
                    <p className="mt-1 text-sm text-muted-foreground">{detail}</p>
                    {index < 3 && <ArrowRight className="absolute -right-3 top-1/2 z-10 hidden h-5 w-5 -translate-y-1/2 rounded-full bg-background text-muted-foreground md:block" />}
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="partners" className="space-y-5">
          <div className="flex justify-end">
            <a href="/partner" className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90">
              <Building2 className="h-4 w-4" /> Open Partner Console
            </a>
          </div>
          <Card className="overflow-hidden">
            <CardContent className="grid gap-5 p-5 md:grid-cols-[1fr_auto_1fr] md:items-center md:p-6">
              <div className="flex gap-3">
                <span className="rounded-lg bg-sky-100 p-3 text-sky-800"><Network className="h-5 w-5" /></span>
                <div>
                  <p className="font-semibold">Internal Governance Platform</p>
                  <p className="mt-1 text-sm text-muted-foreground">Internal OIDC audience · global controls · governance data</p>
                </div>
              </div>
              <div className="flex items-center justify-center gap-2 text-xs font-medium text-muted-foreground">
                <span className="h-px w-8 bg-border" />
                <LockKeyhole className="h-4 w-4" />
                <span>No shared admin session</span>
                <span className="h-px w-8 bg-border" />
              </div>
              <div className="flex gap-3">
                <span className="rounded-lg bg-violet-100 p-3 text-violet-800"><Building2 className="h-5 w-5" /></span>
                <div>
                  <p className="font-semibold">Partner Tenant Console</p>
                  <p className="mt-1 text-sm text-muted-foreground">Separate API audience · verified membership · tenant-filtered data</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <div className="grid gap-5 xl:grid-cols-[1.15fr_0.85fr]">
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Building2 className="h-5 w-5 text-primary" />
                  <CardTitle className="text-lg">Partner tenants</CardTitle>
                  <Badge variant="outline" className="ml-auto">{tenants.length ? "Live tenants" : isDemo ? "Sample data" : "No tenants yet"}</Badge>
                </div>
                <p className="text-sm text-muted-foreground">Illustrative tenant directory; each row represents a strictly isolated workspace.</p>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[560px] text-left text-sm">
                    <thead>
                      <tr className="border-b text-xs text-muted-foreground">
                        <th className="pb-3 font-medium">Tenant</th>
                        <th className="pb-3 font-medium">Members</th>
                        <th className="pb-3 font-medium">Your role</th>
                        <th className="pb-3 font-medium">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {tenantRows.map((tenant) => (
                        <tr key={tenant.name} className="border-b last:border-0">
                          <td className="py-4 font-medium">{tenant.name}</td>
                          <td className="py-4">{tenant.members}</td>
                          <td className="py-4">{tenant.role}</td>
                          <td className="py-4"><Badge variant={tenant.status === "Active" ? "secondary" : "outline"}>{tenant.status}</Badge></td>
                        </tr>
                      ))}
                      {!tenantRows.length && (
                        <tr><td colSpan={4} className="py-4 text-muted-foreground">No partner tenants yet. Create one in the Tenant admin tab.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Users className="h-5 w-5 text-primary" />
                  <CardTitle className="text-lg">Partner roles</CardTitle>
                </div>
                <p className="text-sm text-muted-foreground">Tenant membership is required for every partner permission.</p>
              </CardHeader>
              <CardContent className="space-y-3">
                {partnerRoles.map((role) => (
                  <div key={role.name} className="flex items-start gap-3">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <div>
                      <p className="text-sm font-medium">{role.name}</p>
                      <p className="text-xs text-muted-foreground">{role.access}</p>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Server className="h-5 w-5 text-primary" />
                <CardTitle className="text-lg">Partner sign-in &amp; isolation controls</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="grid gap-4 md:grid-cols-3">
              {[
                ["Verified invitation", "Single-use, expiring invite binds the user to a tenant."],
                ["Separate partner identity", "Partner OIDC audience, origin, API, and session boundary."],
                ["Tenant-bound requests", "Membership is rechecked server-side; DB queries are tenant-scoped."],
              ].map(([title, detail]) => (
                <div key={title} className="rounded-lg border p-4">
                  <p className="font-medium">{title}</p>
                  <p className="mt-1 text-sm text-muted-foreground">{detail}</p>
                </div>
              ))}
              <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-amber-950 md:col-span-3">
                <LockKeyhole className="mt-0.5 h-5 w-5 shrink-0" />
                <p className="text-sm"><strong>Isolation rule:</strong> partner roles cannot access internal users, global policies, credentials, or another tenant's records. Secret values are never displayed.</p>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="tenants" className="space-y-5">
          <div className="grid gap-5 xl:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Create partner tenant</CardTitle>
                <p className="text-sm text-muted-foreground">A tenant is an isolated partner workspace. Creating one does not grant anyone access — add members next.</p>
              </CardHeader>
              <CardContent>
                {canManageTenants ? (
                  <form onSubmit={handleCreateTenant} className="space-y-3">
                    <div className="grid gap-1">
                      <label className="text-xs font-medium" htmlFor="tenant-name">Tenant name</label>
                      <Input id="tenant-name" value={tenantName} onChange={(e) => setTenantName(e.target.value)} placeholder="Northstar Analytics" required />
                    </div>
                    <div className="grid gap-1">
                      <label className="text-xs font-medium" htmlFor="tenant-slug">Slug (optional)</label>
                      <Input id="tenant-slug" value={tenantSlug} onChange={(e) => setTenantSlug(e.target.value)} placeholder="northstar" />
                    </div>
                    <Button type="submit">Create tenant</Button>
                    {tenantMsg && <p className="text-sm text-muted-foreground" role="status">{tenantMsg}</p>}
                  </form>
                ) : (
                  <p className="text-sm text-muted-foreground">Your account does not hold the tenant.manage permission.</p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Add tenant member</CardTitle>
                <p className="text-sm text-muted-foreground">The subject must match the partner user&apos;s sign-in email exactly. Members can immediately sign in via the Partner workspace.</p>
              </CardHeader>
              <CardContent>
                {canManageTenants ? (
                  <form onSubmit={handleAddMember} className="space-y-3">
                    <div className="grid gap-1">
                      <label className="text-xs font-medium">Tenant</label>
                      <Select value={memberForm.tenantId || undefined} onValueChange={(v) => setMemberForm({ ...memberForm, tenantId: v })}>
                        <SelectTrigger><SelectValue placeholder="Select tenant" /></SelectTrigger>
                        <SelectContent>
                          {tenants.map((tenant) => (
                            <SelectItem key={tenant.id} value={String(tenant.id)}>{tenant.name} ({tenant.slug})</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="grid gap-1">
                      <label className="text-xs font-medium" htmlFor="member-subject">Member email</label>
                      <Input id="member-subject" type="email" value={memberForm.subject} onChange={(e) => setMemberForm({ ...memberForm, subject: e.target.value })} placeholder="partner@vendor.com" required />
                    </div>
                    <div className="grid gap-1">
                      <label className="text-xs font-medium">Partner role</label>
                      <Select value={memberForm.role} onValueChange={(v) => setMemberForm({ ...memberForm, role: v })}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="tenant_owner">Tenant Owner</SelectItem>
                          <SelectItem value="tenant_admin">Tenant Admin</SelectItem>
                          <SelectItem value="tenant_operator">Tenant Operator</SelectItem>
                          <SelectItem value="tenant_analyst">Tenant Analyst</SelectItem>
                          <SelectItem value="tenant_viewer">Tenant Viewer</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <Button type="submit">Add member</Button>
                    {memberMsg && <p className="text-sm text-muted-foreground" role="status">{memberMsg}</p>}
                  </form>
                ) : (
                  <p className="text-sm text-muted-foreground">Your account does not hold the tenant.manage permission.</p>
                )}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Partner tenants</CardTitle>
              <p className="text-sm text-muted-foreground">Live tenant directory managed through the internal access-control API.</p>
            </CardHeader>
            <CardContent>
              {tenants.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[560px] text-left text-sm">
                    <thead>
                      <tr className="border-b text-muted-foreground">
                        <th className="pb-2 pr-3 font-medium">Tenant</th>
                        <th className="pb-2 pr-3 font-medium">Slug</th>
                        <th className="pb-2 pr-3 font-medium">Status</th>
                        <th className="pb-2 font-medium">Created</th>
                      </tr>
                    </thead>
                    <tbody>
                      {tenants.map((tenant) => (
                        <tr key={tenant.id} className="border-b last:border-0">
                          <td className="py-3 pr-3 font-medium">{tenant.name}</td>
                          <td className="py-3 pr-3">{tenant.slug}</td>
                          <td className="py-3 pr-3"><Badge variant={tenant.status === "active" ? "secondary" : "outline"}>{tenant.status}</Badge></td>
                          <td className="py-3">{tenant.created_at ? new Date(tenant.created_at).toLocaleDateString() : "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No partner tenants yet. Create the first tenant above — existing seeded tenants appear here after sign-in as an administrator.</p>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
