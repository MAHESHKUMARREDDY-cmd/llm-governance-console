import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Cpu,
  Server,
  Database,
  HardDrive,
  Plus,
  Search,
  Filter,
  Play,
  Square,
  RotateCcw,
  Trash2,
  Edit,
  Eye,
  Activity,
  Wifi,
  WifiOff
} from "lucide-react";
import { cn, formatNumber } from "@/lib/utils";
import { VMOrchestrationPanel } from "@/components/vm/VMOrchestrationPanel";

const API = "";

const PROVIDERS = [
  "libvirt", "virtualbox", "vmware", "hyper_v",
  "aws_ec2", "azure_vm", "gcp_compute",
  "digitalocean", "proxmox", "custom"
];

const VM_STATUSES = [
  "running", "stopped", "paused", "starting",
  "stopping", "error", "creating", "deleting", "unknown"
];

interface VMHost {
  id: number;
  name: string;
  provider: string;
  endpoint: string | null;
  username: string | null;
  cpu_cores: number | null;
  memory_gb: number | null;
  storage_gb: number | null;
  is_active: boolean;
  last_sync_at: string | null;
  created_at: string;
}

interface VirtualMachine {
  id: number;
  host_id: number;
  name: string;
  uuid: string | null;
  status: string;
  vcpu: number | null;
  memory_mb: number | null;
  disk_gb: number | null;
  os_type: string | null;
  os_version: string | null;
  ip_address: string | null;
  auto_start: boolean;
  created_at: string;
  last_seen_at: string | null;
  host?: VMHost;
}

interface VMSnapshot {
  id: number;
  vm_id: number;
  name: string;
  description: string | null;
  size_bytes: number | null;
  state: string | null;
  created_at: string;
}

interface VMMetric {
  id: number;
  host_id: number;
  vm_id: number | null;
  timestamp: string;
  cpu_percent: number | null;
  memory_percent: number | null;
  disk_read_bytes: number | null;
  disk_write_bytes: number | null;
  net_rx_bytes: number | null;
  net_tx_bytes: number | null;
}

interface VMDashboardSummary {
  total_hosts: number;
  total_vms: number;
  running_vms: number;
  stopped_vms: number;
  total_vcpu: number;
  total_memory_gb: number;
  total_disk_gb: number;
  providers: Record<string, number>;
}

