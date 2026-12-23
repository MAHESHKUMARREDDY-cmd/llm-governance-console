import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle, FileText, Plus, RefreshCw, ShieldCheck, Trash2 } from "lucide-react";
import { apiJson, apiRequest } from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

interface Policy {
  id: number;
  name: string;
  description: string | null;
  policy_type: string;
  rules: Record<string, unknown>;
  applies_to_platforms: string[] | null;
  applies_to_subscriptions: number[] | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

const emptyForm = { name: "", description: "", policy_type: "data_handling", rules: "{}" };

export function Policies() {
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState(emptyForm);
  const [showForm, setShowForm] = useState(false);

  const loadPolicies = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const rows = await apiJson<Policy[]>("/api/policies");
      if (!Array.isArray(rows)) throw new Error("Policies API returned an invalid response.");
      setPolicies(rows);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load policies.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadPolicies(); }, [loadPolicies]);

  const createPolicy = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      let rules: Record<string, unknown>;
      try { rules = JSON.parse(form.rules); } catch { throw new Error("Rules must be valid JSON."); }
      await apiJson<Policy>("/api/policies", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: form.name.trim(), description: form.description.trim() || null, policy_type: form.policy_type, rules }),
      });
      setForm(emptyForm);
      setShowForm(false);
      await loadPolicies();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to create policy.");
    } finally {
      setSaving(false);
    }
  };

  const togglePolicy = async (policy: Policy) => {
    setError("");
    try {
      await apiJson<Policy>(`/api/policies/${policy.id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_active: !policy.is_active }),
      });
      await loadPolicies();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to update policy.");
    }
  };

  const deletePolicy = async (policy: Policy) => {
    if (!window.confirm(`Delete policy “${policy.name}”?`)) return;
    setError("");
    try {
      await apiRequest(`/api/policies/${policy.id}`, { method: "DELETE" });
      await loadPolicies();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to delete policy.");
    }
  };

  return <div className="min-w-0 space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div><h1 className="text-3xl font-bold tracking-tight">Policies</h1><p className="mt-1 text-muted-foreground">Create, review, and activate governance policies persisted by the backend.</p></div>
      <div className="flex gap-2"><Button variant="outline" onClick={() => void loadPolicies()} disabled={loading}><RefreshCw className={`mr-2 h-4 w-4 ${loading ? "animate-spin" : ""}`} />Refresh</Button><Button onClick={() => setShowForm((v) => !v)}><Plus className="mr-2 h-4 w-4" />New policy</Button></div>
    </div>
    {error && <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
    {showForm && <Card><CardHeader><CardTitle>Create policy</CardTitle></CardHeader><CardContent><form onSubmit={createPolicy} className="grid gap-4 md:grid-cols-2">
      <label className="grid gap-2 text-sm">Name<Input required maxLength={200} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
      <label className="grid gap-2 text-sm">Type<Input required value={form.policy_type} onChange={(e) => setForm({ ...form, policy_type: e.target.value })} /></label>
      <label className="grid gap-2 text-sm md:col-span-2">Description<Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
      <label className="grid gap-2 text-sm md:col-span-2">Rules (JSON)<textarea required className="min-h-24 rounded-md border border-input bg-background p-3 font-mono text-sm" value={form.rules} onChange={(e) => setForm({ ...form, rules: e.target.value })} /></label>
      <div className="flex gap-2 md:col-span-2"><Button type="submit" disabled={saving}>{saving ? "Creating…" : "Create policy"}</Button><Button type="button" variant="outline" onClick={() => setShowForm(false)}>Cancel</Button></div>
    </form></CardContent></Card>}
    {loading ? <p className="py-12 text-center text-muted-foreground">Loading policies…</p> : policies.length ? <div className="grid min-w-0 gap-4">{policies.map((policy) => <Card key={policy.id} className="min-w-0"><CardHeader className="flex flex-wrap flex-row items-center justify-between gap-3"><div className="flex min-w-0 items-center gap-3"><div className="rounded-md border p-2">{policy.is_active ? <ShieldCheck className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}</div><div className="min-w-0"><CardTitle className="truncate text-base">{policy.name}</CardTitle><p className="text-sm text-muted-foreground">{policy.description || policy.policy_type}</p></div></div><div className="flex shrink-0 items-center gap-2"><Badge variant={policy.is_active ? "default" : "secondary"}>{policy.is_active ? "Active" : "Inactive"}</Badge><Button variant="outline" size="sm" onClick={() => void togglePolicy(policy)}>{policy.is_active ? "Deactivate" : "Activate"}</Button><Button variant="ghost" size="icon" aria-label={`Delete ${policy.name}`} onClick={() => void deletePolicy(policy)}><Trash2 className="h-4 w-4" /></Button></div></CardHeader><CardContent><p className="text-xs text-muted-foreground">Type: {policy.policy_type} · Updated {new Date(policy.updated_at).toLocaleString()}</p><pre className="mt-3 max-h-40 overflow-auto rounded bg-muted p-3 text-xs">{JSON.stringify(policy.rules, null, 2)}</pre></CardContent></Card>)}</div> : <Card><CardContent className="py-12 text-center"><FileText className="mx-auto mb-4 h-10 w-10 text-muted-foreground/50" /><p className="text-muted-foreground">No policies yet. Create one to populate the policy library.</p></CardContent></Card>}
  </div>;
}

export default Policies;
