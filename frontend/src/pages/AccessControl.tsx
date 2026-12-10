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
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
  const [me, setMe] = useState<{ subject: string; tier: string | null; permissions: string[] } | null>(null);
  const [liveTenants, setLiveTenants] = useState<Array<{ tenant_id: number; name: string; your_role: string; status: string }>>([]);

  useEffect(() => {
    fetch("/api/access-control/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => { if (data?.subject) setMe(data); })
      .catch(() => undefined);
    fetch("/api/partner/me/tenants")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => { if (Array.isArray(data) && data.length) setLiveTenants(data); })
      .catch(() => undefined);
  }, []);

  const tenantRows = liveTenants.length
    ? liveTenants.map((t) => ({ name: t.name, members: 0, role: t.your_role, status: t.status === "active" ? "Active" : t.status }))
    : partnerTenants;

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
                  <Badge variant="outline" className="ml-auto">{liveTenants.length ? "Live memberships" : "Sample data"}</Badge>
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
      </Tabs>
    </div>
  );
}
