import { useEffect, useState } from "react";
import { Building2, LockKeyhole, Shield, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { signOut } from "@/lib/demoApi";

/**
 * Standalone partner-facing shell (route: /partner).
 *
 * This page intentionally lives OUTSIDE the internal DashboardLayout: no
 * internal navigation, no internal API calls. It only talks to /api/partner/*
 * endpoints, where the tenant context is resolved server-side from the
 * caller's active membership — a tenant_id in the URL is only a selector
 * that gets validated, never the source of authority.
 */
type TenantSummary = {
  tenant_id: number;
  name: string;
  slug: string;
  status: string;
  your_role: string;
  your_permissions: string[];
  member_count: number;
};

const FALLBACK_TENANTS: TenantSummary[] = [
  { tenant_id: 1, name: "Northstar Analytics", slug: "northstar", status: "active", your_role: "tenant_owner", your_permissions: ["tenant.read", "tenant.settings.manage", "tenant.members.manage", "tenant.inventory.read", "tenant.operate", "tenant.usage.read", "tenant.api_key.request", "tenant.audit.read"], member_count: 8 },
  { tenant_id: 2, name: "Atlas Research Group", slug: "atlas", status: "active", your_role: "tenant_admin", your_permissions: ["tenant.read", "tenant.settings.manage", "tenant.members.manage", "tenant.inventory.read", "tenant.usage.read", "tenant.api_key.request", "tenant.audit.read"], member_count: 5 },
];

export function PartnerConsole() {
  // Sample tenants are shown ONLY in the public demo build. A real sign-in
  // starts empty and populates from verified memberships; an account with
  // no memberships sees an explicit empty state, never invented tenants.
  const demoMode = import.meta.env.VITE_DEMO_MODE === "true";
  const authGateEnabled = import.meta.env.VITE_AUTH_ENABLED !== "false";
  const [tenants, setTenants] = useState<TenantSummary[]>(demoMode ? FALLBACK_TENANTS : []);
  const [selectedId, setSelectedId] = useState<number>(demoMode ? FALLBACK_TENANTS[0].tenant_id : 0);
  const [live, setLive] = useState(false);

  useEffect(() => {
    fetch("/api/partner/me/tenants")
      .then((r) => (r.ok ? r.json() : null))
      .then(async (rows) => {
        if (!Array.isArray(rows) || !rows.length) return;
        const summaries = await Promise.all(
          rows.map((row: { tenant_id: number }) =>
            fetch(`/api/partner/tenants/${row.tenant_id}/summary`)
              .then((r) => (r.ok ? r.json() : null))
              .catch(() => null),
          ),
        );
        const valid = summaries.filter(Boolean) as TenantSummary[];
        if (valid.length) {
          setTenants(valid);
          setSelectedId(valid[0].tenant_id);
          setLive(true);
        }
      })
      .catch(() => undefined);
  }, []);

  const selected = tenants.find((t) => t.tenant_id === selectedId) ?? tenants[0];

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6 pb-10">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="rounded-lg bg-violet-100 p-2 text-violet-800"><Building2 className="h-5 w-5" /></span>
            <h1 className="text-3xl font-bold tracking-tight">Partner Console</h1>
            <Badge variant="outline" className={live ? "border-emerald-300 bg-emerald-50 text-emerald-800" : "border-amber-300 bg-amber-50 text-amber-800"}>
              {live ? "Partner audience · membership enforced" : demoMode ? "Demo data" : "No live membership"}
            </Badge>
          </div>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            External partner workspace. Access is bound to your verified tenant membership
            server-side; internal governance data, other tenants, and secret values are never reachable from here.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <a href="/dashboard" className="inline-flex items-center gap-2 rounded-md border px-3 py-2 text-xs text-muted-foreground hover:bg-muted">
            <LockKeyhole className="h-3.5 w-3.5" /> Internal console (separate sign-in)
          </a>
          {authGateEnabled && (
            <button
              type="button"
              onClick={signOut}
              className="inline-flex items-center gap-2 rounded-md border px-3 py-2 text-xs font-medium hover:bg-muted"
            >
              Sign out
            </button>
          )}
        </div>
      </header>

      <div className="grid gap-5 lg:grid-cols-[320px_1fr]">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg"><Users className="h-5 w-5 text-primary" /> Your tenants</CardTitle>
            <p className="text-sm text-muted-foreground">Only tenants where you hold an active membership are listed.</p>
          </CardHeader>
          <CardContent className="space-y-2">
            {tenants.map((tenant) => (
              <button
                key={tenant.tenant_id}
                onClick={() => setSelectedId(tenant.tenant_id)}
                className={`w-full rounded-lg border p-3 text-left transition-colors ${tenant.tenant_id === selected?.tenant_id ? "border-primary bg-primary/5" : "hover:bg-muted/60"}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">{tenant.name}</span>
                  <Badge variant={tenant.status === "active" ? "secondary" : "outline"}>{tenant.status}</Badge>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{tenant.slug} · {tenant.your_role.replace(/_/g, " ")}</p>
              </button>
            ))}
            {!tenants.length && (
              <div className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
                <p className="font-medium text-foreground">No active tenant memberships</p>
                <p className="mt-1">
                  This account is not a member of any partner tenant yet. Ask an internal administrator to
                  invite your email address, then{" "}
                  <a href="/login" className="font-medium text-primary underline">sign in with your partner account</a>.
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        {selected && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg"><Shield className="h-5 w-5 text-primary" /> {selected.name}</CardTitle>
              <p className="text-sm text-muted-foreground">
                Role <strong>{selected.your_role.replace(/_/g, " ")}</strong> · {selected.member_count} active member(s)
              </p>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <p className="mb-2 text-sm font-medium">Permissions granted by this tenant membership</p>
                <div className="flex flex-wrap gap-1.5">
                  {selected.your_permissions.map((permission) => (
                    <Badge key={permission} variant="outline" className="font-mono text-[11px]">{permission}</Badge>
                  ))}
                </div>
              </div>
              <div className="flex items-start gap-3 rounded-lg border border-violet-200 bg-violet-50 p-4 text-sm text-violet-950">
                <LockKeyhole className="mt-0.5 h-5 w-5 shrink-0" />
                <p>
                  <strong>Tenant boundary:</strong> every request re-checks your active membership and executes
                  tenant-scoped queries only. Switching tenants creates a new audited context; there is no path
                  from this console to internal users, global policies, or another tenant&apos;s records.
                </p>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
