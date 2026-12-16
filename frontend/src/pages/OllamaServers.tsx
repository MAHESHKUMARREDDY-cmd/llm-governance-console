import { useEffect, useRef, useState } from "react";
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
  Play,
  Pause,
  ZoomIn,
  ZoomOut,
  Camera,
  Loader2,
  AlertTriangle,
  Box,
  Check
} from "lucide-react";
import { cn } from "@/lib/utils";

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

// 3D server model card. The model file is served from this app's own static
// assets (frontend/public/models) — nothing leaves the browser. Replace the
// file at that path, or point SERVER_MODEL_SRC at your own .glb path.
const SERVER_MODEL_SRC = "/models/server-rack.glb";
const MODEL_VIEWER_SCRIPT =
  "https://ajax.googleapis.com/ajax/libs/model-viewer/3.5.0/model-viewer.min.js";

declare global {
  namespace JSX {
    interface IntrinsicElements {
      "model-viewer": React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>, HTMLElement> & {
        src?: string;
        alt?: string;
        "camera-controls"?: boolean;
        "auto-rotate"?: boolean;
        "auto-rotate-delay"?: string | number;
        "rotation-per-second"?: string;
        "shadow-intensity"?: string | number;
        "interaction-prompt"?: string;
      };
    }
  }
}

type ModelViewerEl = HTMLElement & {
  src: string;
  autoRotate: boolean;
  fieldOfView: number | string;
  cameraOrbit: { theta?: string; phi?: string; radius?: string } | string;
  loaded?: boolean;
  toBlob?: (options?: { mimeType?: string; quality?: number }) => Promise<Blob>;
  toDataURL?: (type?: string, encoderOptions?: number) => string;
};

const CTRL_BTN =
  "inline-flex h-11 lg:h-10 items-center justify-center gap-2 rounded-lg px-4 text-sm font-medium shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-40";
const CTRL_SECONDARY = `${CTRL_BTN} border border-[#E2E8F0] bg-white text-slate-800 hover:bg-slate-50`;
const CTRL_PRIMARY = `${CTRL_BTN} border border-[#2563EB] bg-[#2563EB] text-white hover:bg-[#1D4ED8]`;

function orbitParts(el: ModelViewerEl): { theta: string; phi: string; radius: string } | null {
  const orbit = el.cameraOrbit as { theta?: string; phi?: string; radius?: string } | string;
  if (typeof orbit === "string") {
    const [theta, phi, radius] = orbit.trim().split(/\s+/);
    if (!theta || !phi || !radius) return null;
    return { theta, phi, radius };
  }
  if (!orbit || !orbit.theta || !orbit.phi || !orbit.radius) return null;
  return { theta: String(orbit.theta), phi: String(orbit.phi), radius: String(orbit.radius) };
}

