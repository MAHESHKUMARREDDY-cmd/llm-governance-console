import { useCallback, useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { apiJson, apiRequest } from "@/lib/api";
import {
  Plus,
  Edit,
  Trash2,
  DollarSign,
  Users,
  Calendar,
} from "lucide-react";

const API = "";

interface Platform {
  id: number;
  account_name: string;
  platform: string;
}

interface Subscription {
  id: number;
  platform_id: number;
  product: string;
  tier: string;
  seats_entitled: number;
  seats_active: number;
  monthly_cost: number;
  currency: string;
  renewal_date: string | null;
  billing_cycle: string;
  status: string;
  notes: string | null;
  created_at: string;
}

export function Subscriptions() {
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [platforms, setPlatforms] = useState<Platform[]>([]);
  const [showDialog, setShowDialog] = useState(false);
  const [editing, setEditing] = useState<Subscription | null>(null);
  const [form, setForm] = useState({
    platform_id: "", product: "", tier: "",
    seats_entitled: 0, seats_active: 0, monthly_cost: 0,
    currency: "USD", renewal_date: "", billing_cycle: "monthly", notes: ""
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [subs, availablePlatforms] = await Promise.all([
        apiJson<Subscription[]>("/api/subscriptions"), apiJson<Platform[]>("/api/platforms"),
      ]);
      if (!Array.isArray(subs) || !Array.isArray(availablePlatforms)) throw new Error("Subscriptions API returned invalid data.");
      setSubscriptions(subs); setPlatforms(availablePlatforms); setError("");
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to load subscriptions."); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { void loadData(); }, [loadData]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const data = {
      ...form,
      platform_id: Number(form.platform_id),
      seats_entitled: Number(form.seats_entitled),
      seats_active: Number(form.seats_active),
      monthly_cost: Number(form.monthly_cost)
    };
    setSaving(true); setError("");
    try {
      const url = editing ? `/api/subscriptions/${editing.id}` : `/api/subscriptions`;
      const method = editing ? "PATCH" : "POST";
      await apiJson<Subscription>(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
      setShowDialog(false);
      setForm({ platform_id: "", product: "", tier: "", seats_entitled: 0, seats_active: 0, monthly_cost: 0, currency: "USD", renewal_date: "", billing_cycle: "monthly", notes: "" });
      setEditing(null);
      await loadData();
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to save subscription."); }
    finally { setSaving(false); }
  };

  const handleDelete = async (id: number) => {
    if (!confirm("Delete this subscription?")) return;
    setError("");
    try { await apiRequest(`/api/subscriptions/${id}`, { method: "DELETE" }); await loadData(); }
    catch (e) { setError(e instanceof Error ? e.message : "Unable to delete subscription."); }
  };

  const getStatusBadge = (status: string) => {
    const variants: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
      active: "default",
      expired: "destructive",
      pending_renewal: "secondary",
      cancelled: "outline",
    };
    return variants[status] || "outline";
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Subscriptions</h1>
          <p className="text-muted-foreground mt-1">Track paid LLM subscriptions and license utilization</p>
        </div>
        <Dialog open={showDialog} onOpenChange={setShowDialog}>
          <DialogTrigger asChild>
            <Button onClick={() => { setEditing(null); setForm({ platform_id: "", product: "", tier: "", seats_entitled: 0, seats_active: 0, monthly_cost: 0, currency: "USD", renewal_date: "", billing_cycle: "monthly", notes: "" }); setShowDialog(true); }}>
              <Plus className="mr-2 h-4 w-4" />
              Add Subscription
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[700px]">
            <DialogHeader>
              <DialogTitle>{editing ? "Edit Subscription" : "Add Subscription"}</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit}>
              <div className="grid gap-4 py-4">
                <div className="grid gap-2 sm:grid-cols-2">
                  <div className="grid gap-2">
                    <label className="text-sm font-medium">Platform</label>
                    <Select value={form.platform_id} onValueChange={v => setForm({...form, platform_id: v})}>
                      <SelectTrigger><SelectValue placeholder="Select platform" /></SelectTrigger>
                      <SelectContent>
                        {platforms.map(p => <SelectItem key={p.id} value={p.id.toString()}>{p.account_name} ({p.platform})</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid gap-2">
                    <label className="text-sm font-medium">Product</label>
                    <Input value={form.product} onChange={e => setForm({...form, product: e.target.value})} placeholder="Azure OpenAI GPT-4" required />
                  </div>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <div className="grid gap-2">
                    <label className="text-sm font-medium">Tier</label>
                    <Input value={form.tier} onChange={e => setForm({...form, tier: e.target.value})} placeholder="Standard" required />
                  </div>
                  <div className="grid gap-2">
                    <label className="text-sm font-medium">Billing Cycle</label>
                    <Select value={form.billing_cycle} onValueChange={v => setForm({...form, billing_cycle: v})}>
                      <SelectTrigger><SelectValue placeholder="Monthly" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="monthly">Monthly</SelectItem>
                        <SelectItem value="annual">Annual</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="grid gap-2 sm:grid-cols-3">
                  <div className="grid gap-2">
                    <label className="text-sm font-medium">Seats Entitled</label>
                    <Input type="number" value={form.seats_entitled} onChange={e => setForm({...form, seats_entitled: e.target.value})} placeholder="100" />
                  </div>
                  <div className="grid gap-2">
                    <label className="text-sm font-medium">Seats Active</label>
                    <Input type="number" value={form.seats_active} onChange={e => setForm({...form, seats_active: e.target.value})} placeholder="72" />
                  </div>
                  <div className="grid gap-2">
                    <label className="text-sm font-medium">Monthly Cost</label>
                    <Input type="number" step="0.01" value={form.monthly_cost} onChange={e => setForm({...form, monthly_cost: e.target.value})} placeholder="3000" />
                  </div>
                </div>
                <div className="grid gap-2 sm:grid-cols-3">
                  <div className="grid gap-2">
                    <label className="text-sm font-medium">Currency</label>
                    <Input value={form.currency} onChange={e => setForm({...form, currency: e.target.value})} placeholder="USD" />
                  </div>
                  <div className="grid gap-2">
                    <label className="text-sm font-medium">Renewal Date</label>
                    <Input type="date" value={form.renewal_date} onChange={e => setForm({...form, renewal_date: e.target.value})} />
                  </div>
                </div>
                <div className="grid gap-2">
                  <label className="text-sm font-medium">Notes</label>
                  <textarea className="min-h-[80px] resize-y" value={form.notes} onChange={e => setForm({...form, notes: e.target.value})} placeholder="Contract details, notes..." />
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" type="button" onClick={() => { setShowDialog(false); setForm({ platform_id: "", product: "", tier: "", seats_entitled: 0, seats_active: 0, monthly_cost: 0, currency: "USD", renewal_date: "", billing_cycle: "monthly", notes: "" }); }}>Cancel</Button>
                <Button type="submit" disabled={saving}>{saving ? "Saving…" : editing ? "Save" : "Add"}</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {error && <p className="rounded border border-destructive/30 p-3 text-sm text-destructive" role="alert">{error}</p>}
      {loading ? <p className="py-12 text-center text-muted-foreground">Loading subscriptions…</p> : <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Product</TableHead>
              <TableHead>Platform</TableHead>
              <TableHead>Tier</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Seats</TableHead>
              <TableHead>Utilization</TableHead>
              <TableHead>Monthly Cost</TableHead>
              <TableHead>Renewal</TableHead>
              <TableHead>Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {subscriptions.map(sub => {
              const platform = platforms.find(p => p.id === sub.platform_id);
              const activeSeats = Math.max(0, sub.seats_active);
              const utilization = sub.seats_entitled ? Math.round((activeSeats / sub.seats_entitled) * 100) : 0;
              return (
                <TableRow key={sub.id}>
                  <TableCell className="font-medium">{sub.product}</TableCell>
                  <TableCell>{platform?.account_name || "Unknown"}</TableCell>
                  <TableCell>{sub.tier}</TableCell>
                  <TableCell><Badge variant={getStatusBadge(sub.status)}>{sub.status}</Badge></TableCell>
                  <TableCell>{activeSeats} / {sub.seats_entitled}</TableCell>
                  <TableCell>{utilization}%</TableCell>
                  <TableCell>${sub.monthly_cost.toLocaleString()}</TableCell>
                  <TableCell>{sub.renewal_date || "—"}</TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <Button variant="ghost" size="icon" onClick={() => { setEditing(sub); setForm({...sub, renewal_date: sub.renewal_date || ""}); setShowDialog(true); }} title="Edit">
                        <Edit className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="icon" onClick={() => handleDelete(sub.id)} title="Delete" className="text-red-600 hover:text-red-700">
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>}

      {!loading && !subscriptions.length && (
        <Card className="mt-4">
          <CardContent className="text-center py-12">
            <DollarSign className="h-12 w-12 text-muted-foreground/50 mx-auto mb-4" />
            <p className="text-muted-foreground mb-4">No subscriptions configured</p>
            <Button onClick={() => { setEditing(null); setForm({ platform_id: "", product: "", tier: "", seats_entitled: 0, seats_active: 0, monthly_cost: 0, currency: "USD", renewal_date: "", billing_cycle: "monthly", notes: "" }); setShowDialog(true); }}>
              <Plus className="mr-2 h-4 w-4" />
              Add Your First Subscription
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
