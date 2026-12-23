import { useCallback, useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, FileText, RefreshCw } from "lucide-react";
import { apiJson } from "@/lib/api";
import { isDemoMode } from "@/lib/demoApi";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type Check = { name: string; status: "passed" | "failed" | "skipped"; detail: string };

export function FeaturePreview() {
  const [checks, setChecks] = useState<Check[]>([]);
  const [busy, setBusy] = useState(false);

  const run = useCallback(async () => {
    setBusy(true);
    const results: Check[] = [];
    const readCollection = async (label: string, path: string) => {
      try {
        const result = await apiJson<unknown>(path);
        if (!Array.isArray(result)) throw new Error(`${path} did not return a JSON collection.`);
        results.push({ name: label, status: "passed", detail: `GET ${path} returned JSON (${result.length} rows).` });
      } catch (error) {
        results.push({ name: label, status: "failed", detail: error instanceof Error ? error.message : String(error) });
      }
    };
    try {
      const health = await apiJson<{ status: string }>("/api/health");
      results.push({ name: "Backend health", status: health.status === "ok" ? "passed" : "failed", detail: `GET /api/health returned status=${health.status}.` });
    } catch (error) {
      results.push({ name: "Backend health", status: "failed", detail: error instanceof Error ? error.message : String(error) });
    }
    for (const [label, path] of [
      ["Users", "/api/users"], ["Subscriptions", "/api/subscriptions"], ["Policies", "/api/policies"],
      ["Platforms (API-key parent)", "/api/platforms"], ["Ollama servers", "/api/ollama/servers"],
    ]) await readCollection(label, path);
    if (isDemoMode) {
      for (const label of ["Users CRUD", "Subscriptions CRUD", "Policies CRUD", "API keys CRUD", "Ollama servers CRUD"]) {
        results.push({ name: label, status: "skipped", detail: "VITE_DEMO_MODE uses in-memory fixtures; persistent database CRUD is not verified." });
      }
    } else {
      try {
        const result = await apiJson<{ ok: boolean; environment: string; checks: Array<{ name: string; status: string; detail: string }>; cleanup: string }>("/api/system/crud-smoke-check", {
          method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ checks: [] }),
        });
        for (const check of result.checks || []) results.push({ name: `${check.name} CRUD`, status: check.status === "passed" ? "passed" : "failed", detail: check.detail });
        results.push({ name: "Temporary data cleanup", status: result.cleanup?.startsWith("temporary records removed") ? "passed" : "failed", detail: result.cleanup || "Cleanup was not confirmed." });
      } catch (error) {
        results.push({ name: "Database CRUD probes", status: "failed", detail: error instanceof Error ? error.message : String(error) });
      }
    }
    setChecks(results);
    setBusy(false);
  }, []);

  useEffect(() => { void run(); }, [run]);

  return <div className="min-w-0 space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-4"><div><h1 className="text-3xl font-bold tracking-tight">Feature Preview</h1><p className="mt-1 text-muted-foreground">Live API reachability and persistent CRUD smoke checks.</p></div><Button onClick={() => void run()} disabled={busy}><RefreshCw className={`mr-2 h-4 w-4 ${busy ? "animate-spin" : ""}`} />{busy ? "Checking…" : "Run checks"}</Button></div>
    <Card><CardHeader><CardTitle>Feature/API health</CardTitle></CardHeader><CardContent className="space-y-3">{checks.map((item) => <div key={item.name} className="flex flex-wrap items-center gap-3 rounded border p-3"><Badge variant={item.status === "passed" ? "default" : item.status === "failed" ? "destructive" : "secondary"}>{item.status}</Badge>{item.status === "passed" ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : item.status === "failed" ? <AlertCircle className="h-4 w-4 text-destructive" /> : <FileText className="h-4 w-4 text-muted-foreground" />}<strong>{item.name}</strong><span className="text-sm text-muted-foreground">{item.detail}</span></div>)}</CardContent></Card>
  </div>;
}

export default FeaturePreview;
