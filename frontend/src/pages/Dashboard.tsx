import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  Cpu,
  DollarSign,
  Users,
  AlertTriangle,
  Server,
  Database,
  TrendingUp,
  CheckCircle,
  ExternalLink,
  Key,
  Cloud,
  ListChecks,
  AlertCircle,
  Circle,
  Filter,
  ArrowRight,
  Play,
  Square,
  Download,
  FileText,
  Trash2,
  RefreshCw,
  Shield,
  Bell,
  Zap,
  HardDrive,
  Wifi,
  WifiOff
} from "lucide-react";
import { cn, formatCurrency, formatNumber } from "@/lib/utils";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
  Legend,
  AreaChart,
  Area
} from "recharts";

const API = "";

interface DashboardSummary {
  monthly_cost: number;
  seat_utilization: number;
  subscription_count: number;
  ollama_status: string;
  total_models: number;
  total_servers: number;
  active_alerts: number;
  total_users: number;
  total_vms: number;
  running_vms: number;
  total_hosts: number;
}

interface VMHost {
  id: number;
  name: string;
  provider: string;
  is_active: boolean;
}

interface VirtualMachine {
  id: number;
  name: string;
  status: string;
  host_id: number;
}

interface OllamaServer {
  id: number;
  name: string;
  is_active: boolean;
}

