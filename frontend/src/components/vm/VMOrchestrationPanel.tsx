import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function VMOrchestrationPanel() {
  const [template, setTemplate] = useState("ollama-golden-template");
  const [name, setName] = useState("ollama-demo-node");
  const [snapshot, setSnapshot] = useState("pre-change");
  const [message, setMessage] = useState("");
  const [backups, setBackups] = useState<string[]>([]);

  const request = async (url: string, body?: object) => {
    const response = await fetch(url, { method: body ? "POST" : "GET", headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
    const data = await response.json();
    if (!response.ok) throw new Error(data.detail || "Operation failed");
    return data;
  };

  const run = async (operation: () => Promise<unknown>) => {
    try { setMessage(JSON.stringify(await operation())); } catch (error) { setMessage(error instanceof Error ? error.message : "Operation failed"); }
  };

  return (
    <Card>
      <CardHeader><CardTitle>Libvirt orchestration</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div><Label htmlFor="vm-template">Golden template</Label><Input id="vm-template" value={template} onChange={(event) => setTemplate(event.target.value)} /></div>
          <div><Label htmlFor="vm-name">New VM name</Label><Input id="vm-name" value={name} onChange={(event) => setName(event.target.value)} /></div>
          <div className="flex items-end"><Button onClick={() => run(() => request("/api/vms/create", { template, name }))}>Clone &amp; start</Button></div>
        </div>
        <div className="flex flex-wrap gap-2">
          {(["start", "shutdown", "force-stop", "reboot"] as const).map((action) => <Button key={action} variant="outline" onClick={() => run(() => request(`/api/vms/${encodeURIComponent(name)}/power`, { action }))}>{action}</Button>)}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div><Label htmlFor="snapshot-name">Snapshot name</Label><Input id="snapshot-name" value={snapshot} onChange={(event) => setSnapshot(event.target.value)} /></div>
          <div className="flex items-end gap-2"><Button variant="outline" onClick={() => run(async () => { const data = await request(`/api/vms/${encodeURIComponent(name)}/backups`); setBackups(data.backups || []); return data; })}>List backups</Button><Button onClick={() => run(() => request(`/api/vms/${encodeURIComponent(name)}/backup`, { snapshot, description: "Console-created atomic snapshot" }))}>Create backup</Button></div>
          <div className="flex items-end"><Button variant="outline" onClick={() => run(() => request(`/api/vms/${encodeURIComponent(name)}/restore`, { snapshot }))}>Restore snapshot</Button></div>
        </div>
        <div className="text-sm text-muted-foreground">Backups: {backups.length ? backups.join(", ") : "none loaded"}</div>
        {message && <pre className="rounded bg-muted p-3 text-xs whitespace-pre-wrap break-all">{message}</pre>}
      </CardContent>
    </Card>
  );
}