function Server3DCard() {
  const hasSrc = SERVER_MODEL_SRC.trim().length > 0;
  const viewerRef = useRef<ModelViewerEl | null>(null);
  const initialOrbitRef = useRef<string | null>(null);
  const initialRadiusRef = useRef<number | null>(null);
  const initialFovRef = useRef<number | string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [playing, setPlaying] = useState(true);
  const [zoomLevel, setZoomLevel] = useState(100);
  const [atStart, setAtStart] = useState(true);
  const [interacted, setInteracted] = useState(false);
  const [toast, setToast] = useState<{ message: string; tone: "success" | "danger" } | null>(null);

  const showToast = (message: string, tone: "success" | "danger") => {
    setToast({ message, tone });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 3000);
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const captureInitial = (el: ModelViewerEl) => {
    if (initialOrbitRef.current) return;
    const parts = orbitParts(el);
    if (parts) {
      initialOrbitRef.current = `${parts.theta} ${parts.phi} ${parts.radius}`;
      const radius = parseFloat(parts.radius);
      if (Number.isFinite(radius) && radius > 0) initialRadiusRef.current = radius;
    }
    if (initialFovRef.current === null && el.fieldOfView !== undefined) {
      initialFovRef.current = el.fieldOfView;
    }
  };

  const updateAtStart = (el: ModelViewerEl) => {
    const initial = initialOrbitRef.current;
    if (!initial) return;
    const parts = orbitParts(el);
    const current = parts ? `${parts.theta} ${parts.phi} ${parts.radius}` : null;
    setAtStart(current === initial && String(el.fieldOfView) === String(initialFovRef.current));
  };

  useEffect(() => {
    if (!hasSrc) return;
    if (!document.querySelector('script[data-model-viewer]')) {
      const script = document.createElement("script");
      script.src = MODEL_VIEWER_SCRIPT;
      script.defer = true;
      script.setAttribute("data-model-viewer", "");
      document.head.appendChild(script);
    }

    const el = viewerRef.current;
    if (!el) return;

    const onLoad = () => {
      captureInitial(el);
      updateAtStart(el);
      setStatus("ready");
    };
    const onError = () => setStatus("error");
    const onCameraChange = (event: Event) => {
      const detail = (event as CustomEvent).detail as { source?: string } | undefined;
      if (detail?.source === "user-interaction") setInteracted(true);
      captureInitial(el);
      updateAtStart(el);
    };

    el.addEventListener("load", onLoad);
    el.addEventListener("error", onError);
    el.addEventListener("camera-change", onCameraChange);

    if ((el as ModelViewerEl).loaded) onLoad();
    const fallbackTimer = setTimeout(() => {
      if (!window.customElements?.get("model-viewer")) setStatus("error");
    }, 12000);

    return () => {
      el.removeEventListener("load", onLoad);
      el.removeEventListener("error", onError);
      el.removeEventListener("camera-change", onCameraChange);
      clearTimeout(fallbackTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasSrc]);

  useEffect(() => {
    const el = viewerRef.current;
    if (el) el.autoRotate = playing;
  }, [playing, status]);

  const applyZoom = (level: number) => {
    const el = viewerRef.current;
    if (!el) return;
    const clamped = Math.min(300, Math.max(50, level));
    const base = initialRadiusRef.current ?? 1.5;
    const parts = orbitParts(el);
    const theta = parts?.theta ?? "0deg";
    const phi = parts?.phi ?? "45deg";
    const radius = base * (100 / clamped);
    el.cameraOrbit = `${theta} ${phi} ${radius.toFixed(2)}m`;
    setZoomLevel(clamped);
  };

  const resetView = () => {
    const el = viewerRef.current;
    if (!el) return;
    if (initialOrbitRef.current) el.cameraOrbit = initialOrbitRef.current;
    if (initialFovRef.current !== null) el.fieldOfView = initialFovRef.current;
    setZoomLevel(100);
    setAtStart(true);
  };

  const retryLoad = () => {
    const el = viewerRef.current;
    setStatus("loading");
    setZoomLevel(100);
    setAtStart(true);
    initialOrbitRef.current = null;
    initialRadiusRef.current = null;
    initialFovRef.current = null;
    if (el) {
      const src = el.src || SERVER_MODEL_SRC;
      el.src = "";
      requestAnimationFrame(() => {
        el.src = src;
      });
    }
  };

  const captureImage = async () => {
    const el = viewerRef.current;
    if (!el) return;
    try {
      let url = "";
      if (typeof el.toBlob === "function") {
        const blob = await el.toBlob({ mimeType: "image/png" });
        url = URL.createObjectURL(blob);
      } else if (typeof el.toDataURL === "function") {
        url = el.toDataURL("image/png");
      }
      if (!url) throw new Error("Model viewer capture unavailable");
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "server-3d.png";
      anchor.click();
      if (url.startsWith("blob:")) {
        setTimeout(() => URL.revokeObjectURL(url), 4000);
      }
      showToast("Image saved", "success");
    } catch {
      showToast("Capture failed", "danger");
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>3D Server View</CardTitle>
        <p className="text-sm text-muted-foreground">Local Ollama host and GPU layout</p>
      </CardHeader>
      <CardContent>
        <div
          className="relative aspect-[4/3] min-h-[300px] w-full overflow-hidden rounded-xl bg-[#0B1220] lg:min-h-[360px]"
          onPointerDown={() => setInteracted(true)}
        >
          {hasSrc ? (
            <model-viewer
              ref={viewerRef as never}
              src={SERVER_MODEL_SRC}
              alt="3D server model"
              camera-controls
              auto-rotate
              auto-rotate-delay="0"
              rotation-per-second="12deg"
              shadow-intensity="1"
              interaction-prompt="none"
              className="absolute inset-0 block h-full w-full"
              aria-label="Interactive 3D model of the local Ollama server rack"
            />
          ) : (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center">
              <Box className="h-8 w-8 text-slate-400" aria-hidden="true" />
              <p className="text-sm font-medium text-slate-200">No 3D model configured</p>
              <p className="max-w-sm text-xs leading-4 text-slate-400">
                Place a .glb file in public/models and set SERVER_MODEL_SRC to its path.
              </p>
            </div>
          )}

          {hasSrc ? (
            <span className="pointer-events-none absolute left-3 top-3 z-10 rounded-full border border-[#334155] bg-[#1E293B]/90 px-2.5 py-1 text-xs font-semibold text-[#E2E8F0]">
              3D
            </span>
          ) : null}

          {hasSrc && status === "loading" ? (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3" role="status">
              <Loader2 className="h-8 w-8 animate-spin text-white" aria-hidden="true" />
              <p className="text-sm font-medium text-[#E2E8F0]">Loading 3D model...</p>
            </div>
          ) : null}

          {hasSrc && status === "error" ? (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 px-6 text-center" role="alert">
              <AlertTriangle className="h-8 w-8 text-[#FCA5A5]" aria-hidden="true" />
              <p className="text-sm font-medium text-white">3D model could not be loaded</p>
              <button type="button" onClick={retryLoad} className={`${CTRL_PRIMARY} mt-1`}>
                <RotateCcw className="h-4 w-4" aria-hidden="true" /> Retry
              </button>
            </div>
          ) : null}

          {hasSrc && status === "ready" && !interacted ? (
            <p className="pointer-events-none absolute bottom-3 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap text-xs text-[#CBD5E1] [text-shadow:0_1px_2px_rgba(0,0,0,0.9)]">
              Drag to rotate, scroll to zoom
            </p>
          ) : null}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setPlaying((prev) => !prev)}
            disabled={!hasSrc || status !== "ready"}
            aria-pressed={playing}
            className={CTRL_SECONDARY}
          >
            {playing ? (
              <>
                <Pause className="h-4 w-4" aria-hidden="true" /> Pause
              </>
            ) : (
              <>
                <Play className="h-4 w-4" aria-hidden="true" /> Play
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => applyZoom(zoomLevel - 25)}
            disabled={!hasSrc || status !== "ready" || zoomLevel <= 50}
            className={CTRL_SECONDARY}
          >
            <ZoomOut className="h-4 w-4" aria-hidden="true" /> Zoom Out
          </button>
          <span className="w-16 text-center font-mono text-sm font-medium text-slate-800" aria-live="polite">
            {zoomLevel}%
          </span>
          <button
            type="button"
            onClick={() => applyZoom(zoomLevel + 25)}
            disabled={!hasSrc || status !== "ready" || zoomLevel >= 300}
            className={CTRL_SECONDARY}
          >
            <ZoomIn className="h-4 w-4" aria-hidden="true" /> Zoom In
          </button>
          <button
            type="button"
            onClick={resetView}
            disabled={!hasSrc || status !== "ready" || atStart}
            className={CTRL_SECONDARY}
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" /> Reset View
          </button>
          <button
            type="button"
            onClick={captureImage}
            disabled={!hasSrc || status !== "ready"}
            className={`${CTRL_PRIMARY} ml-auto`}
          >
            <Camera className="h-4 w-4" aria-hidden="true" /> Capture Image
          </button>
        </div>
      </CardContent>

      {toast ? (
        <div
          key={toast.message}
          role="status"
          aria-live="polite"
          className={`fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-lg border px-4 py-3 text-sm font-medium shadow-lg ${
            toast.tone === "success"
              ? "border-[#86EFAC] bg-[#DCFCE7] text-[#166534]"
              : "border-[#FCA5A5] bg-[#FEE2E2] text-[#991B1B]"
          }`}
        >
          <Check className="h-4 w-4" aria-hidden="true" /> {toast.message}
        </div>
      ) : null}
    </Card>
  );
}

export function OllamaServers() {
  const [servers, setServers] = useState<OllamaServer[]>([]);
  const [models, setModels] = useState<Record<number, OllamaModel[]>>({});
  const [showDialog, setShowDialog] = useState(false);
  const [editingServer, setEditingServer] = useState<OllamaServer | null>(null);
  const [form, setForm] = useState({ name: "", url: "", description: "" });
  const [syncing, setSyncing] = useState<number | null>(null);

  const fetchServers = async () => {
    const res = await fetch(`/api/ollama/servers`);
    const data = await res.json();
    setServers(data);
    for (const server of data) {
      const modelsRes = await fetch(`/api/ollama/servers/${server.id}/models`);
      const modelsData = await modelsRes.json();
      setModels(prev => ({ ...prev, [server.id]: modelsData }));
    }
  };

  useEffect(() => { fetchServers(); }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const url = editingServer ? `/api/ollama/servers/${editingServer.id}` : `/api/ollama/servers`;
    const method = editingServer ? "PATCH" : "POST";
    await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
    setShowDialog(false);
    setForm({ name: "", url: "", description: "" });
    setEditingServer(null);
    fetchServers();
  };

  const handleDelete = async (id: number) => {
    if (!confirm("Delete this server?")) return;
    await fetch(`/api/ollama/servers/${id}`, { method: "DELETE" });
    fetchServers();
  };

  const handleSync = async (server: OllamaServer) => {
    setSyncing(server.id);
    await fetch(`/api/ollama/servers/${server.id}/sync`, { method: "POST" });
    setSyncing(null);
    fetchServers();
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

      <div className="grid gap-6">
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

        <Server3DCard />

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
      </div>
    </div>
  );
}