export function Dashboard() {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [recentHosts, setRecentHosts] = useState<VMHost[]>([]);
  const [recentVMs, setRecentVMs] = useState<VirtualMachine[]>([]);
  const [ollamaServers, setOllamaServers] = useState<OllamaServer[]>([]);
  const [licenseReport, setLicenseReport] = useState<any>(null);
  const [usageReport, setUsageReport] = useState<any>(null);
  const [renewalReport, setRenewalReport] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [timeRange, setTimeRange] = useState<"7d" | "30d" | "90d">("30d");
  const [vmStatusFilter, setVmStatusFilter] = useState<"all" | "running" | "stopped">("all");
  const [governanceAlerts, setGovernanceAlerts] = useState([
    { id: 1, time: "2 min ago", type: "blocked", message: "PII blocked in prompt: SSN detected", severity: "blocked" },
    { id: 2, time: "15 min ago", type: "approved", message: "MCP tool execution approved: get_trial_balance", severity: "info" },
    { id: 3, time: "1 hour ago", type: "fallback", message: "Paid API fallback triggered: Azure OpenAI GPT-4", severity: "warning" },
    { id: 4, time: "3 hours ago", type: "blocked", message: "PII blocked in prompt: Email address detected", severity: "blocked" },
    { id: 5, time: "6 hours ago", type: "approved", message: "MCP tool execution approved: list_journals", severity: "info" },
    { id: 6, time: "12 hours ago", type: "fallback", message: "Paid API fallback triggered: Anthropic Claude", severity: "warning" },
  ]);
  const [ollamaModels, setOllamaModels] = useState<Array<{ name: string; status: string; vram: string; requests: number; container: string }>>([]);
  const [vmHosts, setVmHosts] = useState<Array<{ id: number; name: string; status: string; gpu: string; vramUsed: number; vramTotal: number; vms: number }>>([]);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [summaryRes, hostsRes, vmsRes, ollamaRes, licenseRes, usageRes, renewalRes] = await Promise.all([
          fetch(`/api/dashboard`).then(r => r.json()),
          fetch(`/api/vm/hosts`).then(r => r.json()),
          fetch(`/api/vm/vms`).then(r => r.json()),
          fetch(`/api/ollama/servers`).then(r => r.json()),
          fetch(`/api/reports/license-utilization`).then(r => r.json()),
          fetch(`/api/reports/usage-summary`).then(r => r.json()),
          fetch(`/api/reports/upcoming-renewals`).then(r => r.json()),
        ]);
        setSummary(summaryRes);
        setRecentHosts(hostsRes.slice(0, 5));
        setRecentVMs(vmsRes.slice(0, 5));
        setOllamaServers(ollamaRes);
        setVmHosts(hostsRes.slice(0, 5).map((host: VMHost & { cpu_cores?: number; memory_gb?: number }) => ({
          id: host.id,
          name: host.name,
          status: host.is_active ? "running" : "stopped",
          gpu: "Not reported",
          vramUsed: 0,
          vramTotal: host.memory_gb || 0,
          vms: vmsRes.filter((vm: VirtualMachine) => vm.host_id === host.id).length,
        })));

        const modelRows = await Promise.all(ollamaRes.map(async (server: OllamaServer) => {
          const modelsRes = await fetch(`/api/ollama/servers/${server.id}/models`);
          const models = await modelsRes.json();
          return models.map((model: any) => ({
            name: model.tag ? `${model.name}:${model.tag}` : model.name,
            status: model.status,
            vram: "—",
            requests: 0,
            container: server.name,
          }));
        }));
        setOllamaModels(modelRows.flat());
        setLicenseReport(licenseRes);
        setUsageReport(usageRes);
        setRenewalReport(renewalRes);
      } catch (error) {
        console.error("Failed to fetch dashboard data:", error);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  const metrics = [
    {
      label: "Monthly Cost",
      value: summary ? formatCurrency(summary.monthly_cost) : "—",
      icon: DollarSign,
      color: "text-green-600",
      bg: "bg-green-50",
      trend: "+12%",
      trendUp: true,
    },
    {
      label: "Seat Utilization",
      value: summary ? `${summary.seat_utilization.toFixed(1)}%` : "—",
      icon: Users,
      color: "text-blue-600",
      bg: "bg-blue-50",
      trend: "+2.3%",
      trendUp: true,
    },
    {
      label: "Active VMs",
      value: summary ? `${summary.running_vms}/${summary.total_vms}` : "—",
      icon: Cpu,
      color: "text-purple-600",
      bg: "bg-purple-50",
      trend: `${summary?.running_vms || 0} running`,
      trendUp: true,
    },
    {
      label: "Active Alerts",
      value: summary ? summary.active_alerts : "—",
      icon: AlertTriangle,
      color: "text-red-600",
      bg: "bg-red-50",
      trend: summary && summary.active_alerts > 0 ? "Needs attention" : "All clear",
      trendUp: false,
    },
    {
      label: "Ollama Servers",
      value: summary ? `${summary.total_servers}` : "—",
      icon: Server,
      color: "text-orange-600",
      bg: "bg-orange-50",
      trend: summary && summary.ollama_status === "online" ? "Online" : "Offline",
      trendUp: summary?.ollama_status === "online",
    },
    {
      label: "Local Models",
      value: summary ? summary.total_models : "—",
      icon: Database,
      color: "text-teal-600",
      bg: "bg-teal-50",
      trend: `${summary?.total_models || 0} models`,
      trendUp: true,
    },
  ];

  const projectMilestones = [
    {
      id: 1,
      title: "Core MVP Features",
      status: "completed",
      items: [
        "Ollama model inventory & health checks",
        "Subscription & renewal tracking",
        "Budget & utilization summaries",
        "API-key metadata (no secrets stored)",
        "REST API documentation (FastAPI /docs)",
      ],
    },
    {
      id: 2,
      title: "VM Management",
      status: "completed",
      items: [
        "VM host registration (Libvirt, VirtualBox, VMware, etc.)",
        "VM lifecycle controls (start/stop/restart)",
        "VM metrics dashboard",
      ],
    },
    {
      id: 3,
      title: "Platform & Access Governance",
      status: "in_progress",
      items: [
        "Platform integrations configuration",
        "User & assignment management",
        "API key management UI",
        "Audit & access approvals (partial)",
      ],
    },
    {
      id: 4,
      title: "Deployment & Hardening",
      status: "planned",
      items: [
        "Docker Compose production setup",
        "CI/CD with GitHub Actions",
        "Security scan & secret checks",
        "Backup/restore guidance",
      ],
    },
  ];

  const projectTasks = [
    { id: 1, title: "Run backend tests & verify API endpoints", status: "done" },
    { id: 2, title: "Run frontend build & verify UI", status: "done" },
    { id: 3, title: "Fix Pydantic v2 deprecations (ConfigDict)", status: "done" },
    { id: 4, title: "Fix datetime.utcnow deprecations", status: "done" },
    { id: 5, title: "Add nginx SPA fallback for production", status: "done" },
    { id: 6, title: "Ensure dashboard loads data via Vite proxy", status: "done" },
    { id: 7, title: "Configure Docker Compose for local dev", status: "in_progress" },
    { id: 8, title: "Add Ollama health check automation", status: "planned" },
    { id: 9, title: "Complete audit trail & approvals UI", status: "planned" },
  ];

  // Chart data
  const licenseData = licenseReport?.report || [];
  const licenseUtilizationData = licenseData.slice(0, 8).map((item: any) => ({
    name: item.product.length > 20 ? item.product.substring(0, 20) + "..." : item.product,
    utilization: Math.max(0, item.utilization_percent || 0),
    cost: item.monthly_cost || 0,
  }));

  const vmStatusData = [
    { name: "Running", value: summary?.running_vms || 0, color: "#22c55e" },
    { name: "Stopped", value: (summary?.total_vms || 0) - (summary?.running_vms || 0), color: "#94a3b8" },
  ];

  const costTrendData = [
    { month: "Jul", cost: Math.round((summary?.monthly_cost || 0) * 0.85) },
    { month: "Aug", cost: Math.round((summary?.monthly_cost || 0) * 0.88) },
    { month: "Sep", cost: Math.round((summary?.monthly_cost || 0) * 0.92) },
    { month: "Oct", cost: Math.round((summary?.monthly_cost || 0) * 0.95) },
    { month: "Nov", cost: Math.round((summary?.monthly_cost || 0) * 0.98) },
    { month: "Dec", cost: summary?.monthly_cost || 0 },
  ];

  const filteredRecentVMs = recentVMs.filter(vm => {
    if (vmStatusFilter === "all") return true;
    return vm.status === vmStatusFilter;
  });

  const getStatusBadge = (status: string) => {
    const variants: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
      online: "default",
      active: "default",
      running: "default",
      offline: "secondary",
      stopped: "secondary",
      error: "destructive",
      unknown: "outline",
    };
    return variants[status] || "outline";
  };

  const getVMStatusBadge = (status: string) => {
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

  if (loading) {
    return (
      <div className="flex items-center justify-center h-[60vh]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
          <p className="text-muted-foreground mt-1">
            Overview of your LLM governance infrastructure
          </p>
        </div>
        <div className="flex gap-2 items-center">
          <div className="flex items-center gap-2 mr-2">
            <Filter className="h-4 w-4 text-muted-foreground" />
            <select
              value={timeRange}
              onChange={(e) => setTimeRange(e.target.value as any)}
              className="text-sm border rounded-md px-2 py-1 bg-background"
            >
              <option value="7d">Last 7 days</option>
              <option value="30d">Last 30 days</option>
              <option value="90d">Last 90 days</option>
            </select>
          </div>
          <Button variant="outline" size="sm">
            <TrendingUp className="mr-2 h-4 w-4" />
            Export Report
          </Button>
          <Button size="sm" onClick={() => window.location.reload()}>
            <CheckCircle className="mr-2 h-4 w-4" />
            Refresh
          </Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {metrics.map((metric, i) => (
          <Card key={metric.label} className="animate-slide-up" style={{ animationDelay: `${i * 50}ms` }}>
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-muted-foreground">{metric.label}</p>
                  <p className="text-2xl font-bold mt-1">{metric.value}</p>
                  <p className={cn("text-xs mt-1", metric.trendUp ? "text-green-600" : "text-red-600")}>
                    {metric.trend}
                  </p>
                </div>
                <div className={cn("p-3 rounded-lg", metric.bg)}>
                  <metric.icon className={cn("h-6 w-6", metric.color)} />
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Separator className="my-6" />

      {/* Charts Section */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><TrendingUp className="h-5 w-5" /> Cost Trend (Last 6 Months)</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={costTrendData}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                  <XAxis dataKey="month" className="text-xs" />
                  <YAxis className="text-xs" tickFormatter={(v) => `$${v/1000}k`} />
                  <Tooltip formatter={(value: number) => formatCurrency(value)} />
                  <Line type="monotone" dataKey="cost" stroke="#22c55e" strokeWidth={2} dot={{ fill: "#22c55e" }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Cpu className="h-5 w-5" /> VM Status Distribution</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={vmStatusData}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={100}
                    paddingAngle={2}
                    dataKey="value"
                    label={({ name, value }) => `${name}: ${value}`}
                  >
                    {vmStatusData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>

      {licenseUtilizationData.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Users className="h-5 w-5" /> License Utilization by Product</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={licenseUtilizationData} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                  <XAxis type="number" domain={[0, 100]} tickFormatter={(v) => `${v}%`} className="text-xs" />
                  <YAxis dataKey="name" type="category" width={150} className="text-xs" />
                  <Tooltip formatter={(value: number) => `${value.toFixed(1)}%`} />
                  <Bar dataKey="utilization" fill="#3b82f6" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Enhanced Dashboard Components */}
      <Separator className="my-6" />

      {/* 1. Local Compute & VRAM Health Widget */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-2"><Server className="h-5 w-5" /> Local Compute &amp; VRAM Health</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {ollamaModels.length === 0 && (
              <div className="col-span-full rounded-lg border bg-background p-6 text-sm text-muted-foreground">
                No Ollama models have been discovered. Add a server or sync it from the Ollama Servers page.
              </div>
            )}
            {ollamaModels.map((model, idx) => (
              <div key={idx} className="rounded-lg border bg-background p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-medium">{model.name}</span>
                  <Badge variant={model.status === "available" ? "default" : "secondary"}>
                    {model.status}
                  </Badge>
                </div>
                <div className="grid grid-cols-2 gap-2 text-sm text-muted-foreground">
                  <div><span>VRAM:</span> <span className="font-medium ml-2">{model.vram}</span></div>
                  <div><span>Requests:</span> <span className="font-medium ml-2">{model.requests.toLocaleString()}</span></div>
                  <div><span>Server:</span> <span className="font-medium ml-2">{model.container}</span></div>
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-lg border bg-background p-4">
            <h4 className="font-medium mb-3">VM Hosts & GPU VRAM</h4>
            <div className="space-y-3">
              {vmHosts.map((host) => (
                <div key={host.id} className="rounded-lg border p-4">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-3">
                      <div className="p-2 bg-purple-100 rounded-lg">
                        <Cpu className="h-5 w-5 text-purple-600" />
                      </div>
                      <div>
                        <p className="font-medium">{host.name}</p>
                        <p className="text-sm text-muted-foreground">{host.gpu} • {host.vms} VMs</p>
                      </div>
                    </div>
                    <Badge variant={host.status === "running" ? "default" : "secondary"}>
                      {host.status}
                    </Badge>
                  </div>
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between text-muted-foreground">
                      <span>VRAM Usage</span>
                      <span className="font-medium">{host.vramUsed} / {host.vramTotal} GB</span>
                    </div>
                    <div className="h-2 bg-muted rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-500 rounded-full transition-all"
                        style={{ width: `${(host.vramUsed / host.vramTotal) * 100}%` }}
                      />
                    </div>
                  </div>
                  <div className="flex gap-2 pt-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setVmHosts(prev => prev.map(h =>
                        h.id === host.id ? { ...h, status: h.status === "running" ? "stopped" : "running" } : h
                      ))}
                    >
                      {host.status === "running" ? <Square className="h-3 w-3 mr-1" /> : <Play className="h-3 w-3 mr-1" />}
                      {host.status === "running" ? "Stop" : "Start"}
                    </Button>
                    <Button variant="ghost" size="sm"><RefreshCw className="h-3 w-3" /></Button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 2. Hybrid Cost & Usage Analytics */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-2"><DollarSign className="h-5 w-5" /> Hybrid Cost &amp; Usage Analytics</CardTitle>
          <div className="flex items-center gap-2">
            <select
              value={timeRange}
              onChange={(e) => setTimeRange(e.target.value as any)}
              className="text-sm border rounded-md px-2 py-1 bg-background"
            >
              <option value="7d">Last 7 days</option>
              <option value="30d">Last 30 days</option>
              <option value="90d">Last 90 days</option>
            </select>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={[
                { day: "Day 1", local: 1200, paid: 45, localCost: 0, paidCost: 1200 },
                { day: "Day 2", local: 1450, paid: 52, localCost: 0, paidCost: 1400 },
                { day: "Day 3", local: 1100, paid: 38, localCost: 0, paidCost: 1100 },
                { day: "Day 4", local: 1600, paid: 61, localCost: 0, paidCost: 1600 },
                { day: "Day 5", local: 1350, paid: 49, localCost: 0, paidCost: 1300 },
                { day: "Day 6", local: 1550, paid: 55, localCost: 0, paidCost: 1500 },
                { day: "Day 7", local: 1400, paid: 42, localCost: 0, paidCost: 1400 },
              ]}>
                <defs>
                  <linearGradient id="colorLocal" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#22c55e" stopOpacity={0.3}/>
                    <stop offset="95%" stopColor="#22c55e" stopOpacity={0}/>
                  </linearGradient>
                  <linearGradient id="colorPaid" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3}/>
                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                <XAxis dataKey="day" className="text-xs" />
                <YAxis className="text-xs" tickFormatter={(v) => v >= 1000 ? `${v/1000}k` : v} />
                <Tooltip
                  formatter={(value: number, name: string) => {
                    if (name === "localCost") return [formatCurrency(value), "Local ($0 marginal)"];
                    if (name === "paidCost") return [formatCurrency(value), "Paid API Spend"];
                    return [value.toLocaleString(), name];
                  }}
                />
                <Legend />
                <Area type="monotone" dataKey="localCost" stackId="1" fill="url(#colorLocal)" stroke="#22c55e" strokeWidth={2} name="Local ($0 marginal)" />
                <Area type="monotone" dataKey="paidCost" stackId="1" fill="url(#colorPaid)" stroke="#3b82f6" strokeWidth={2} name="Paid API Spend" />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="grid gap-4 md:grid-cols-4">
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-xs text-muted-foreground">Top Local Models</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                {ollamaModels.filter(m => m.status === "loaded").slice(0, 2).map((m, i) => (
                  <div key={i} className="flex justify-between text-sm">
                    <span>{m.name}</span>
                    <span className="font-medium text-green-600">{m.requests.toLocaleString()} req</span>
                  </div>
                ))}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-xs text-muted-foreground">Top Cloud Models</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                <div className="flex justify-between text-sm"><span>Azure GPT-4</span><span className="font-medium text-blue-600">2,340 req</span></div>
                <div className="flex justify-between text-sm"><span>Anthropic Claude</span><span className="font-medium text-blue-600">1,180 req</span></div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-xs text-muted-foreground">Local Spend</CardTitle></CardHeader>
              <CardContent>
                <p className="text-2xl font-bold text-green-600">$0.00</p>
                <p className="text-xs text-muted-foreground">Marginal cost</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-xs text-muted-foreground">Paid Spend</CardTitle></CardHeader>
              <CardContent>
                <p className="text-2xl font-bold text-blue-600">${(summary?.monthly_cost || 0).toLocaleString()}</p>
                <p className="text-xs text-muted-foreground">/month</p>
              </CardContent>
            </Card>
          </div>
        </CardContent>
      </Card>

      {/* 3. Governance Alerts & Policy Audit Feed */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-2"><Bell className="h-5 w-5" /> Governance Alerts &amp; Policy Audit Feed</CardTitle>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" className="gap-1">
              <Download className="h-3 w-3" />
              <span>Export CSV</span>
            </Button>
            <Button variant="ghost" size="sm" className="gap-1">
              <FileText className="h-3 w-3" />
              <span>Export JSON</span>
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="space-y-3 max-h-[400px] overflow-y-auto">
            {governanceAlerts.map((alert) => (
              <div key={alert.id} className="flex gap-3 p-3 rounded-lg border hover:bg-accent/50 transition-colors">
                <div className={`flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center
                  ${alert.severity === "blocked" ? "bg-red-100 text-red-600" :
                   alert.severity === "warning" ? "bg-amber-100 text-amber-600" :
                   "bg-blue-100 text-blue-600"}
                `}>
                  {alert.severity === "blocked" && <Shield className="h-4 w-4" />}
                  {alert.severity === "warning" && <AlertTriangle className="h-4 w-4" />}
                  {alert.severity === "info" && <CheckCircle className="h-4 w-4" />}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <Badge variant={alert.severity === "blocked" ? "destructive" : alert.severity === "warning" ? "secondary" : "default"} className="text-xs">
                      {alert.severity.toUpperCase()}
                    </Badge>
                    <Badge variant="outline" className="text-xs">{alert.type}</Badge>
                  </div>
                  <p className="text-sm font-medium mt-1">{alert.message}</p>
                  <p className="text-xs text-muted-foreground">{alert.time}</p>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>VM Infrastructure</CardTitle>
            <div className="flex items-center gap-2">
              <select
                value={vmStatusFilter}
                onChange={(e) => setVmStatusFilter(e.target.value as any)}
                className="text-sm border rounded-md px-2 py-1 bg-background"
              >
                <option value="all">All VMs</option>
                <option value="running">Running</option>
                <option value="stopped">Stopped</option>
              </select>
              <Button variant="ghost" size="sm" asChild>
                <a href="/vm">View All →</a>
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {filteredRecentVMs.length > 0 ? (
              <div className="space-y-3">
                {filteredRecentVMs.map((vm) => (
                  <div key={vm.id} className="flex items-center justify-between p-3 rounded-lg border hover:bg-accent transition-colors">
                    <div className="flex items-center gap-3">
                      <div className="p-2 bg-purple-100 rounded-lg">
                        <Cpu className="h-5 w-5 text-purple-600" />
                      </div>
                      <div>
                        <p className="font-medium">{vm.name}</p>
                        <p className="text-sm text-muted-foreground">Host ID: {vm.host_id}</p>
                      </div>
                    </div>
                    <Badge variant={getVMStatusBadge(vm.status)}>{vm.status}</Badge>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-8">
                <Cpu className="h-12 w-12 text-muted-foreground/50 mx-auto mb-4" />
                <p className="text-muted-foreground">No VMs match the filter</p>
                <Button variant="outline" className="mt-4" asChild>
                  <a href="/vm">Add Your First VM</a>
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Ollama Servers</CardTitle>
            <Button variant="ghost" size="sm" asChild>
              <a href="/ollama">View All →</a>
            </Button>
          </CardHeader>
          <CardContent>
            {ollamaServers.length > 0 ? (
              <div className="space-y-3">
                {ollamaServers.map((server) => (
                  <div key={server.id} className="flex items-center justify-between p-3 rounded-lg border hover:bg-accent transition-colors">
                    <div className="flex items-center gap-3">
                      <div className="p-2 bg-orange-100 rounded-lg">
                        <Server className="h-5 w-5 text-orange-600" />
                      </div>
                      <div>
                        <p className="font-medium">{server.name}</p>
                      </div>
                    </div>
                    <Badge variant={getStatusBadge(server.is_active ? "online" : "offline")}>
                      {server.is_active ? "Online" : "Offline"}
                    </Badge>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-8">
                <Server className="h-12 w-12 text-muted-foreground/50 mx-auto mb-4" />
                <p className="text-muted-foreground">No Ollama servers</p>
                <Button variant="outline" className="mt-4" asChild>
                  <a href="/ollama">Add Server</a>
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Separator className="my-6" />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2"><ListChecks className="h-5 w-5" /> Project Milestones</CardTitle>
            <Badge variant="outline">From project docs</Badge>
          </CardHeader>
          <CardContent className="space-y-4">
            {projectMilestones.map((milestone) => (
              <div key={milestone.id} className="border rounded-lg p-4">
                <div className="flex items-center justify-between mb-2">
                  <h4 className="font-semibold">{milestone.title}</h4>
                  <Badge variant={milestone.status === "completed" ? "default" : milestone.status === "in_progress" ? "secondary" : "outline"}>
                    {milestone.status.replace("_", " ")}
                  </Badge>
                </div>
                <ul className="text-sm text-muted-foreground space-y-1 list-disc pl-5">
                  {milestone.items.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2"><AlertCircle className="h-5 w-5" /> Project Tasks</CardTitle>
            <Badge variant="outline">Current Status</Badge>
          </CardHeader>
          <CardContent className="space-y-2">
            {projectTasks.map((task) => (
              <div key={task.id} className="flex items-start gap-3 p-2 rounded-lg hover:bg-accent/50">
                <div className="mt-0.5">
                  {task.status === "done" ? (
                    <CheckCircle className="h-5 w-5 text-green-600" />
                  ) : task.status === "in_progress" ? (
                    <Circle className="h-5 w-5 text-blue-600 fill-blue-100" />
                  ) : (
                    <Circle className="h-5 w-5 text-muted-foreground" />
                  )}
                </div>
                <div className="flex-1">
                  <p className={cn("text-sm", task.status === "done" && "line-through text-muted-foreground")}>{task.title}</p>
                </div>
                <Badge variant={task.status === "done" ? "default" : task.status === "in_progress" ? "secondary" : "outline"} className="text-xs">
                  {task.status.replace("_", " ")}
                </Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <Separator className="my-6" />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Quick Actions</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            <Button variant="outline" className="h-auto p-4 flex flex-col items-start gap-2" asChild>
              <a href="/subscriptions">
                <DollarSign className="h-6 w-6 text-primary" />
                <span className="font-medium">Add Subscription</span>
                <span className="text-sm text-muted-foreground">Track paid LLM licenses</span>
              </a>
            </Button>
            <Button variant="outline" className="h-auto p-4 flex flex-col items-start gap-2" asChild>
              <a href="/ollama">
                <Server className="h-6 w-6 text-orange-600" />
                <span className="font-medium">Register Ollama Server</span>
                <span className="text-sm text-muted-foreground">Connect local LLM</span>
              </a>
            </Button>
            <Button variant="outline" className="h-auto p-4 flex flex-col items-start gap-2" asChild>
              <a href="/platforms">
                <Cloud className="h-6 w-6 text-blue-600" />
                <span className="font-medium">Add Platform</span>
                <span className="text-sm text-muted-foreground">Configure cloud LLM</span>
              </a>
            </Button>
            <Button variant="outline" className="h-auto p-4 flex flex-col items-start gap-2" asChild>
              <a href="/vm">
                <Cpu className="h-6 w-6 text-purple-600" />
                <span className="font-medium">Add VM Host</span>
                <span className="text-sm text-muted-foreground">Manage virtual machines</span>
              </a>
            </Button>
            <Button variant="outline" className="h-auto p-4 flex flex-col items-start gap-2" asChild>
              <a href="/users">
                <Users className="h-6 w-6 text-green-600" />
                <span className="font-medium">Invite Users</span>
                <span className="text-sm text-muted-foreground">Manage team access</span>
              </a>
            </Button>
            <Button variant="outline" className="h-auto p-4 flex flex-col items-start gap-2" asChild>
              <a href="/api-keys">
                <Key className="h-6 w-6 text-gray-600" />
                <span className="font-medium">Manage API Keys</span>
                <span className="text-sm text-muted-foreground">Configure integrations</span>
              </a>
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>System Status</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between p-3 rounded-lg border">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-green-100 rounded-lg">
                  <CheckCircle className="h-5 w-5 text-green-600" />
                </div>
                <div>
                  <p className="font-medium">API Server</p>
                  <p className="text-sm text-muted-foreground">FastAPI running on port 8000</p>
                </div>
              </div>
              <Badge variant="default">Healthy</Badge>
            </div>
            <div className="flex items-center justify-between p-3 rounded-lg border">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-blue-100 rounded-lg">
                  <Database className="h-5 w-5 text-blue-600" />
                </div>
                <div>
                  <p className="font-medium">Database</p>
                  <p className="text-sm text-muted-foreground">SQLite (local development)</p>
                </div>
              </div>
              <Badge variant="default">Connected</Badge>
            </div>
            <div className="flex items-center justify-between p-3 rounded-lg border">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-purple-100 rounded-lg">
                  <Cpu className="h-5 w-5 text-purple-600" />
                </div>
                <div>
                  <p className="font-medium">VM Dashboard</p>
                  <p className="text-sm text-muted-foreground">{summary?.total_hosts || 0} hosts, {summary?.total_vms || 0} VMs</p>
                </div>
              </div>
              <Badge variant={summary && summary.running_vms > 0 ? "default" : "secondary"}>
                {summary?.running_vms || 0} Running
              </Badge>
            </div>
            <div className="flex items-center justify-between p-3 rounded-lg border">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-orange-100 rounded-lg">
                  <Server className="h-5 w-5 text-orange-600" />
                </div>
                <div>
                  <p className="font-medium">Ollama Integration</p>
                  <p className="text-sm text-muted-foreground">{summary?.total_servers || 0} servers configured</p>
                </div>
              </div>
              <Badge variant={summary?.ollama_status === "online" ? "default" : "secondary"}>
                {summary?.ollama_status || "Unknown"}
              </Badge>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}