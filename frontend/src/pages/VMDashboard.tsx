import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertCircle,
  Cloud,
  Cpu,
  Database,
  Edit,
  Eye,
  HardDrive,
  Layers,
  Moon,
  Play,
  Plus,
  RotateCcw,
  Search,
  Server,
  Square,
  Sun,
  Trash2,
  WifiOff,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn, formatNumber } from "@/lib/utils";
import { MetricsTimeline } from "@/components/vm/MetricsTimeline";
import { ProviderDistribution } from "@/components/vm/ProviderDistribution";
import { VMOrchestrationPanel } from "@/components/vm/VMOrchestrationPanel";
import {
  buildTimelinePoints,
  formatProvider,
  type VirtualMachine,
  type VMHost,
  type VMDashboardSummary,
  type VMMetric,
  type VMSnapshot,
} from "@/components/vm/vmTypes";

const PROVIDERS = [
  "libvirt", "virtualbox", "vmware", "hyper_v",
  "aws_ec2", "azure_vm", "gcp_compute",
  "digitalocean", "proxmox", "custom"
];

const VM_STATUSES = [
  "running", "stopped", "paused", "starting",
  "stopping", "error", "creating", "deleting", "unknown"
];

const GLASS =
  "rounded-2xl border border-slate-200/70 bg-white/60 shadow-[0_8px_32px_-16px_rgba(15,23,42,0.22)] backdrop-blur-[14px] transition-colors dark:border-white/10 dark:bg-slate-900/60 vm-glass";

const GLASS_SECTION =
  "rounded-2xl border border-slate-200/70 bg-white/70 shadow-[0_8px_32px_-16px_rgba(15,23,42,0.18)] backdrop-blur-[14px] transition-colors dark:border-white/10 dark:bg-slate-900/70 vm-glass-strong";

interface VMFormState {
  host_id: string;
  name: string;
  vcpu: string;
  memory_mb: string;
  disk_gb: string;
  os_type: string;
  os_version: string;
  auto_start: boolean;
}

interface HostFormState {
  name: string;
  provider: string;
  endpoint: string;
  username: string;
  password: string;
  cpu_cores: string;
  memory_gb: string;
  storage_gb: string;
}

const EMPTY_HOST_FORM: HostFormState = {
  name: "",
  provider: "libvirt",
  endpoint: "",
  username: "",
  password: "",
  cpu_cores: "",
  memory_gb: "",
  storage_gb: "",
};

const EMPTY_VM_FORM: VMFormState = {
  host_id: "",
  name: "",
  vcpu: "",
  memory_mb: "",
  disk_gb: "",
  os_type: "",
  os_version: "",
  auto_start: false,
};

