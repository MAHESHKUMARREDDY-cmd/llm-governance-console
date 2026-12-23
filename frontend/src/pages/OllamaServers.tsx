import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  Server,
  Plus,
  RotateCcw,
  Edit,
  Trash2,
  Database,
  Wifi,
  WifiOff,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { apiJson, apiRequest } from "@/lib/api";

const API = "";

interface OllamaServer {
  id: number;
  name: string;
  url: string;
  description: string | null;
  is_active: boolean;
  gpu_info: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
}

interface OllamaModel {
  id: number;
  name: string;
  tag: string | null;
  size_bytes: number | null;
  parameter_size: string | null;
  quantization_level: string | null;
  status: string;
}

export function OllamaServers() {
  const [servers, setServers] = useState<OllamaServer[]>([]);
  const [models, setModels] = useState<Record<number, OllamaModel[]>>({});
  const [showDialog, setShowDialog] = useState(false);
  const [editingServer, setEditingServer] = useState<OllamaServer | null>(null);
  const [form, setForm] = useState({ name: "", url: "", description: "" });
  const [syncing, setSyncing] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const fetchServers = async () => {
    setLoading(true);
    try {
      const data = await apiJson<OllamaServer[]>("/api/ollama/servers");
      if (!Array.isArray(data)) throw new Error("Ollama servers API returned invalid data.");
      setServers(data);
      const modelEntries = await Promise.all(data.map(async (server) => [server.id, await apiJson<OllamaModel[]>(`/api/ollama/servers/${server.id}/models`)] as const));
      setModels(Object.fromEntries(modelEntries));
      setError("");
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to load Ollama servers."); }
    finally { setLoading(false); }
  };

  useEffect(() => { fetchServers(); }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true); setError("");
    try {
      const url = editingServer ? `/api/ollama/servers/${editingServer.id}` : `/api/ollama/servers`;
      const method = editingServer ? "PATCH" : "POST";
      await apiJson<OllamaServer>(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
      setShowDialog(false);
      setForm({ name: "", url: "", description: "" });
      setEditingServer(null);
      await fetchServers();
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to save server."); }
    finally { setSaving(false); }
  };

  const handleDelete = async (id: number) => {
    if (!confirm("Delete this server?")) return;
    setError("");
    try { await apiRequest(`/api/ollama/servers/${id}`, { method: "DELETE" }); await fetchServers(); }
    catch (e) { setError(e instanceof Error ? e.message : "Unable to delete server."); }
  };

  const handleSync = async (server: OllamaServer) => {
    setSyncing(server.id); setError("");
    try { await apiJson(`/api/ollama/servers/${server.id}/sync`, { method: "POST" }); await fetchServers(); }
    catch (e) { setError(e instanceof Error ? e.message : "Unable to sync server models."); }
    finally { setSyncing(null); }
  };

  const getStatusBadge = (active: boolean) => active ? "default" : "secondary";

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Ollama Servers</h1>
          <p className="text-muted-foreground mt-1">Manage self-hosted LLM servers and models</p>
        </div>
        <Dialog open={showDialog} onOpenChange={setShowDialog}>
          <DialogTrigger asChild>
            <Button onClick={() => { setEditingServer(null); setForm({ name: "", url: "", description: "" }); setShowDialog(true); }}>
              <Plus className="mr-2 h-4 w-4" />
              Add Server
            </Button>
          </DialogTrigger>
          <DialogContent className="w-[calc(100%-2rem)] max-w-lg">
            <DialogHeader>
              <DialogTitle>{editingServer ? "Edit Server" : "Add Ollama Server"}</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit}>
              <div className="grid grid-cols-1 gap-4 py-4">
                <div className="grid gap-2">
                  <label className="text-sm font-medium">Name</label>
                  <Input value={form.name} onChange={e => setForm({...form, name: e.target.value})} placeholder="Local Ollama" required />
                </div>
                <div className="grid gap-2">
                  <label className="text-sm font-medium">URL</label>
                  <Input value={form.url} onChange={e => setForm({...form, url: e.target.value})} placeholder="http://localhost:11434" required />
                </div>
                <div className="grid gap-2">
                  <label className="text-sm font-medium">Description</label>
                  <Input value={form.description} onChange={e => setForm({...form, description: e.target.value})} placeholder="Optional description" />
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" type="button" onClick={() => { setShowDialog(false); setForm({ name: "", url: "", description: "" }); }}>Cancel</Button>
                <Button type="submit">{editingServer ? "Save" : "Add"}</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {error && <p role="alert" className="rounded border border-destructive/30 p-3 text-sm text-destructive">{error}</p>}
      {loading ? <p className="py-12 text-center text-muted-foreground">Loading Ollama servers…</p> : <div className="grid gap-6">
        {servers.map(server => (
          <Card key={server.id}>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>{server.name}</CardTitle>
                <p className="text-sm text-muted-foreground">{server.url}</p>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant={getStatusBadge(server.is_active)}>
                  {server.is_active ? (
                    <>
                      <Wifi className="mr-1 h-3 w-3" />
                      Online
                    </>
                  ) : (
                    <>
                      <WifiOff className="mr-1 h-3 w-3" />
                      Offline
                    </>
                  )}
                </Badge>
                <Button variant="ghost" size="icon" onClick={() => handleSync(server)} disabled={syncing === server.id} title="Sync Models">
                  <RotateCcw className={cn("h-4 w-4", syncing === server.id && "animate-spin")} />
                </Button>
                <Button variant="ghost" size="icon" onClick={() => { setEditingServer(server); setForm(server); setShowDialog(true); }} title="Edit">
                  <Edit className="h-4 w-4" />
                </Button>
                <Button variant="ghost" size="icon" onClick={() => handleDelete(server.id)} title="Delete" className="text-red-600 hover:text-red-700">
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4 md:grid-cols-3">
                <div>
                  <p className="text-sm text-muted-foreground">Models Synced</p>
                  <p className="text-2xl font-bold">{models[server.id]?.length || 0}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">GPU Info</p>
                  <p className="text-sm font-mono">{server.gpu_info ? JSON.stringify(server.gpu_info) : "Not available"}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Created</p>
                  <p className="text-sm">{new Date(server.created_at).toLocaleDateString()}</p>
                </div>
              </div>

              <div className="mt-4">
                <h4 className="font-medium mb-2">Models</h4>
                {models[server.id]?.length ? (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Name</TableHead>
                        <TableHead>Tag</TableHead>
                        <TableHead>Size</TableHead>
                        <TableHead>Parameters</TableHead>
                        <TableHead>Quantization</TableHead>
                        <TableHead>Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {models[server.id].map(model => (
                        <TableRow key={model.id}>
                          <TableCell>{model.name}</TableCell>
                          <TableCell>{model.tag || "latest"}</TableCell>
                          <TableCell>{model.size_bytes ? `${(model.size_bytes / 1e9).toFixed(2)} GB` : "—"}</TableCell>
                          <TableCell>{model.parameter_size || "—"}</TableCell>
                          <TableCell>{model.quantization_level || "—"}</TableCell>
                          <TableCell>
                            <Badge variant={getStatusBadge(model.status === "available")}>
                              {model.status}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                ) : (
                  <p className="text-muted-foreground">No models synced yet. Click "Sync Models" to fetch.</p>
                )}
              </div>
            </CardContent>
          </Card>
        ))}

        {!servers.length && (
          <Card>
            <CardContent className="text-center py-12">
              <Server className="h-12 w-12 text-muted-foreground/50 mx-auto mb-4" />
              <p className="text-muted-foreground mb-4">No Ollama servers configured</p>
              <Button onClick={() => { setEditingServer(null); setForm({ name: "", url: "", description: "" }); setShowDialog(true); }}>
                <Plus className="mr-2 h-4 w-4" />
                Add Your First Server
              </Button>
            </CardContent>
          </Card>
        )}
      </div>}
    </div>
  );
}
