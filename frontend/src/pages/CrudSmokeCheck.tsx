import { useState } from "react";
import { apiJson, apiRequest } from "@/lib/api";
import { isDemoMode } from "@/lib/demoApi";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface CheckResult { name: string; status: "passed" | "failed" | "skipped"; detail: string }

export function CrudSmokeCheck() {
  const [running, setRunning] = useState(false);
  const [results, setResults] = useState<CheckResult[]>([]);
  const [error, setError] = useState("");

  const runChecks = async () => {
    setRunning(true);
    setError("");
    const next: CheckResult[] = [];
    const record = (name: string, status: CheckResult["status"], detail: string) => next.push({ name, status, detail });
    const checkCrud = async (name: string, collection: string, payload: object, cleanup: (created: any) => Promise<void>) => {
      let created: any;
      try {
        const rows = await apiJson<unknown>(collection);
        if (!Array.isArray(rows)) throw new Error(`${collection} should return an array`);
        created = await apiJson<any>(collection, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
        if (!created?.id) throw new Error(`${collection} POST did not return a record id`);
        let afterCreate: any[];
        if (name === "Ollama Servers") afterCreate = await apiJson<any[]>(collection);
        else if (name === "Policies") afterCreate = await apiJson<any[]>(collection);
        else if (name === "Users" || name === "Subscriptions") afterCreate = await apiJson<any[]>(collection);
        else throw new Error(`Unsupported collection smoke test: ${collection}`);
        if (!Array.isArray(afterCreate) || !afterCreate.some((row) => row.id === created.id)) throw new Error(`${collection} GET did not return the newly created row`);
        const patchBody = name === "Users"
          ? { email: created.email, name: `${created.name} updated`, department: created.department, role: created.role }
          : name === "Subscriptions"
            ? { ...payload, product: `${payload.product} updated` }
            : name === "Ollama Servers"
              ? { description: "Temporary CRUD smoke check updated" }
              : { description: `${(payload as any).description} updated` };
        const patchUrl = name === "Ollama Servers" ? `${collection}/${created.id}` : `${collection}/${created.id}`;
        const updated = await apiJson<any>(patchUrl, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patchBody) });
        if (updated.id !== created.id) throw new Error(`${collection} PATCH returned the wrong record`);
        await cleanup(created);
        record(name, "passed", name === "Users" ? "GET, POST, PATCH and DELETE succeeded; the temporary user was soft-deactivated." : "GET, POST, PATCH and DELETE succeeded; temporary record removed.");
      } catch (e) {
        if (created?.id) {
          try { await cleanup(created); } catch { /* preserve the first error; the API response describes cleanup failure only if it was first */ }
        }
        record(name, "failed", e instanceof Error ? e.message : String(e));
      }
    };

    try {
      const health = await apiJson<{ status: string }>("/api/health");
      if (health.status !== "ok") throw new Error("Backend health endpoint did not report ok");
      record("Backend", "passed", "GET /api/health returned status=ok.");
      if (isDemoMode) {
        for (const name of ["Users", "Subscriptions", "Policies", "API Keys", "Ollama Servers"]) record(name, "skipped", "Demo mode is an isolated in-memory fixture; no database CRUD was attempted.");
        setResults(next);
        return;
      } else {
        const suffix = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
        await checkCrud("Users", "/api/users", { email: `smoke-${suffix}@example.test`, name: `Smoke ${suffix}`, role: "standard_user" }, (created) => apiRequest(`/api/users/${created.id}`, { method: "DELETE" }).then(() => undefined));
        const platform = await apiJson<any>("/api/platforms", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ platform: "custom", account_name: `Smoke ${suffix}` }) });
        if (!platform?.id) throw new Error("Unable to create temporary platform for related CRUD checks");
        try {
          await checkCrud("Subscriptions", "/api/subscriptions", { platform_id: platform.id, product: `Smoke ${suffix}`, tier: "test", seats_entitled: 1, seats_active: 0, monthly_cost: 0, currency: "USD", billing_cycle: "monthly" }, (created) => apiRequest(`/api/subscriptions/${created.id}`, { method: "DELETE" }).then(() => undefined));
          const keyName = `Smoke ${suffix}`;
          let apiKey: any;
          try {
            apiKey = await apiJson<any>(`/api/platforms/${platform.id}/api-keys`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: keyName, secret: `smoke-${suffix}-secret`, scopes: ["smoke"] }) });
            const listedKeys = await apiJson<any[]>(`/api/platforms/${platform.id}/api-keys`);
            if (!listedKeys.some((item) => item.id === apiKey.id)) throw new Error("API keys GET did not return the created key");
            const changed = await apiJson<any>(`/api/platforms/${platform.id}/api-keys/${apiKey.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ description: "smoke updated" }) });
            if (changed.id !== apiKey.id) throw new Error("API key PATCH returned the wrong record");
            await apiRequest(`/api/platforms/${platform.id}/api-keys/${apiKey.id}`, { method: "DELETE" });
            record("API Keys", "passed", "GET, POST, PATCH and DELETE succeeded; temporary key removed.");
          } catch (e) {
            if (apiKey?.id) try { await apiRequest(`/api/platforms/${platform.id}/api-keys/${apiKey.id}`, { method: "DELETE" }); } catch { /* retain original failure */ }
            record("API Keys", "failed", e instanceof Error ? e.message : String(e));
          }
          const policy = await apiJson<any>("/api/policies", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: `Smoke ${suffix}`, description: "Temporary smoke check", policy_type: "smoke", rules: { enabled: true } }) });
          try {
            const listedPolicies = await apiJson<any[]>("/api/policies");
            if (!listedPolicies.some((item) => item.id === policy.id)) throw new Error("Policies GET did not return the created policy");
            const changed = await apiJson<any>(`/api/policies/${policy.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ description: "Temporary smoke check updated" }) });
            if (changed.id !== policy.id) throw new Error("Policy PATCH returned the wrong record");
            await apiRequest(`/api/policies/${policy.id}`, { method: "DELETE" });
            record("Policies", "passed", "GET, POST, PATCH and DELETE succeeded; temporary policy removed.");
          } catch (e) {
            try { await apiRequest(`/api/policies/${policy.id}`, { method: "DELETE" }); } catch { /* retain original failure */ }
            record("Policies", "failed", e instanceof Error ? e.message : String(e));
          }
          await checkCrud("Ollama Servers", "/api/ollama/servers", { name: `Smoke ${suffix}`, url: `http://127.0.0.1:${22000 + (Date.now() % 10000)}`, description: "Temporary CRUD smoke check" }, (created) => apiRequest(`/api/ollama/servers/${created.id}`, { method: "DELETE" }).then(() => undefined));
        } finally {
          try { await apiRequest(`/api/platforms/${platform.id}`, { method: "DELETE" }); } catch { /* platform may be retained if relations prevent safe deletion */ }
        }
      }
      // Results are kept in this view only. No smoke-check record is persisted.
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setResults(next);
      setRunning(false);
    }
  };

  return <div className="space-y-6">
    <div><h1 className="text-3xl font-bold tracking-tight">CRUD smoke checks</h1><p className="mt-1 text-muted-foreground">Exercises the live API with temporary records, then deletes them. Demo mode is reported separately and does not validate the database.</p></div>
    {error && <p role="alert" className="rounded border border-destructive/30 p-3 text-sm text-destructive">{error}</p>}
    <Card><CardHeader className="flex flex-row items-center justify-between gap-4"><CardTitle>API check results</CardTitle><Button onClick={runChecks} disabled={running}>{running ? "Running…" : "Run checks"}</Button></CardHeader><CardContent className="space-y-3">{results.length ? results.map((result) => <div key={result.name} className="flex flex-wrap items-center gap-3 rounded border p-3"><Badge variant={result.status === "passed" ? "default" : result.status === "failed" ? "destructive" : "secondary"}>{result.status}</Badge><strong>{result.name}</strong><span className="text-sm text-muted-foreground">{result.detail}</span></div>) : <p className="text-sm text-muted-foreground">Run to verify backend routes and persistence.</p>}</CardContent></Card>
  </div>;
}