export function VMDashboard() {
  const [summary, setSummary] = useState<VMDashboardSummary | null>(null);
  const [hosts, setHosts] = useState<VMHost[]>([]);
  const [vms, setVMs] = useState<VirtualMachine[]>([]);
  const [snapshots, setSnapshots] = useState<VMSnapshot[]>([]);
  const [metrics, setMetrics] = useState<VMMetric[]>([]);
  const [selectedVM, setSelectedVM] = useState<VirtualMachine | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState("overview");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [hostFilter, setHostFilter] = useState("");
  const [selectedPointId, setSelectedPointId] = useState<string | null>(null);

  const [showHostDialog, setShowHostDialog] = useState(false);
  const [editingHost, setEditingHost] = useState<VMHost | null>(null);
  const [hostForm, setHostForm] = useState<HostFormState>({ ...EMPTY_HOST_FORM });

  const [showVMDialog, setShowVMDialog] = useState(false);
  const [editingVM, setEditingVM] = useState<VirtualMachine | null>(null);
  const [vmForm, setVMForm] = useState<VMFormState>({ ...EMPTY_VM_FORM });

  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      const stored = window.localStorage.getItem("llm-theme") || window.localStorage.getItem("theme");
      if (stored === "dark" || stored === "light") return stored === "dark";
      return false;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", isDark);
    root.style.colorScheme = isDark ? "dark" : "light";
    root.dataset.theme = isDark ? "dark" : "light";
    try {
      window.localStorage.setItem("llm-theme", isDark ? "dark" : "light");
      window.localStorage.removeItem("theme");
    } catch {
      // Theme persistence is best-effort; the toggle still works for the session.
    }
  }, [isDark]);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const responses = await Promise.all([
        fetch("/api/vm/dashboard"),
        fetch("/api/vm/hosts"),
        fetch("/api/vm/vms"),
        fetch("/api/vm/metrics?limit=1000"),
      ]);
      if (responses.some((response) => !response.ok)) {
        const failed = responses.find((response) => !response.ok);
        throw new Error(`Request failed with status ${failed?.status ?? "unknown"}`);
      }
      const [summaryData, hostsData, vmsData, metricsData] = await Promise.all(
        responses.map((response) => response.json()),
      );
      setSummary(summaryData);
      setHosts(hostsData);
      setVMs(vmsData);
      setMetrics(metricsData);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load VM data");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const timelinePoints = useMemo(() => buildTimelinePoints(metrics), [metrics]);
  const latestPoint = timelinePoints[timelinePoints.length - 1] ?? null;
  const selectedPoint = timelinePoints.find((point) => point.id === selectedPointId) ?? null;
  const isLatest = selectedPoint != null && latestPoint != null && selectedPoint.id === latestPoint.id;

  useEffect(() => {
    if (timelinePoints.length === 0) {
      setSelectedPointId(null);
      return;
    }
    setSelectedPointId((current) => {
      if (current && timelinePoints.some((point) => point.id === current)) return current;
      return timelinePoints[timelinePoints.length - 1].id;
    });
  }, [timelinePoints]);

  const displayedMetrics = useMemo(() => {
    if (!selectedPoint) return metrics.slice(0, 50);
    if (selectedPoint.id === latestPoint?.id) return metrics.slice(0, 50);
    return metrics.filter((metric) => new Date(metric.timestamp).toISOString() === selectedPoint.id);
  }, [metrics, selectedPoint, latestPoint]);

  const providerData = useMemo(
    () => Object.entries(summary?.providers ?? {}).map(([provider, hosts]) => ({ provider: formatProvider(provider), hosts })),
    [summary],
  );

  const openVMDetails = async (vm: VirtualMachine) => {
    setSelectedVM(vm);
    setDetailsLoading(true);
    try {
      const [snapshotResponse, metricsResponse] = await Promise.all([
        fetch(`/api/vm/vms/${vm.id}/snapshots`),
        fetch(`/api/vm/metrics?vm_id=${vm.id}&limit=100`),
      ]);
      if (!snapshotResponse.ok || !metricsResponse.ok) {
        throw new Error("Unable to load VM details");
      }
      const [snapshotData, metricsData] = await Promise.all([
        snapshotResponse.json(),
        metricsResponse.json(),
      ]);
      setSnapshots(snapshotData);
      setMetrics((current) => [
        ...metricsData,
        ...current.filter((metric) => metric.vm_id !== vm.id),
      ]);
    } catch (error) {
      console.error("Failed to load VM details:", error);
      setSnapshots([]);
    } finally {
      setDetailsLoading(false);
    }
  };

  const handleHostSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const data = {
      ...hostForm,
      cpu_cores: hostForm.cpu_cores ? Number(hostForm.cpu_cores) : null,
      memory_gb: hostForm.memory_gb ? Number(hostForm.memory_gb) : null,
      storage_gb: hostForm.storage_gb ? Number(hostForm.storage_gb) : null,
    };
    const url = editingHost ? `/api/vm/hosts/${editingHost.id}` : "/api/vm/hosts";
    const method = editingHost ? "PATCH" : "POST";
    await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    setShowHostDialog(false);
    resetHostForm();
    fetchData();
  };

  const handleVMSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const data = {
      ...vmForm,
      host_id: Number(vmForm.host_id),
      vcpu: vmForm.vcpu ? Number(vmForm.vcpu) : null,
      memory_mb: vmForm.memory_mb ? Number(vmForm.memory_mb) : null,
      disk_gb: vmForm.disk_gb ? Number(vmForm.disk_gb) : null,
    };
    const url = editingVM ? `/api/vm/vms/${editingVM.id}` : "/api/vm/vms";
    const method = editingVM ? "PATCH" : "POST";
    await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    setShowVMDialog(false);
    resetVMForm();
    fetchData();
  };

  const handleHostDelete = async (id: number) => {
    if (!confirm("Delete this host? This will also delete all VMs on it.")) return;
    await fetch(`/api/vm/hosts/${id}`, { method: "DELETE" });
    fetchData();
  };

  const handleVMDelete = async (id: number) => {
    if (!confirm("Delete this VM?")) return;
    await fetch(`/api/vm/vms/${id}`, { method: "DELETE" });
    fetchData();
  };

  const handleVMPower = async (vmId: number, action: "start" | "stop" | "restart") => {
    await fetch(`/api/vm/vms/${vmId}/${action}`, { method: "POST" });
    fetchData();
  };

  const handleSyncHost = async (hostId: number) => {
    await fetch(`/api/vm/hosts/${hostId}/sync`, { method: "POST" });
    fetchData();
  };

  const resetHostForm = () => {
    setEditingHost(null);
    setHostForm({ ...EMPTY_HOST_FORM });
  };

  const resetVMForm = () => {
    setEditingVM(null);
    setVMForm({ ...EMPTY_VM_FORM });
  };

  const editHost = (host: VMHost) => {
    setEditingHost(host);
    setHostForm({
      name: host.name,
      provider: host.provider,
      endpoint: host.endpoint || "",
      username: host.username || "",
      password: "",
      cpu_cores: host.cpu_cores?.toString() || "",
      memory_gb: host.memory_gb?.toString() || "",
      storage_gb: host.storage_gb?.toString() || "",
    });
    setShowHostDialog(true);
  };

  const editVM = (vm: VirtualMachine) => {
    setEditingVM(vm);
    setVMForm({
      host_id: vm.host_id.toString(),
      name: vm.name,
      vcpu: vm.vcpu?.toString() || "",
      memory_mb: vm.memory_mb?.toString() || "",
      disk_gb: vm.disk_gb?.toString() || "",
      os_type: vm.os_type || "",
      os_version: vm.os_version || "",
      auto_start: vm.auto_start,
    });
    setShowVMDialog(true);
  };

  const filteredVMs = vms.filter((vm) => {
    const matchesSearch = vm.name.toLowerCase().includes(search.toLowerCase());
    const matchesStatus = !statusFilter || vm.status === statusFilter;
    const matchesHost = !hostFilter || vm.host_id === Number(hostFilter);
    return matchesSearch && matchesStatus && matchesHost;
  });

  const getStatusBadge = (status: string) => {
    const variants: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
      running: "default",
      stopped: "secondary",
      paused: "secondary",
      starting: "outline",
      stopping: "outline",
      error: "destructive",
      creating: "outline",
      deleting: "outline",
      unknown: "outline",
    };
    return variants[status] || "outline";
  };

  const getHostStatusBadge = (active: boolean) => (active ? "default" : "secondary");

  const toggleTheme = useCallback(() => setIsDark((value) => !value), []);

  const operatorEmail = (() => {
    try {
      return window.localStorage.getItem("auth_email") || "";
    } catch {
      return "";
    }
  })();
  const operatorInitials = operatorEmail ? operatorEmail.charAt(0).toUpperCase() : "MC";
  const today = new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  const statusText = loading ? "Connecting…" : error ? "Data issue" : "VM data connected";
  const statusDot = loading ? "bg-slate-400" : error ? "bg-amber-500" : "bg-[#16836b]";

  if (loading && !summary) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-indigo-500 border-t-transparent" aria-hidden="true" />
          <p className="text-sm text-slate-600 dark:text-slate-400">Loading VM management…</p>
        </div>
      </div>
    );
  }

  if (error && !summary) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div
          role="alert"
          className="max-w-md rounded-2xl border border-red-200 bg-white/80 p-6 text-center shadow-xl backdrop-blur-[14px] dark:border-red-500/30 dark:bg-slate-900/80"
        >
          <AlertCircle className="mx-auto mb-3 h-8 w-8 text-red-500" aria-hidden="true" />
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Unable to load VM management</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{error}</p>
          <Button className="mt-4" onClick={fetchData}>
            Retry
          </Button>
        </div>
      </div>
    );
  }

  const kpis: Array<{ label: string; value: string; icon: typeof Server; iconClass: string }> = [
    { label: "Total Hosts", value: formatNumber(summary?.total_hosts ?? 0), icon: Server, iconClass: "bg-sky-500/10 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300" },
    { label: "Total VMs", value: formatNumber(summary?.total_vms ?? 0), icon: Cpu, iconClass: "bg-indigo-500/10 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300" },
    { label: "Running", value: formatNumber(summary?.running_vms ?? 0), icon: Activity, iconClass: "bg-emerald-500/10 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300" },
    { label: "Stopped", value: formatNumber(summary?.stopped_vms ?? 0), icon: WifiOff, iconClass: "bg-rose-500/10 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300" },
    { label: "vCPU", value: formatNumber(summary?.total_vcpu ?? 0), icon: Layers, iconClass: "bg-violet-500/10 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300" },
    { label: "Memory", value: `${(summary?.total_memory_gb ?? 0).toFixed(1)} GB`, icon: Database, iconClass: "bg-blue-500/10 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300" },
    { label: "Disk", value: `${(summary?.total_disk_gb ?? 0).toFixed(1)} GB`, icon: HardDrive, iconClass: "bg-amber-500/10 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300" },
    { label: "Providers", value: formatNumber(Object.keys(summary?.providers ?? {}).length), icon: Cloud, iconClass: "bg-cyan-500/10 text-cyan-600 dark:bg-cyan-500/15 dark:text-cyan-300" },
  ];

  return (
    <div className="vm-theme space-y-6">
      <VMOrchestrationPanel />

      <header className="flex flex-col gap-3 border-b border-slate-200/70 pb-4 sm:flex-row sm:items-center sm:justify-between dark:border-white/10">
        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span>Workspace</span>
          <span aria-hidden="true">/</span>
          <span className="font-medium text-slate-800 dark:text-slate-200">VM Management</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
            <span className={`h-1.5 w-1.5 rounded-full ${statusDot}`} aria-hidden="true" />
            {statusText}
          </span>
          <Button
            variant="outline"
            size="icon"
            onClick={toggleTheme}
            aria-pressed={isDark}
            aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
            title={isDark ? "Switch to light theme" : "Switch to dark theme"}
            className="h-[35px] w-[35px] rounded-[10px]"
          >
            {isDark ? <Sun className="h-4 w-4" aria-hidden="true" /> : <Moon className="h-4 w-4" aria-hidden="true" />}
          </Button>
          <span
            className="grid h-9 w-9 place-items-center rounded-full bg-[#e0f2f8] text-[11px] font-semibold text-[#007bad] dark:bg-[#153d50] dark:text-[#52b9df]"
            aria-label={`Operator ${operatorInitials}`}
          >
            {operatorInitials}
          </span>
        </div>
      </header>

      <section className="flex flex-col gap-4 py-5 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="mb-2 text-[10px] font-bold tracking-[0.2em] text-[#007bad] dark:text-[#52b9df]">VM OPERATIONS</div>
          <h1 className="font-display text-[clamp(25px,3vw,36px)] font-extrabold tracking-[-0.04em] text-slate-900 dark:text-white">
            VM Management
          </h1>
          <p className="mt-1 text-[13px] text-slate-500 dark:text-slate-400">
            Monitor hypervisor capacity and manage virtual machines across providers.
          </p>
        </div>
        <div className="flex flex-col items-start gap-3 sm:items-end">
          <span className="text-[11px] text-slate-500 dark:text-slate-400">{today}</span>
          <div className="flex flex-wrap items-center gap-2">

          <Dialog open={showHostDialog} onOpenChange={setShowHostDialog}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
                Add Host
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[600px]">
              <DialogHeader>
                <DialogTitle>{editingHost ? "Edit Host" : "Add VM Host"}</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleHostSubmit}>
                <div className="grid gap-4 py-4">
                  <div className="grid gap-2">
                    <Label htmlFor="name">Name</Label>
                    <Input id="name" value={hostForm.name} onChange={(e) => setHostForm({ ...hostForm, name: e.target.value })} placeholder="Production Cluster" required />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="provider">Provider</Label>
                    <Select value={hostForm.provider} onValueChange={(v) => setHostForm({ ...hostForm, provider: v })}>
                      <SelectTrigger><SelectValue placeholder="Select provider" /></SelectTrigger>
                      <SelectContent>
                        {PROVIDERS.map((p) => <SelectItem key={p} value={p}>{formatProvider(p)}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="endpoint">Endpoint (optional)</Label>
                    <Input id="endpoint" value={hostForm.endpoint} onChange={(e) => setHostForm({ ...hostForm, endpoint: e.target.value })} placeholder="qemu:///system or vCenter URL" />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="username">Username (optional)</Label>
                    <Input id="username" value={hostForm.username} onChange={(e) => setHostForm({ ...hostForm, username: e.target.value })} placeholder="root or administrator" />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="password">Password (optional)</Label>
                    <Input id="password" type="password" value={hostForm.password} onChange={(e) => setHostForm({ ...hostForm, password: e.target.value })} placeholder="Leave blank to keep current" />
                  </div>
                  <div className="grid grid-cols-3 gap-4">
                    <div className="grid gap-2">
                      <Label htmlFor="cpu_cores">CPU Cores</Label>
                      <Input id="cpu_cores" type="number" value={hostForm.cpu_cores} onChange={(e) => setHostForm({ ...hostForm, cpu_cores: e.target.value })} placeholder="64" />
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="memory_gb">Memory (GB)</Label>
                      <Input id="memory_gb" type="number" step="0.1" value={hostForm.memory_gb} onChange={(e) => setHostForm({ ...hostForm, memory_gb: e.target.value })} placeholder="256" />
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="storage_gb">Storage (GB)</Label>
                      <Input id="storage_gb" type="number" step="0.1" value={hostForm.storage_gb} onChange={(e) => setHostForm({ ...hostForm, storage_gb: e.target.value })} placeholder="2000" />
                    </div>
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="outline" type="button" onClick={() => { setShowHostDialog(false); resetHostForm(); }}>Cancel</Button>
                  <Button type="submit">{editingHost ? "Save" : "Add"}</Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>

          <Dialog open={showVMDialog} onOpenChange={setShowVMDialog}>
            <DialogTrigger asChild>
              <Button variant="outline">
                <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
                Add VM
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[600px]">
              <DialogHeader>
                <DialogTitle>{editingVM ? "Edit VM" : "Add Virtual Machine"}</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleVMSubmit}>
                <div className="grid gap-4 py-4">
                  <div className="grid gap-2">
                    <Label htmlFor="vm_host_id">Host</Label>
                    <Select value={vmForm.host_id} onValueChange={(v) => setVMForm({ ...vmForm, host_id: v })}>
                      <SelectTrigger><SelectValue placeholder="Select host" /></SelectTrigger>
                      <SelectContent>
                        {hosts.map((h) => <SelectItem key={h.id} value={h.id.toString()}>{h.name} ({h.provider})</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="vm_name">Name</Label>
                    <Input id="vm_name" value={vmForm.name} onChange={(e) => setVMForm({ ...vmForm, name: e.target.value })} placeholder="web-server-01" required />
                  </div>
                  <div className="grid grid-cols-3 gap-4">
                    <div className="grid gap-2">
                      <Label htmlFor="vm_vcpu">vCPU</Label>
                      <Input id="vm_vcpu" type="number" value={vmForm.vcpu} onChange={(e) => setVMForm({ ...vmForm, vcpu: e.target.value })} placeholder="4" />
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="vm_memory_mb">Memory (MB)</Label>
                      <Input id="vm_memory_mb" type="number" value={vmForm.memory_mb} onChange={(e) => setVMForm({ ...vmForm, memory_mb: e.target.value })} placeholder="8192" />
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="vm_disk_gb">Disk (GB)</Label>
                      <Input id="vm_disk_gb" type="number" step="0.1" value={vmForm.disk_gb} onChange={(e) => setVMForm({ ...vmForm, disk_gb: e.target.value })} placeholder="100" />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="grid gap-2">
                      <Label htmlFor="vm_os_type">OS Type</Label>
                      <Input id="vm_os_type" value={vmForm.os_type} onChange={(e) => setVMForm({ ...vmForm, os_type: e.target.value })} placeholder="Linux" />
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="vm_os_version">OS Version</Label>
                      <Input id="vm_os_version" value={vmForm.os_version} onChange={(e) => setVMForm({ ...vmForm, os_version: e.target.value })} placeholder="Ubuntu 22.04" />
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      id="vm_auto_start"
                      checked={vmForm.auto_start}
                      onChange={(e) => setVMForm({ ...vmForm, auto_start: e.target.checked })}
                      className="rounded border-input"
                    />
                    <Label htmlFor="vm_auto_start">Auto-start on host boot</Label>
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="outline" type="button" onClick={() => { setShowVMDialog(false); resetVMForm(); }}>Cancel</Button>
                  <Button type="submit">{editingVM ? "Save" : "Add"}</Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
          </div>
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200"
        >
          <span>Some VM data could not be refreshed: {error}</span>
          <Button variant="outline" size="sm" onClick={fetchData}>Retry</Button>
        </div>
      )}

      {summary && (
        <>
          <MetricsTimeline
            points={timelinePoints}
            selectedId={selectedPointId}
            onSelect={setSelectedPointId}
            loading={loading}
            error={error}
            onRetry={fetchData}
          />

          {selectedPoint && !isLatest && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-indigo-50/80 px-4 py-2.5 text-sm text-indigo-900 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-200">
              <span>
                Historical snapshot selected: <strong>{selectedPoint.label}</strong>. Aggregate counters below remain
                live because this backend exposes no dashboard history endpoint.
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => latestPoint && setSelectedPointId(latestPoint.id)}
              >
                Back to latest
              </Button>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {kpis.map((kpi) => {
              const Icon = kpi.icon;
              return (
                <div
                  key={kpi.label}
                  className="group relative overflow-hidden rounded-2xl border border-slate-200/70 bg-white/60 p-5 shadow-[0_8px_32px_-16px_rgba(15,23,42,0.2)] backdrop-blur-[14px] transition-shadow hover:shadow-[0_12px_40px_-16px_rgba(15,23,42,0.28)] dark:border-white/10 dark:bg-slate-900/60 vm-glass"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        {kpi.label}
                      </p>
                      <p className="mt-2 font-display text-[32px] font-bold tracking-[-0.04em] text-slate-900 dark:text-white">{kpi.value}</p>
                    </div>
                    <span className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-xl", kpi.iconClass)}>
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <ProviderDistribution providers={summary.providers} isDark={isDark} />

          <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
            <TabsList className="grid w-full grid-cols-2 sm:grid-cols-4">
              <TabsTrigger value="overview">Overview</TabsTrigger>
              <TabsTrigger value="hosts">Hosts ({hosts.length})</TabsTrigger>
              <TabsTrigger value="vms">VMs ({vms.length})</TabsTrigger>
              <TabsTrigger value="metrics">Metrics</TabsTrigger>
            </TabsList>

            <TabsContent value="overview" className="space-y-4 pt-4">
              <div className="grid gap-4 lg:grid-cols-2">
                <section className={GLASS_SECTION + " p-5"}>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">Data freshness</h2>
                  <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
                    <div>
                      <dt className="text-slate-500 dark:text-slate-400">Latest metric reading</dt>
                      <dd className="font-medium text-slate-900 dark:text-white">
                        {latestPoint ? latestPoint.label : "No metrics recorded"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500 dark:text-slate-400">Metric snapshots</dt>
                      <dd className="font-medium text-slate-900 dark:text-white">{timelinePoints.length}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500 dark:text-slate-400">Active hosts / VMs</dt>
                      <dd className="font-medium text-slate-900 dark:text-white">
                        {summary.total_hosts} / {summary.total_vms}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500 dark:text-slate-400">Providers</dt>
                      <dd className="font-medium text-slate-900 dark:text-white">{providerData.length}</dd>
                    </div>
                  </dl>
                </section>

                <section className={GLASS_SECTION + " p-5"}>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">Data sources</h2>
                  <ul className="mt-3 space-y-2 text-sm text-slate-600 dark:text-slate-400">
                    <li><span className="font-medium text-slate-800 dark:text-slate-200">/api/vm/dashboard</span> — live aggregate counters (hosts, VMs, power state, vCPU, memory, disk).</li>
                    <li><span className="font-medium text-slate-800 dark:text-slate-200">/api/vm/metrics</span> — per-host/VM readings used by the timeline.</li>
                    <li><span className="font-medium text-slate-800 dark:text-slate-200">/api/vm/vms/{'{id}'}/snapshots</span> — VM snapshots shown in the details dialog.</li>
                  </ul>
                  <p className="mt-3 rounded-xl bg-amber-50/80 p-3 text-xs text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
                    No dashboard history endpoint is exposed, so aggregate counters cannot be rewound. The timeline
                    uses real metric readings and never changes live VM state or triggers a Libvirt action.
                  </p>
                </section>
              </div>
            </TabsContent>

            <TabsContent value="hosts">
              <div className="mb-4 flex flex-col gap-4 sm:flex-row">
                <div className="relative max-w-sm flex-1">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                  <Input
                    placeholder="Search hosts..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="pl-9"
                  />
                </div>
              </div>
              <div className={GLASS_SECTION + " overflow-hidden"}>
                {hosts.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50/70 text-xs uppercase tracking-wider text-slate-500 dark:border-white/10 dark:bg-white/5 dark:text-slate-400">
                          <th scope="col" className="px-4 py-3 font-medium">Name</th>
                          <th scope="col" className="px-4 py-3 font-medium">Provider</th>
                          <th scope="col" className="px-4 py-3 font-medium">Status</th>
                          <th scope="col" className="px-4 py-3 font-medium">CPU Cores</th>
                          <th scope="col" className="px-4 py-3 font-medium">Memory</th>
                          <th scope="col" className="px-4 py-3 font-medium">Storage</th>
                          <th scope="col" className="px-4 py-3 font-medium">Last Sync</th>
                          <th scope="col" className="px-4 py-3 font-medium">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {hosts
                          .filter((host) => host.name.toLowerCase().includes(search.toLowerCase()))
                          .map((host) => (
                            <tr
                              key={host.id}
                              className="border-b border-slate-100 last:border-0 hover:bg-slate-50/60 dark:border-white/5 dark:hover:bg-white/5"
                            >
                              <td className="px-4 py-3 text-sm font-medium text-slate-900 dark:text-white">{host.name}</td>
                              <td className="px-4 py-3 text-sm text-slate-600 dark:text-slate-300">{formatProvider(host.provider)}</td>
                              <td className="px-4 py-3 text-sm">
                                <Badge variant={getHostStatusBadge(host.is_active)}>
                                  {host.is_active ? "Active" : "Inactive"}
                                </Badge>
                              </td>
                              <td className="px-4 py-3 text-sm text-slate-700 dark:text-slate-300">{host.cpu_cores || "—"}</td>
                              <td className="px-4 py-3 text-sm text-slate-700 dark:text-slate-300">{host.memory_gb ? `${host.memory_gb} GB` : "—"}</td>
                              <td className="px-4 py-3 text-sm text-slate-700 dark:text-slate-300">{host.storage_gb ? `${host.storage_gb} GB` : "—"}</td>
                              <td className="px-4 py-3 text-sm text-slate-600 dark:text-slate-400">
                                {host.last_sync_at ? new Date(host.last_sync_at).toLocaleString() : "Never"}
                              </td>
                              <td className="px-4 py-3">
                                <div className="flex items-center gap-1">
                                  <Button variant="ghost" size="icon" onClick={() => handleSyncHost(host.id)} title="Sync" aria-label={`Sync ${host.name}`}>
                                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                                  </Button>
                                  <Button variant="ghost" size="icon" onClick={() => editHost(host)} title="Edit" aria-label={`Edit ${host.name}`}>
                                    <Edit className="h-4 w-4" aria-hidden="true" />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => handleHostDelete(host.id)}
                                    title="Delete"
                                    aria-label={`Delete ${host.name}`}
                                    className="text-red-600 hover:text-red-700 dark:text-red-400"
                                  >
                                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                                  </Button>
                                </div>
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="p-10 text-center">
                    <Server className="mx-auto mb-4 h-12 w-12 text-slate-300 dark:text-slate-600" aria-hidden="true" />
                    <p className="mb-4 text-sm text-slate-600 dark:text-slate-400">No VM hosts configured</p>
                    <Button onClick={() => setShowHostDialog(true)}>
                      <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
                      Add Your First Host
                    </Button>
                  </div>
                )}
              </div>
            </TabsContent>

            <TabsContent value="vms">
              <div className="mb-4 flex flex-col gap-4 sm:flex-row">
                <div className="relative max-w-sm flex-1">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                  <Input placeholder="Search VMs..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
                </div>
                <Select value={statusFilter} onValueChange={setStatusFilter} className="w-44">
                  <SelectTrigger><SelectValue placeholder="All Statuses" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">All Statuses</SelectItem>
                    {VM_STATUSES.map((s) => <SelectItem key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Select value={hostFilter} onValueChange={setHostFilter} className="w-48">
                  <SelectTrigger><SelectValue placeholder="All Hosts" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">All Hosts</SelectItem>
                    {hosts.map((h) => <SelectItem key={h.id} value={h.id.toString()}>{h.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className={GLASS_SECTION + " overflow-hidden"}>
                {filteredVMs.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50/70 text-xs uppercase tracking-wider text-slate-500 dark:border-white/10 dark:bg-white/5 dark:text-slate-400">
                          <th scope="col" className="px-4 py-3 font-medium">Name</th>
                          <th scope="col" className="px-4 py-3 font-medium">Host</th>
                          <th scope="col" className="px-4 py-3 font-medium">Status</th>
                          <th scope="col" className="px-4 py-3 font-medium">vCPU</th>
                          <th scope="col" className="px-4 py-3 font-medium">Memory</th>
                          <th scope="col" className="px-4 py-3 font-medium">Disk</th>
                          <th scope="col" className="px-4 py-3 font-medium">OS</th>
                          <th scope="col" className="px-4 py-3 font-medium">IP Address</th>
                          <th scope="col" className="px-4 py-3 font-medium">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredVMs.map((vm) => {
                          const host = hosts.find((h) => h.id === vm.host_id);
                          return (
                            <tr
                              key={vm.id}
                              className="border-b border-slate-100 last:border-0 hover:bg-slate-50/60 dark:border-white/5 dark:hover:bg-white/5"
                            >
                              <td className="px-4 py-3 text-sm font-medium text-slate-900 dark:text-white">{vm.name}</td>
                              <td className="px-4 py-3 text-sm text-slate-600 dark:text-slate-300">{host?.name || "—"}</td>
                              <td className="px-4 py-3 text-sm">
                                <Badge variant={getStatusBadge(vm.status)}>{vm.status}</Badge>
                              </td>
                              <td className="px-4 py-3 text-sm text-slate-700 dark:text-slate-300">{vm.vcpu || "—"}</td>
                              <td className="px-4 py-3 text-sm text-slate-700 dark:text-slate-300">
                                {vm.memory_mb ? `${(vm.memory_mb / 1024).toFixed(1)} GB` : "—"}
                              </td>
                              <td className="px-4 py-3 text-sm text-slate-700 dark:text-slate-300">{vm.disk_gb ? `${vm.disk_gb} GB` : "—"}</td>
                              <td className="px-4 py-3 text-sm text-slate-600 dark:text-slate-300">
                                {vm.os_type || "—"} {vm.os_version || ""}
                              </td>
                              <td className="px-4 py-3 text-sm text-slate-600 dark:text-slate-300">{vm.ip_address || "—"}</td>
                              <td className="px-4 py-3">
                                <div className="flex items-center gap-1">
                                  <Button variant="ghost" size="icon" onClick={() => openVMDetails(vm)} title="View VM details" aria-label={`View ${vm.name} details`}>
                                    <Eye className="h-4 w-4" aria-hidden="true" />
                                  </Button>
                                  {vm.status !== "running" && (
                                    <Button variant="ghost" size="icon" onClick={() => handleVMPower(vm.id, "start")} title="Start" aria-label={`Start ${vm.name}`}>
                                      <Play className="h-4 w-4" aria-hidden="true" />
                                    </Button>
                                  )}
                                  {vm.status === "running" && (
                                    <Button variant="ghost" size="icon" onClick={() => handleVMPower(vm.id, "stop")} title="Stop" aria-label={`Stop ${vm.name}`}>
                                      <Square className="h-4 w-4" aria-hidden="true" />
                                    </Button>
                                  )}
                                  <Button variant="ghost" size="icon" onClick={() => handleVMPower(vm.id, "restart")} title="Restart" aria-label={`Restart ${vm.name}`}>
                                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                                  </Button>
                                  <Button variant="ghost" size="icon" onClick={() => editVM(vm)} title="Edit" aria-label={`Edit ${vm.name}`}>
                                    <Edit className="h-4 w-4" aria-hidden="true" />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => handleVMDelete(vm.id)}
                                    title="Delete"
                                    aria-label={`Delete ${vm.name}`}
                                    className="text-red-600 hover:text-red-700 dark:text-red-400"
                                  >
                                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                                  </Button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="p-10 text-center">
                    <Cpu className="mx-auto mb-4 h-12 w-12 text-slate-300 dark:text-slate-600" aria-hidden="true" />
                    <p className="mb-4 text-sm text-slate-600 dark:text-slate-400">No virtual machines found</p>
                    <Button onClick={() => setShowVMDialog(true)}>
                      <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
                      Add Your First VM
                    </Button>
                  </div>
                )}
              </div>
            </TabsContent>

            <TabsContent value="metrics" className="space-y-4 pt-4">
              {selectedPoint && !isLatest && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-indigo-50/80 px-4 py-2.5 text-sm text-indigo-900 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-200">
                  <span>Historical view: {selectedPoint.label}</span>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => latestPoint && setSelectedPointId(latestPoint.id)}
                  >
                    Back to latest
                  </Button>
                </div>
              )}
              <div className={GLASS_SECTION + " overflow-hidden"}>
                {displayedMetrics.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50/70 text-xs uppercase tracking-wider text-slate-500 dark:border-white/10 dark:bg-white/5 dark:text-slate-400">
                          <th scope="col" className="px-4 py-3 font-medium">Timestamp</th>
                          <th scope="col" className="px-4 py-3 font-medium">Host</th>
                          <th scope="col" className="px-4 py-3 font-medium">VM</th>
                          <th scope="col" className="px-4 py-3 font-medium">CPU %</th>
                          <th scope="col" className="px-4 py-3 font-medium">Memory %</th>
                          <th scope="col" className="px-4 py-3 font-medium">Disk Read</th>
                          <th scope="col" className="px-4 py-3 font-medium">Disk Write</th>
                          <th scope="col" className="px-4 py-3 font-medium">Net RX</th>
                          <th scope="col" className="px-4 py-3 font-medium">Net TX</th>
                        </tr>
                      </thead>
                      <tbody>
                        {displayedMetrics.map((metric) => (
                          <tr
                            key={metric.id}
                            className="border-b border-slate-100 last:border-0 hover:bg-slate-50/60 dark:border-white/5 dark:hover:bg-white/5"
                          >
                            <td className="px-4 py-3 text-sm text-slate-600 dark:text-slate-300">
                              {new Date(metric.timestamp).toLocaleString()}
                            </td>
                            <td className="px-4 py-3 text-sm text-slate-700 dark:text-slate-300">{metric.host_id}</td>
                            <td className="px-4 py-3 text-sm text-slate-700 dark:text-slate-300">{metric.vm_id || "Host-level"}</td>
                            <td className="px-4 py-3 text-sm text-slate-700 dark:text-slate-300">{metric.cpu_percent?.toFixed(1) || "—"}</td>
                            <td className="px-4 py-3 text-sm text-slate-700 dark:text-slate-300">{metric.memory_percent?.toFixed(1) || "—"}</td>
                            <td className="px-4 py-3 text-sm text-slate-700 dark:text-slate-300">
                              {metric.disk_read_bytes ? formatNumber(metric.disk_read_bytes) : "—"}
                            </td>
                            <td className="px-4 py-3 text-sm text-slate-700 dark:text-slate-300">
                              {metric.disk_write_bytes ? formatNumber(metric.disk_write_bytes) : "—"}
                            </td>
                            <td className="px-4 py-3 text-sm text-slate-700 dark:text-slate-300">
                              {metric.net_rx_bytes ? formatNumber(metric.net_rx_bytes) : "—"}
                            </td>
                            <td className="px-4 py-3 text-sm text-slate-700 dark:text-slate-300">
                              {metric.net_tx_bytes ? formatNumber(metric.net_tx_bytes) : "—"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                    No metrics recorded for this snapshot.
                  </p>
                )}
              </div>
            </TabsContent>
          </Tabs>
        </>
      )}

      <Dialog open={selectedVM !== null} onOpenChange={(open) => { if (!open) setSelectedVM(null); }}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{selectedVM?.name || "Virtual machine"}</DialogTitle>
          </DialogHeader>
          {selectedVM && (
            <div className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <p className="text-sm text-slate-500 dark:text-slate-400">Status</p>
                  <Badge variant={getStatusBadge(selectedVM.status)}>{selectedVM.status}</Badge>
                </div>
                <div>
                  <p className="text-sm text-slate-500 dark:text-slate-400">Host</p>
                  <p>{hosts.find((host) => host.id === selectedVM.host_id)?.name || "Unknown host"}</p>
                </div>
                <div>
                  <p className="text-sm text-slate-500 dark:text-slate-400">IP address</p>
                  <p>{selectedVM.ip_address || "Not reported"}</p>
                </div>
                <div>
                  <p className="text-sm text-slate-500 dark:text-slate-400">Operating system</p>
                  <p>{[selectedVM.os_type, selectedVM.os_version].filter(Boolean).join(" ") || "Not reported"}</p>
                </div>
                <div>
                  <p className="text-sm text-slate-500 dark:text-slate-400">Resources</p>
                  <p>
                    {selectedVM.vcpu ?? "—"} vCPU,{" "}
                    {selectedVM.memory_mb ? `${(selectedVM.memory_mb / 1024).toFixed(1)} GB RAM` : "RAM not reported"},{" "}
                    {selectedVM.disk_gb ?? "—"} GB disk
                  </p>
                </div>
                <div>
                  <p className="text-sm text-slate-500 dark:text-slate-400">Last seen</p>
                  <p>{selectedVM.last_seen_at ? new Date(selectedVM.last_seen_at).toLocaleString() : "Not reported"}</p>
                </div>
              </div>

              <section className="space-y-2">
                <h3 className="font-medium text-slate-900 dark:text-white">Guest console access</h3>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  {selectedVM.ip_address
                    ? `The guest reports ${selectedVM.ip_address}, but no console transport is configured for this host.`
                    : "No guest IP or console transport is configured for this VM."}
                  {" "}Connect a supported hypervisor and configure SSH, RDP, or a web console to open the guest session here.
                </p>
              </section>

              <section className="space-y-2">
                <h3 className="font-medium text-slate-900 dark:text-white">Snapshots</h3>
                {detailsLoading ? (
                  <p className="text-sm text-slate-500 dark:text-slate-400">Loading VM details...</p>
                ) : snapshots.length ? (
                  <ul className="space-y-2">
                    {snapshots.map((snapshot) => (
                      <li
                        key={snapshot.id}
                        className="flex items-center justify-between border-b border-slate-100 pb-2 text-sm dark:border-white/10"
                      >
                        <span className="text-slate-800 dark:text-slate-200">{snapshot.name}</span>
                        <span className="text-slate-500 dark:text-slate-400">
                          {new Date(snapshot.created_at).toLocaleString()}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-slate-500 dark:text-slate-400">No snapshots recorded.</p>
                )}
              </section>

              <section className="space-y-2">
                <h3 className="font-medium text-slate-900 dark:text-white">Recent metrics</h3>
                {metrics.filter((metric) => metric.vm_id === selectedVM.id).slice(0, 5).length ? (
                  <ul className="space-y-2">
                    {metrics.filter((metric) => metric.vm_id === selectedVM.id).slice(0, 5).map((metric) => (
                      <li
                        key={metric.id}
                        className="flex justify-between gap-4 border-b border-slate-100 pb-2 text-sm dark:border-white/10"
                      >
                        <span className="text-slate-600 dark:text-slate-400">
                          {new Date(metric.timestamp).toLocaleString()}
                        </span>
                        <span className="text-slate-700 dark:text-slate-300">
                          CPU {metric.cpu_percent == null ? "—" : `${metric.cpu_percent}%`} · Memory{" "}
                          {metric.memory_percent == null ? "—" : `${metric.memory_percent}%`}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-slate-500 dark:text-slate-400">No metrics recorded.</p>
                )}
              </section>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}