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
  Cloud,
  Cpu,
  Globe,
} from "lucide-react";

const API = "";

const PLATFORM_OPTIONS = [
  { value: "ollama", label: "Ollama (Self-hosted)" },
  { value: "azure_openai", label: "Azure OpenAI" },
  { value: "microsoft_365_copilot", label: "Microsoft 365 Copilot" },
  { value: "openai", label: "OpenAI" },
  { value: "anthropic", label: "Anthropic" },
  { value: "google_vertex", label: "Google Vertex AI" },
  { value: "aws_bedrock", label: "AWS Bedrock" },
  { value: "huggingface", label: "Hugging Face" },
  { value: "custom", label: "Custom" },
];

interface Platform {
  id: number;
  platform: string;
  account_name: string;
  endpoint_url: string | null;
  region: string | null;
  is_active: boolean;
  created_at: string;
}

export function Platforms() {
  const [platforms, setPlatforms] = useState<Platform[]>([]);
  const [showDialog, setShowDialog] = useState(false);
  const [editing, setEditing] = useState<Platform | null>(null);
  const [form, setForm] = useState({ platform: "", account_name: "", endpoint_url: "", region: "" });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const loadPlatforms = useCallback(async () => {
    try {
      const rows = await apiJson<Platform[]>("/api/platforms");
      if (!Array.isArray(rows)) throw new Error("Platforms API returned invalid data.");
      setPlatforms(rows); setError("");
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to load platforms."); }
  }, []);

  useEffect(() => { void loadPlatforms(); }, [loadPlatforms]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true); setError("");
    try {
      const url = editing ? `/api/platforms/${editing.id}` : `/api/platforms`;
      const method = editing ? "PATCH" : "POST";
      await apiJson<Platform>(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
      setShowDialog(false);
      setForm({ platform: "", account_name: "", endpoint_url: "", region: "" });
      setEditing(null);
      await loadPlatforms();
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to save platform."); }
    finally { setSaving(false); }
  };

  const handleDelete = async (id: number) => {
    if (!confirm("Delete this platform?")) return;
    setError("");
    try { await apiRequest(`/api/platforms/${id}`, { method: "DELETE" }); await loadPlatforms(); }
    catch (e) { setError(e instanceof Error ? e.message : "Unable to delete platform."); }
  };

  const getStatusBadge = (active: boolean) => active ? "default" : "secondary";
  const getPlatformIcon = (platform: string) => {
    if (platform.includes("azure") || platform.includes("microsoft")) return <Cloud className="h-4 w-4 text-blue-600" />;
    if (platform === "ollama") return <Cpu className="h-4 w-4 text-orange-600" />;
    return <Globe className="h-4 w-4 text-gray-600" />;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">LLM Platforms</h1>
          <p className="text-muted-foreground mt-1">Configure paid and self-hosted LLM platforms</p>
        </div>
        <Dialog open={showDialog} onOpenChange={setShowDialog}>
          <DialogTrigger asChild>
            <Button onClick={() => { setEditing(null); setForm({ platform: "", account_name: "", endpoint_url: "", region: "" }); setShowDialog(true); }}>
              <Plus className="mr-2 h-4 w-4" />
              Add Platform
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{editing ? "Edit Platform" : "Add Platform"}</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit}>
              <div className="grid gap-4 py-4">
                <div className="grid gap-2">
                  <label className="text-sm font-medium">Platform</label>
                  <Select value={form.platform} onValueChange={v => setForm({...form, platform: v})}>
                    <SelectTrigger><SelectValue placeholder="Select platform" /></SelectTrigger>
                    <SelectContent>
                      {PLATFORM_OPTIONS.map(p => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-2">
                  <label className="text-sm font-medium">Account Name</label>
                  <Input value={form.account_name} onChange={e => setForm({...form, account_name: e.target.value})} placeholder="My Azure Account" required />
                </div>
                <div className="grid gap-2">
                  <label className="text-sm font-medium">Endpoint URL</label>
                  <Input value={form.endpoint_url} onChange={e => setForm({...form, endpoint_url: e.target.value})} placeholder="https://my-resource.openai.azure.com" />
                </div>
                <div className="grid gap-2">
                  <label className="text-sm font-medium">Region</label>
                  <Input value={form.region} onChange={e => setForm({...form, region: e.target.value})} placeholder="eastus" />
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" type="button" onClick={() => { setShowDialog(false); setForm({ platform: "", account_name: "", endpoint_url: "", region: "" }); }}>Cancel</Button>
                <Button type="submit" disabled={saving}>{saving ? "Saving…" : editing ? "Save" : "Add"}</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {error && <p role="alert" className="rounded border border-destructive/30 p-3 text-sm text-destructive">{error}</p>}
      <div className="grid gap-6">
        {platforms.map(p => (
          <Card key={p.id}>
            <CardHeader className="flex flex-row items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-blue-100 rounded-lg">{getPlatformIcon(p.platform)}</div>
                <div>
                  <CardTitle>{p.account_name}</CardTitle>
                  <p className="text-sm text-muted-foreground">{PLATFORM_OPTIONS.find(opt => opt.value === p.platform)?.label || p.platform}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant={getStatusBadge(p.is_active)}>
                  {p.is_active ? "Active" : "Inactive"}
                </Badge>
                <Button variant="ghost" size="icon" onClick={() => { setEditing(p); setForm(p); setShowDialog(true); }} title="Edit">
                  <Edit className="h-4 w-4" />
                </Button>
                <Button variant="ghost" size="icon" onClick={() => handleDelete(p.id)} title="Delete" className="text-red-600 hover:text-red-700">
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4 md:grid-cols-3">
                {p.endpoint_url && (
                  <div>
                    <p className="text-sm text-muted-foreground">Endpoint</p>
                    <p className="text-sm font-mono">{p.endpoint_url}</p>
                  </div>
                )}
                {p.region && (
                  <div>
                    <p className="text-sm text-muted-foreground">Region</p>
                    <p className="text-sm">{p.region}</p>
                  </div>
                )}
                <div>
                  <p className="text-sm text-muted-foreground">Created</p>
                  <p className="text-sm">{new Date(p.created_at).toLocaleDateString()}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}

        {!platforms.length && (
          <Card>
            <CardContent className="text-center py-12">
              <Cloud className="h-12 w-12 text-muted-foreground/50 mx-auto mb-4" />
              <p className="text-muted-foreground mb-4">No platforms configured</p>
              <Button onClick={() => { setEditing(null); setForm({ platform: "", account_name: "", endpoint_url: "", region: "" }); setShowDialog(true); }}>
                <Plus className="mr-2 h-4 w-4" />
                Add Your First Platform
              </Button>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}