export function VMDashboard() {
  const [summary, setSummary] = useState<VMDashboardSummary | null>(null);
  const [hosts, setHosts] = useState<VMHost[]>([]);
  const [vms, setVMs] = useState<VirtualMachine[]>([]);
  const [snapshots, setSnapshots] = useState<VMSnapshot[]>([]);
  const [metrics, setMetrics] = useState<VMMetric[]>([]);
  const [selectedVM, setSelectedVM] = useState<VirtualMachine | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("overview");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [hostFilter, setHostFilter] = useState("");

  const [showHostDialog, setShowHostDialog] = useState(false);
  const [editingHost, setEditingHost] = useState<VMHost | null>(null);
  const [hostForm, setHostForm] = useState({
    name: "",
    provider: "libvirt",
    endpoint: "",
    username: "",
    password: "",
    cpu_cores: "",
    memory_gb: "",
    storage_gb: "",
  });

  const [showVMDialog, setShowVMDialog] = useState(false);
  const [editingVM, setEditingVM] = useState<VirtualMachine | null>(null);
  const [vmForm, setVMForm] = useState({
    host_id: "",
    name: "",
    vcpu: "",
    memory_mb: "",
    disk_gb: "",
    os_type: "",
    os_version: "",
    auto_start: false,
  });

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [summaryRes, hostsRes, vmsRes, metricsRes] = await Promise.all([
        fetch(`/api/vm/dashboard`).then(r => r.json()),
        fetch(`/api/vm/hosts`).then(r => r.json()),
        fetch(`/api/vm/vms`).then(r => r.json()),
        fetch(`/api/vm/metrics`).then(r => r.json()),
      ]);
      setSummary(summaryRes);
      setHosts(hostsRes);
      setVMs(vmsRes);
      setMetrics(metricsRes);
    } catch (error) {
      console.error("Failed to fetch VM data:", error);
    } finally {
      setLoading(false);
    }
  };

  const openVMDetails = async (vm: VirtualMachine) => {
    setSelectedVM(vm);
    setDetailsLoading(true);
    try {
      const [snapshotResponse, metricsResponse] = await Promise.all([
        fetch(`/api/vm/vms/${vm.id}/snapshots`),
        fetch(`/api/vm/metrics?vm_id=${vm.id}`),
      ]);
      if (!snapshotResponse.ok || !metricsResponse.ok) {
        throw new Error("Unable to load VM details");
      }
      const [snapshotData, metricsData] = await Promise.all([
        snapshotResponse.json(),
        metricsResponse.json(),
      ]);
      setSnapshots(snapshotData);
      setMetrics(current => [
        ...metricsData,
        ...current.filter(metric => metric.vm_id !== vm.id),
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
    const url = editingHost
      ? `/api/vm/hosts/${editingHost.id}`
      : `/api/vm/hosts`;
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
    const url = editingVM
      ? `/api/vm/vms/${editingVM.id}`
      : `/api/vm/vms`;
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
    setHostForm({
      name: "",
      provider: "libvirt",
      endpoint: "",
      username: "",
      password: "",
      cpu_cores: "",
      memory_gb: "",
      storage_gb: "",
    });
  };

  const resetVMForm = () => {
    setEditingVM(null);
    setVMForm({
      host_id: "",
      name: "",
      vcpu: "",
      memory_mb: "",
      disk_gb: "",
      os_type: "",
      os_version: "",
      auto_start: false,
    });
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

  const filteredVMs = vms.filter(vm => {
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

  const getHostStatusBadge = (active: boolean) => active ? "default" : "secondary";

  if (loading) {
    return (
      <div className="flex items-center justify-center h-[60vh]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <VMOrchestrationPanel />
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">VM Management</h1>
          <p className="text-muted-foreground mt-1">
            Manage virtual machines across multiple hypervisors and cloud providers
          </p>
        </div>
        <div className="flex gap-2">
          <Dialog open={showHostDialog} onOpenChange={setShowHostDialog}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="mr-2 h-4 w-4" />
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
                    <Input id="name" value={hostForm.name} onChange={e => setHostForm({...hostForm, name: e.target.value})} placeholder="Production Cluster" required />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="provider">Provider</Label>
                    <Select value={hostForm.provider} onValueChange={v => setHostForm({...hostForm, provider: v})}>
                      <SelectTrigger><SelectValue placeholder="Select provider" /></SelectTrigger>
                      <SelectContent>
                        {PROVIDERS.map(p => <SelectItem key={p} value={p}>{p.replace("_", " ").toUpperCase()}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="endpoint">Endpoint (optional)</Label>
                    <Input id="endpoint" value={hostForm.endpoint} onChange={e => setHostForm({...hostForm, endpoint: e.target.value})} placeholder="qemu:///system or vCenter URL" />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="username">Username (optional)</Label>
                    <Input id="username" value={hostForm.username} onChange={e => setHostForm({...hostForm, username: e.target.value})} placeholder="root or administrator" />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="password">Password (optional)</Label>
                    <Input id="password" type="password" value={hostForm.password} onChange={e => setHostForm({...hostForm, password: e.target.value})} placeholder="Leave blank to keep current" />
                  </div>
                  <div className="grid grid-cols-3 gap-4">
                    <div className="grid gap-2">
                      <Label htmlFor="cpu_cores">CPU Cores</Label>
                      <Input id="cpu_cores" type="number" value={hostForm.cpu_cores} onChange={e => setHostForm({...hostForm, cpu_cores: e.target.value})} placeholder="64" />
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="memory_gb">Memory (GB)</Label>
                      <Input id="memory_gb" type="number" step="0.1" value={hostForm.memory_gb} onChange={e => setHostForm({...hostForm, memory_gb: e.target.value})} placeholder="256" />
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="storage_gb">Storage (GB)</Label>
                      <Input id="storage_gb" type="number" step="0.1" value={hostForm.storage_gb} onChange={e => setHostForm({...hostForm, storage_gb: e.target.value})} placeholder="2000" />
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
                <Plus className="mr-2 h-4 w-4" />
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
                    <Select value={vmForm.host_id} onValueChange={v => setVMForm({...vmForm, host_id: v})}>
                      <SelectTrigger><SelectValue placeholder="Select host" /></SelectTrigger>
                      <SelectContent>
                        {hosts.map(h => <SelectItem key={h.id} value={h.id.toString()}>{h.name} ({h.provider})</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="vm_name">Name</Label>
                    <Input id="vm_name" value={vmForm.name} onChange={e => setVMForm({...vmForm, name: e.target.value})} placeholder="web-server-01" required />
                  </div>
                  <div className="grid grid-cols-3 gap-4">
                    <div className="grid gap-2">
                      <Label htmlFor="vm_vcpu">vCPU</Label>
                      <Input id="vm_vcpu" type="number" value={vmForm.vcpu} onChange={e => setVMForm({...vmForm, vcpu: e.target.value})} placeholder="4" />
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="vm_memory_mb">Memory (MB)</Label>
                      <Input id="vm_memory_mb" type="number" value={vmForm.memory_mb} onChange={e => setVMForm({...vmForm, memory_mb: e.target.value})} placeholder="8192" />
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="vm_disk_gb">Disk (GB)</Label>
                      <Input id="vm_disk_gb" type="number" step="0.1" value={vmForm.disk_gb} onChange={e => setVMForm({...vmForm, disk_gb: e.target.value})} placeholder="100" />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="grid gap-2">
                      <Label htmlFor="vm_os_type">OS Type</Label>
                      <Input id="vm_os_type" value={vmForm.os_type} onChange={e => setVMForm({...vmForm, os_type: e.target.value})} placeholder="Linux" />
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="vm_os_version">OS Version</Label>
                      <Input id="vm_os_version" value={vmForm.os_version} onChange={e => setVMForm({...vmForm, os_version: e.target.value})} placeholder="Ubuntu 22.04" />
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <input type="checkbox" id="vm_auto_start" checked={vmForm.auto_start} onChange={e => setVMForm({...vmForm, auto_start: e.target.checked})} className="rounded border-input" />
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

      {summary && (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Total Hosts</p>
                  <p className="text-2xl font-bold">{summary.total_hosts}</p>
                </div>
                <div className="p-3 bg-blue-100 rounded-lg">
                  <Server className="h-6 w-6 text-blue-600" />
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Total VMs</p>
                  <p className="text-2xl font-bold">{summary.total_vms}</p>
                </div>
                <div className="p-3 bg-purple-100 rounded-lg">
                  <Cpu className="h-6 w-6 text-purple-600" />
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Running</p>
                  <p className="text-2xl font-bold text-green-600">{summary.running_vms}</p>
                </div>
                <div className="p-3 bg-green-100 rounded-lg">
                  <Activity className="h-6 w-6 text-green-600" />
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Stopped</p>
                  <p className="text-2xl font-bold text-red-600">{summary.stopped_vms}</p>
                </div>
                <div className="p-3 bg-red-100 rounded-lg">
                  <WifiOff className="h-6 w-6 text-red-600" />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="hosts">Hosts ({hosts.length})</TabsTrigger>
          <TabsTrigger value="vms">VMs ({vms.length})</TabsTrigger>
          <TabsTrigger value="metrics">Metrics</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-6">
          {summary && (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              <Card>
                <CardContent className="p-6">
                  <p className="text-sm font-medium text-muted-foreground">Total vCPU</p>
                  <p className="text-2xl font-bold">{formatNumber(summary.total_vcpu)}</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-6">
                  <p className="text-sm font-medium text-muted-foreground">Total Memory</p>
                  <p className="text-2xl font-bold">{summary.total_memory_gb.toFixed(1)} GB</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-6">
                  <p className="text-sm font-medium text-muted-foreground">Total Disk</p>
                  <p className="text-2xl font-bold">{summary.total_disk_gb.toFixed(1)} GB</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-6">
                  <p className="text-sm font-medium text-muted-foreground">Providers</p>
                  <p className="text-2xl font-bold">{Object.keys(summary.providers).length}</p>
                </CardContent>
              </Card>
            </div>
          )}

          <Card>
            <CardHeader>
              <CardTitle>Provider Distribution</CardTitle>
            </CardHeader>
            <CardContent>
              {summary && Object.entries(summary.providers).length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {Object.entries(summary.providers).map(([provider, count]) => (
                    <Badge key={provider} variant="outline" className="text-sm">
                      {provider.replace("_", " ").toUpperCase()}: {count}
                    </Badge>
                  ))}
                </div>
              ) : (
                <p className="text-muted-foreground text-center py-8">No hosts configured</p>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="hosts">
          <div className="flex flex-col sm:flex-row gap-4 mb-4">
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input placeholder="Search hosts..." value={search} onChange={e => setSearch(e.target.value)} className="pl-9" />
            </div>
          </div>
          <Card>
            <CardContent>
              {hosts.length > 0 ? (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>Provider</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>CPU Cores</TableHead>
                      <TableHead>Memory</TableHead>
                      <TableHead>Storage</TableHead>
                      <TableHead>Last Sync</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {hosts.filter(h => h.name.toLowerCase().includes(search.toLowerCase())).map(host => (
                      <TableRow key={host.id}>
                        <TableCell className="font-medium">{host.name}</TableCell>
                        <TableCell>
                          <Badge variant="outline">{host.provider.replace("_", " ").toUpperCase()}</Badge>
                        </TableCell>
                        <TableCell>
                          <Badge variant={getHostStatusBadge(host.is_active)}>
                            {host.is_active ? "Active" : "Inactive"}
                          </Badge>
                        </TableCell>
                        <TableCell>{host.cpu_cores || "—"}</TableCell>
                        <TableCell>{host.memory_gb ? `${host.memory_gb} GB` : "—"}</TableCell>
                        <TableCell>{host.storage_gb ? `${host.storage_gb} GB` : "—"}</TableCell>
                        <TableCell>{host.last_sync_at ? new Date(host.last_sync_at).toLocaleString() : "Never"}</TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <Button variant="ghost" size="icon" onClick={() => handleSyncHost(host.id)} title="Sync">
                              <RotateCcw className="h-4 w-4" />
                            </Button>
                            <Button variant="ghost" size="icon" onClick={() => editHost(host)} title="Edit">
                              <Edit className="h-4 w-4" />
                            </Button>
                            <Button variant="ghost" size="icon" onClick={() => handleHostDelete(host.id)} title="Delete" className="text-red-600 hover:text-red-700">
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              ) : (
                <div className="text-center py-12">
                  <Server className="h-12 w-12 text-muted-foreground/50 mx-auto mb-4" />
                  <p className="text-muted-foreground mb-4">No VM hosts configured</p>
                  <Button onClick={() => { setShowHostDialog(true); }}>
                    <Plus className="mr-2 h-4 w-4" />
                    Add Your First Host
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="vms">
          <div className="flex flex-col sm:flex-row gap-4 mb-4">
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input placeholder="Search VMs..." value={search} onChange={e => setSearch(e.target.value)} className="pl-9" />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter} className="w-40">
              <SelectTrigger><SelectValue placeholder="All Statuses" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="">All Statuses</SelectItem>
                {VM_STATUSES.map(s => <SelectItem key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={hostFilter} onValueChange={setHostFilter} className="w-48">
              <SelectTrigger><SelectValue placeholder="All Hosts" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="">All Hosts</SelectItem>
                {hosts.map(h => <SelectItem key={h.id} value={h.id.toString()}>{h.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <Card>
            <CardContent>
              {filteredVMs.length > 0 ? (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>Host</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>vCPU</TableHead>
                      <TableHead>Memory</TableHead>
                      <TableHead>Disk</TableHead>
                      <TableHead>OS</TableHead>
                      <TableHead>IP Address</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredVMs.map(vm => {
                      const host = hosts.find(h => h.id === vm.host_id);
                      return (
                        <TableRow key={vm.id}>
                          <TableCell>
                            <button
                              type="button"
                              className="font-medium text-primary underline-offset-4 hover:underline"
                              onClick={() => openVMDetails(vm)}
                            >
                              {vm.name}
                            </button>
                          </TableCell>
                          <TableCell>{host?.name || "—"}</TableCell>
                          <TableCell>
                            <Badge variant={getStatusBadge(vm.status)}>{vm.status}</Badge>
                          </TableCell>
                          <TableCell>{vm.vcpu || "—"}</TableCell>
                          <TableCell>{vm.memory_mb ? `${(vm.memory_mb / 1024).toFixed(1)} GB` : "—"}</TableCell>
                          <TableCell>{vm.disk_gb ? `${vm.disk_gb} GB` : "—"}</TableCell>
                          <TableCell>{vm.os_type || "—"} {vm.os_version || ""}</TableCell>
                          <TableCell>{vm.ip_address || "—"}</TableCell>
                          <TableCell>
                            <div className="flex items-center gap-1">
                              <Button variant="ghost" size="icon" onClick={() => openVMDetails(vm)} title="View VM details">
                                <Eye className="h-4 w-4" />
                              </Button>
                              {vm.status !== "running" && (
                                <Button variant="ghost" size="icon" onClick={() => handleVMPower(vm.id, "start")} title="Start">
                                  <Play className="h-4 w-4" />
                                </Button>
                              )}
                              {vm.status === "running" && (
                                <Button variant="ghost" size="icon" onClick={() => handleVMPower(vm.id, "stop")} title="Stop">
                                  <Square className="h-4 w-4" />
                                </Button>
                              )}
                              <Button variant="ghost" size="icon" onClick={() => handleVMPower(vm.id, "restart")} title="Restart">
                                <RotateCcw className="h-4 w-4" />
                              </Button>
                              <Button variant="ghost" size="icon" onClick={() => editVM(vm)} title="Edit">
                                <Edit className="h-4 w-4" />
                              </Button>
                              <Button variant="ghost" size="icon" onClick={() => handleVMDelete(vm.id)} title="Delete" className="text-red-600 hover:text-red-700">
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              ) : (
                <div className="text-center py-12">
                  <Cpu className="h-12 w-12 text-muted-foreground/50 mx-auto mb-4" />
                  <p className="text-muted-foreground mb-4">No virtual machines found</p>
                  <Button onClick={() => { setShowVMDialog(true); }}>
                    <Plus className="mr-2 h-4 w-4" />
                    Add Your First VM
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="metrics">
          <Card>
            <CardHeader>
              <CardTitle>Recent Metrics</CardTitle>
            </CardHeader>
            <CardContent>
              {metrics.length > 0 ? (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Timestamp</TableHead>
                      <TableHead>Host</TableHead>
                      <TableHead>VM</TableHead>
                      <TableHead>CPU %</TableHead>
                      <TableHead>Memory %</TableHead>
                      <TableHead>Disk Read</TableHead>
                      <TableHead>Disk Write</TableHead>
                      <TableHead>Net RX</TableHead>
                      <TableHead>Net TX</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {metrics.slice(0, 50).map(metric => (
                      <TableRow key={metric.id}>
                        <TableCell>{new Date(metric.timestamp).toLocaleString()}</TableCell>
                        <TableCell>{metric.host_id}</TableCell>
                        <TableCell>{metric.vm_id || "Host-level"}</TableCell>
                        <TableCell>{metric.cpu_percent?.toFixed(1) || "—"}</TableCell>
                        <TableCell>{metric.memory_percent?.toFixed(1) || "—"}</TableCell>
                        <TableCell>{metric.disk_read_bytes ? formatNumber(metric.disk_read_bytes) : "—"}</TableCell>
                        <TableCell>{metric.disk_write_bytes ? formatNumber(metric.disk_write_bytes) : "—"}</TableCell>
                        <TableCell>{metric.net_rx_bytes ? formatNumber(metric.net_rx_bytes) : "—"}</TableCell>
                        <TableCell>{metric.net_tx_bytes ? formatNumber(metric.net_tx_bytes) : "—"}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              ) : (
                <p className="text-center py-8 text-muted-foreground">No metrics recorded yet</p>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={selectedVM !== null} onOpenChange={open => { if (!open) setSelectedVM(null); }}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{selectedVM?.name || "Virtual machine"}</DialogTitle>
          </DialogHeader>
          {selectedVM && (
            <div className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <p className="text-sm text-muted-foreground">Status</p>
                  <Badge variant={getStatusBadge(selectedVM.status)}>{selectedVM.status}</Badge>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Host</p>
                  <p>{hosts.find(host => host.id === selectedVM.host_id)?.name || "Unknown host"}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">IP address</p>
                  <p>{selectedVM.ip_address || "Not reported"}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Operating system</p>
                  <p>{[selectedVM.os_type, selectedVM.os_version].filter(Boolean).join(" ") || "Not reported"}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Resources</p>
                  <p>{selectedVM.vcpu ?? "—"} vCPU, {selectedVM.memory_mb ? `${(selectedVM.memory_mb / 1024).toFixed(1)} GB RAM` : "RAM not reported"}, {selectedVM.disk_gb ?? "—"} GB disk</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Last seen</p>
                  <p>{selectedVM.last_seen_at ? new Date(selectedVM.last_seen_at).toLocaleString() : "Not reported"}</p>
                </div>
              </div>

              <section className="space-y-2">
                <h3 className="font-medium">Guest console access</h3>
                <p className="text-sm text-muted-foreground">
                  {selectedVM.ip_address
                    ? `The guest reports ${selectedVM.ip_address}, but no console transport is configured for this host.`
                    : "No guest IP or console transport is configured for this VM."}
                  {" "}Connect a supported hypervisor and configure SSH, RDP, or a web console to open the guest session here.
                </p>
              </section>

              <section className="space-y-2">
                <h3 className="font-medium">Snapshots</h3>
                {detailsLoading ? <p className="text-sm text-muted-foreground">Loading VM details...</p> : snapshots.length ? (
                  <ul className="space-y-2">
                    {snapshots.map(snapshot => (
                      <li key={snapshot.id} className="flex items-center justify-between border-b pb-2 text-sm">
                        <span>{snapshot.name}</span>
                        <span className="text-muted-foreground">{new Date(snapshot.created_at).toLocaleString()}</span>
                      </li>
                    ))}
                  </ul>
                ) : <p className="text-sm text-muted-foreground">No snapshots recorded.</p>}
              </section>

              <section className="space-y-2">
                <h3 className="font-medium">Recent metrics</h3>
                {metrics.filter(metric => metric.vm_id === selectedVM.id).slice(0, 5).length ? (
                  <ul className="space-y-2">
                    {metrics.filter(metric => metric.vm_id === selectedVM.id).slice(0, 5).map(metric => (
                      <li key={metric.id} className="flex justify-between border-b pb-2 text-sm">
                        <span>{new Date(metric.timestamp).toLocaleString()}</span>
                        <span>CPU {metric.cpu_percent == null ? "—" : `${metric.cpu_percent}%`} · Memory {metric.memory_percent == null ? "—" : `${metric.memory_percent}%`}</span>
                      </li>
                    ))}
                  </ul>
                ) : <p className="text-sm text-muted-foreground">No metrics recorded.</p>}
              </section>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
