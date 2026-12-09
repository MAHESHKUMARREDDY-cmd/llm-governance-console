import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  Plus,
  Trash2,
  Key,
  KeyRound,
  Shield,
  Clock,
} from "lucide-react";

const API = "";

interface Platform {
  id: number;
  account_name: string;
  platform: string;
  is_active: boolean;
}

interface APIKey {
  id: number;
  name: string;
  key_prefix: string;
  scopes: string[];
  rate_limit: number | null;
  expires_at: string | null;
  is_active: boolean;
  created_at: string;
}

export function APIKeys() {
  const [platforms, setPlatforms] = useState<Platform[]>([]);
  const [selectedPlatform, setSelectedPlatform] = useState<number | null>(null);
  const [keys, setKeys] = useState<APIKey[]>([]);
  const [showDialog, setShowDialog] = useState(false);
  const [form, setForm] = useState({
    name: "", secret: "", key_prefix: "", description: "", scopes: "", rate_limit: "", expires_at: ""
  });

  useEffect(() => {
    fetch(`/api/platforms`).then(r => r.json()).then(setPlatforms);
  }, []);

  const fetchKeys = async () => {
    if (!selectedPlatform) return;
    const res = await fetch(`/api/platforms/${selectedPlatform}/api-keys`);
    setKeys(await res.json());
  };

  useEffect(() => { fetchKeys(); }, [selectedPlatform]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await fetch(`/api/platforms/${selectedPlatform}/api-keys`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        scopes: form.scopes.split(",").map(s => s.trim()).filter(Boolean),
        rate_limit: form.rate_limit ? Number(form.rate_limit) : null
      })
    });
    setShowDialog(false);
    setForm({ name: "", secret: "", key_prefix: "", description: "", scopes: "", rate_limit: "", expires_at: "" });
    fetchKeys();
  };

  const handleDelete = async (id: number) => {
    if (!confirm("Delete this API key?")) return;
    await fetch(`/api/platforms/${selectedPlatform}/api-keys/${id}`, { method: "DELETE" });
    fetchKeys();
  };

  const getStatusBadge = (active: boolean) => active ? "default" : "secondary";

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">API Keys</h1>
          <p className="text-muted-foreground mt-1">Secrets are encrypted at rest and never returned after creation.</p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-4">
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle>Platforms</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {platforms.map(p => (
              <Button
                key={p.id}
                variant={selectedPlatform === p.id ? "default" : "outline"}
                className="w-full justify-start"
                onClick={() => setSelectedPlatform(p.id)}
              >
                <div className="flex items-center justify-between w-full">
                  <div>
                    <p className="font-medium">{p.account_name}</p>
                    <p className="text-xs text-muted-foreground">{p.platform}</p>
                  </div>
                  <Badge variant={getStatusBadge(p.is_active)}>
                    {p.is_active ? "Active" : "Inactive"}
                  </Badge>
                </div>
              </Button>
            ))}
            {!platforms.length && <p className="text-muted-foreground text-center py-4">No platforms</p>}
          </CardContent>
        </Card>

        <Card className="lg:col-span-3">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>
              API Keys {selectedPlatform && `for ${platforms.find(p => p.id === selectedPlatform)?.account_name}`}
            </CardTitle>
            {selectedPlatform && (
              <Dialog open={showDialog} onOpenChange={setShowDialog}>
                <DialogTrigger asChild>
                  <Button>
                    <Plus className="mr-2 h-4 w-4" />
                    Add Key
                  </Button>
                </DialogTrigger>
                <DialogContent className="sm:max-w-[600px]">
                  <DialogHeader>
                    <DialogTitle>Add API Key</DialogTitle>
                  </DialogHeader>
                  <form onSubmit={handleSubmit}>
                    <div className="grid gap-4 py-4">
                      <div className="grid gap-2">
                        <label className="text-sm font-medium">Name</label>
                        <Input value={form.name} onChange={e => setForm({...form, name: e.target.value})} placeholder="Production Key" required />
                      </div>
                      <div className="grid gap-2">
                        <label className="text-sm font-medium">Secret</label>
                        <Input type="password" value={form.secret} onChange={e => setForm({...form, secret: e.target.value})} placeholder="Paste secret once; it will be encrypted" required minLength={8} />
                      </div>
                      <div className="grid gap-2">
                        <label className="text-sm font-medium">Key Prefix (first 12+ chars)</label>
                        <Input value={form.key_prefix} onChange={e => setForm({...form, key_prefix: e.target.value})} placeholder="Auto-derived when blank" />
                      </div>
                      <div className="grid gap-2">
                        <label className="text-sm font-medium">Description</label>
                        <Input value={form.description} onChange={e => setForm({...form, description: e.target.value})} placeholder="Used for production chatbot" />
                      </div>
                      <div className="grid gap-2">
                        <label className="text-sm font-medium">Scopes (comma-separated)</label>
                        <Input value={form.scopes} onChange={e => setForm({...form, scopes: e.target.value})} placeholder="chat, embeddings, completions" />
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        <div className="grid gap-2">
                          <label className="text-sm font-medium">Rate Limit (req/min)</label>
                          <Input type="number" value={form.rate_limit} onChange={e => setForm({...form, rate_limit: e.target.value})} placeholder="1000" />
                        </div>
                        <div className="grid gap-2">
                          <label className="text-sm font-medium">Expires At</label>
                          <Input type="datetime-local" value={form.expires_at} onChange={e => setForm({...form, expires_at: e.target.value})} />
                        </div>
                      </div>
                    </div>
                    <DialogFooter>
                      <Button variant="outline" type="button" onClick={() => { setShowDialog(false); setForm({ name: "", secret: "", key_prefix: "", description: "", scopes: "", rate_limit: "", expires_at: "" }); }}>Cancel</Button>
                      <Button type="submit">Add</Button>
                    </DialogFooter>
                  </form>
                </DialogContent>
              </Dialog>
            )}
          </CardHeader>
          <CardContent>
            {keys.length > 0 ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Prefix</TableHead>
                    <TableHead>Scopes</TableHead>
                    <TableHead>Rate Limit</TableHead>
                    <TableHead>Expires</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {keys.map(key => (
                    <TableRow key={key.id}>
                      <TableCell className="font-medium">{key.name}</TableCell>
                      <TableCell><code>{key.key_prefix}••••</code></TableCell>
                      <TableCell>{key.scopes?.join(", ") || "—"}</TableCell>
                      <TableCell>{key.rate_limit ? key.rate_limit.toLocaleString() : "Unlimited"}</TableCell>
                      <TableCell>{key.expires_at ? new Date(key.expires_at).toLocaleDateString() : "Never"}</TableCell>
                      <TableCell><Badge variant={getStatusBadge(key.is_active)}>{key.is_active ? "Active" : "Inactive"}</Badge></TableCell>
                      <TableCell>
                        <Button variant="ghost" size="icon" onClick={() => handleDelete(key.id)} title="Delete" className="text-red-600 hover:text-red-700">
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <div className="text-center py-8">
                <Key className="h-12 w-12 text-muted-foreground/50 mx-auto mb-4" />
                <p className="text-muted-foreground mb-4">Select a platform to view API keys</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {!selectedPlatform && (
        <Card>
          <CardContent className="text-center py-12">
            <KeyRound className="h-12 w-12 text-muted-foreground/50 mx-auto mb-4" />
            <p className="text-muted-foreground mb-4">Select a platform from the left to manage API keys</p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
