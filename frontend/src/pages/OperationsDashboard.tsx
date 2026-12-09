import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  Cloud,
  Cpu,
  Database,
  DollarSign,
  Download,
  Key,
  RefreshCw,
  Server,
  ShieldCheck,
  Users,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn, formatCurrency, formatNumber } from "@/lib/utils";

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
  os_type: string | null;
}

interface OllamaServer {
  id: number;
  name: string;
  url: string;
  is_active: boolean;
}

interface OllamaModel {
  id: number;
  server_id: number;
  name: string;
  tag: string | null;
  status: string;
  size_bytes: number | null;
}

interface LicenseItem {
  subscription_id: number;
  product: string;
  tier: string;
  seats_entitled: number;
  seats_active: number;
  utilization_percent: number;
  monthly_cost: number;
  renewal_date: string | null;
}

interface UsageItem {
  subscription_id: number;
  product: string;
  tokens: number;
  api_calls: number;
  cost: number;
}

interface AlertItem {
  id: number;
  severity: string;
  title: string;
  message: string;
  created_at: string;
  is_acknowledged: boolean;
}

interface RenewalItem {
  subscription_id: number;
  product: string;
  tier: string;
  renewal_date: string;
  days_until_renewal: number;
  monthly_cost: number;
}

async function getJSON<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Request failed (${response.status}): ${url}`);
  return response.json();
}

function saveCsv(rows: Array<Array<string | number>>) {
  const safeCell = (value: string | number) => {
    const text = String(value);
    const escaped = text.replaceAll('"', '""');
    return /^[=+\-@]/.test(text) ? `\t${escaped}` : escaped;
  };
  const csv = rows
    .map(row => row.map(value => `"${safeCell(value)}"`).join(","))
    .join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "llm-governance-dashboard.csv";
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const chartColors = ["#16836f", "#e0a33b", "#5682c2", "#c76152", "#718096"];

export function OperationsDashboard() {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [hosts, setHosts] = useState<VMHost[]>([]);
  const [vms, setVMs] = useState<VirtualMachine[]>([]);
  const [servers, setServers] = useState<OllamaServer[]>([]);
  const [models, setModels] = useState<OllamaModel[]>([]);
  const [licenses, setLicenses] = useState<LicenseItem[]>([]);
  const [usage, setUsage] = useState<UsageItem[]>([]);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [renewals, setRenewals] = useState<RenewalItem[]>([]);
  const [apiStatus, setApiStatus] = useState("unknown");
  const [days, setDays] = useState(30);
  const [refreshKey, setRefreshKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadDashboard() {
      setLoading(true);
      setError("");
      try {
        const [health, summaryData, hostData, vmData, serverData, licenseData, usageData, alertData, renewalData] = await Promise.all([
          getJSON<{ status: string }>("/api/health"),
          getJSON<DashboardSummary>("/api/dashboard"),
          getJSON<VMHost[]>("/api/vm/hosts"),
          getJSON<VirtualMachine[]>("/api/vm/vms"),
          getJSON<OllamaServer[]>("/api/ollama/servers"),
          getJSON<{ report: LicenseItem[] }>("/api/reports/license-utilization"),
          getJSON<{ by_subscription: UsageItem[] }>(`/api/reports/usage-summary?days=${days}`),
          getJSON<AlertItem[]>("/api/alerts?acknowledged=false&limit=8"),
          getJSON<{ report: RenewalItem[] }>("/api/reports/upcoming-renewals?days=90"),
        ]);
        const modelGroups = await Promise.all(serverData.map(server =>
          getJSON<OllamaModel[]>(`/api/ollama/servers/${server.id}/models`)
        ));

        if (cancelled) return;
        setApiStatus(health.status);
        setSummary(summaryData);
        setHosts(hostData);
        setVMs(vmData);
        setServers(serverData);
        setModels(modelGroups.flat());
        setLicenses(licenseData.report);
        setUsage(usageData.by_subscription);
        setAlerts(alertData);
        setRenewals(renewalData.report);
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : "Unable to load dashboard data.");
          setApiStatus("unavailable");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadDashboard();
    return () => { cancelled = true; };
  }, [days, refreshKey]);

  const metrics = [
    { label: "Monthly spend", value: summary ? formatCurrency(summary.monthly_cost) : "—", detail: `${summary?.subscription_count ?? 0} subscriptions`, icon: DollarSign, tone: "text-emerald-700 bg-emerald-50" },
    { label: "Seat utilization", value: summary ? `${summary.seat_utilization.toFixed(1)}%` : "—", detail: "Active seats / entitled seats", icon: Users, tone: "text-sky-700 bg-sky-50" },
    { label: "Virtual machines", value: summary ? `${summary.running_vms}/${summary.total_vms}` : "—", detail: `${summary?.total_hosts ?? 0} registered hosts`, icon: Cpu, tone: "text-amber-700 bg-amber-50" },
    { label: "Open alerts", value: summary ? String(summary.active_alerts) : "—", detail: "Unacknowledged alerts", icon: AlertTriangle, tone: "text-rose-700 bg-rose-50" },
    { label: "Ollama servers", value: summary ? String(summary.total_servers) : "—", detail: summary?.ollama_status ?? "Status unknown", icon: Server, tone: "text-orange-700 bg-orange-50" },
    { label: "Local models", value: summary ? String(summary.total_models) : "—", detail: `${summary?.total_users ?? 0} active users`, icon: Database, tone: "text-teal-700 bg-teal-50" },
  ];

  const vmStatuses = Object.entries(vms.reduce<Record<string, number>>((counts, vm) => {
    counts[vm.status] = (counts[vm.status] || 0) + 1;
    return counts;
  }, {})).map(([name, value]) => ({ name, value }));

  const exportDashboard = () => {
    const rows: Array<Array<string | number>> = [
      ["Section", "Name", "Value"],
      ["Summary", "Monthly spend", summary?.monthly_cost ?? ""],
      ["Summary", "Seat utilization percent", summary?.seat_utilization ?? ""],
      ["Summary", "VMs running", summary?.running_vms ?? ""],
      ["Summary", "VMs total", summary?.total_vms ?? ""],
      ["Summary", "Open alerts", summary?.active_alerts ?? ""],
      ...licenses.map(item => ["Subscription", item.product, `${item.seats_active}/${item.seats_entitled} seats; $${item.monthly_cost}/month`]),
      ...vms.map(vm => ["VM", vm.name, vm.status]),
      ...alerts.map(alert => ["Alert", alert.title, alert.message]),
    ];
    saveCsv(rows);
  };

  if (loading && !summary) {
    return <div className="flex min-h-[50vh] items-center justify-center text-sm text-muted-foreground">Loading live dashboard data...</div>;
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Operations Dashboard</h1>
          <p className="mt-1 text-muted-foreground">Live overview of your LLM services, subscriptions, alerts, and VM inventory.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <label className="flex items-center gap-2 rounded-md border bg-background px-3 text-sm">
            Usage window
            <select className="bg-transparent py-2 outline-none" value={days} onChange={event => setDays(Number(event.target.value))}>
              <option value={7}>7 days</option>
              <option value={30}>30 days</option>
              <option value={90}>90 days</option>
            </select>
          </label>
          <Button variant="outline" onClick={exportDashboard} disabled={!summary}>
            <Download className="mr-2 h-4 w-4" />Export CSV
          </Button>
          <Button onClick={() => setRefreshKey(value => value + 1)} disabled={loading}>
            <RefreshCw className={cn("mr-2 h-4 w-4", loading && "animate-spin")} />Refresh
          </Button>
        </div>
      </header>

      {error && <div className="rounded-md border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive" role="alert">Dashboard data is incomplete: {error}</div>}

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6" aria-label="Live summary">
        {metrics.map(({ label, value, detail, icon: Icon, tone }) => (
          <Card key={label}>
            <CardContent className="flex items-start justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="text-sm text-muted-foreground">{label}</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
                <p className="mt-1 truncate text-xs text-muted-foreground">{detail}</p>
              </div>
              <span className={cn("rounded-md p-2", tone)}><Icon className="h-5 w-5" /></span>
            </CardContent>
          </Card>
        ))}
      </section>

      <section className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-base">Subscription utilization</CardTitle>
            <Button asChild variant="ghost" size="sm"><Link to="/reports">Reports <ArrowRight className="ml-1 h-4 w-4" /></Link></Button>
          </CardHeader>
          <CardContent>
            {licenses.length ? (
              <div className="h-64" aria-label="Actual subscription seat utilization chart">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={licenses.map(item => ({ name: item.product, utilization: item.utilization_percent }))} layout="vertical" margin={{ left: 8, right: 12 }}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis type="number" domain={[0, 100]} unit="%" />
                    <YAxis dataKey="name" type="category" width={130} />
                    <Tooltip formatter={(value: number) => `${value.toFixed(1)}%`} />
                    <Bar dataKey="utilization" fill="#16836f" radius={[0, 3, 3, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : <p className="py-10 text-center text-sm text-muted-foreground">No subscription records yet. Add a subscription to see seat utilization.</p>}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-base">Recorded usage ({days} days)</CardTitle>
            <Button asChild variant="ghost" size="sm"><Link to="/reports">Usage report <ArrowRight className="ml-1 h-4 w-4" /></Link></Button>
          </CardHeader>
          <CardContent>
            {usage.length ? (
              <div className="h-64" aria-label="Recorded API calls by subscription">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={usage} margin={{ left: 8, right: 12 }}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="product" />
                    <YAxis />
                    <Tooltip formatter={(value: number, name: string) => name === "cost" ? formatCurrency(value) : formatNumber(value)} />
                    <Legend />
                    <Bar dataKey="api_calls" name="API calls" fill="#5682c2" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
                <p className="mt-2 text-xs text-muted-foreground">Token total: {formatNumber(usage.reduce((total, item) => total + item.tokens, 0))}</p>
              </div>
            ) : <p className="py-10 text-center text-sm text-muted-foreground">No usage records in this period. Usage is not estimated from sample data.</p>}
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-base">Virtual machine inventory</CardTitle>
            <Button asChild variant="outline" size="sm"><Link to="/vm">Open VM management</Link></Button>
          </CardHeader>
          <CardContent className="space-y-4">
            {!hosts.length && <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">No VM hosts are configured. This app currently stores VM inventory; real provisioning needs an enabled hypervisor integration.</div>}
            {vms.length ? (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="border-b text-left text-muted-foreground"><th className="py-2 pr-3 font-medium">VM</th><th className="py-2 pr-3 font-medium">Host</th><th className="py-2 pr-3 font-medium">OS</th><th className="py-2 font-medium">State</th></tr></thead>
                  <tbody>{vms.slice(0, 6).map(vm => (
                    <tr key={vm.id} className="border-b last:border-0">
                      <td className="py-3 pr-3 font-medium">{vm.name}</td>
                      <td className="py-3 pr-3">{hosts.find(host => host.id === vm.host_id)?.name || `Host ${vm.host_id}`}</td>
                      <td className="py-3 pr-3">{vm.os_type || "Not specified"}</td>
                      <td className="py-3"><Badge variant={vm.status === "running" ? "default" : vm.status === "error" ? "destructive" : "secondary"}>{vm.status}</Badge></td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            ) : hosts.length > 0 ? <p className="py-6 text-center text-sm text-muted-foreground">No VM inventory records. Open VM Management to review the configured host.</p> : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-base">VM state</CardTitle>
            <Cpu className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            {vmStatuses.length ? (
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={vmStatuses} dataKey="value" nameKey="name" innerRadius={45} outerRadius={76} paddingAngle={3}>
                      {vmStatuses.map((entry, index) => <Cell key={entry.name} fill={chartColors[index % chartColors.length]} />)}
                    </Pie>
                    <Tooltip />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            ) : <p className="py-10 text-center text-sm text-muted-foreground">No VM status data yet.</p>}
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-base">Ollama model inventory</CardTitle>
            <Button asChild variant="ghost" size="sm"><Link to="/ollama">Manage servers <ArrowRight className="ml-1 h-4 w-4" /></Link></Button>
          </CardHeader>
          <CardContent>
            {servers.length ? (
              <div className="space-y-3">
                {servers.slice(0, 5).map(server => (
                  <div key={server.id} className="flex items-center justify-between gap-4 border-b pb-3 last:border-0 last:pb-0">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{server.name}</p>
                      <p className="truncate text-xs text-muted-foreground">{server.url}</p>
                    </div>
                    <Badge variant={server.is_active ? "default" : "secondary"}>{server.is_active ? "Enabled" : "Disabled"}</Badge>
                  </div>
                ))}
                {models.length > 0 && (
                  <div className="space-y-2 border-t pt-3">
                    <p className="text-xs font-medium text-muted-foreground">Discovered models</p>
                    {models.slice(0, 6).map(model => (
                      <div key={model.id} className="flex items-center justify-between gap-3 text-sm">
                        <div className="min-w-0">
                          <p className="truncate font-medium">{model.name}{model.tag ? `:${model.tag}` : ""}</p>
                          <p className="text-xs text-muted-foreground">{servers.find(server => server.id === model.server_id)?.name || "Unknown server"}</p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <Badge variant={model.status === "available" ? "default" : "secondary"}>{model.status}</Badge>
                          {model.size_bytes ? <span className="text-xs text-muted-foreground">{(model.size_bytes / 1_000_000_000).toFixed(2)} GB</span> : null}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : <p className="py-8 text-center text-sm text-muted-foreground">No Ollama server configured.</p>}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-base">Upcoming renewals</CardTitle>
            <Button asChild variant="ghost" size="sm"><Link to="/subscriptions">Subscriptions <ArrowRight className="ml-1 h-4 w-4" /></Link></Button>
          </CardHeader>
          <CardContent>
            {renewals.length ? (
              <div className="space-y-3">
                {renewals.slice(0, 5).map(renewal => (
                  <div key={renewal.subscription_id} className="flex items-center justify-between gap-4 border-b pb-3 last:border-0 last:pb-0">
                    <div><p className="font-medium">{renewal.product}</p><p className="text-xs text-muted-foreground">{renewal.tier} · {new Date(`${renewal.renewal_date}T00:00:00`).toLocaleDateString()}</p></div>
                    <Badge variant={renewal.days_until_renewal <= 14 ? "destructive" : "secondary"}>{renewal.days_until_renewal} days</Badge>
                  </div>
                ))}
              </div>
            ) : <p className="py-8 text-center text-sm text-muted-foreground">No renewals due in the next 90 days.</p>}
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-base">Active alerts</CardTitle>
            <div className="flex items-center gap-2"><Badge variant={alerts.length ? "destructive" : "secondary"}>{alerts.length} open</Badge><Button asChild variant="ghost" size="sm"><Link to="/reports">Reports</Link></Button></div>
          </CardHeader>
          <CardContent>
            {alerts.length ? <div className="space-y-3">{alerts.map(alert => (
              <div key={alert.id} className="flex gap-3 border-b pb-3 last:border-0 last:pb-0">
                <AlertTriangle className={cn("mt-0.5 h-4 w-4 shrink-0", alert.severity.toLowerCase() === "critical" ? "text-destructive" : "text-amber-600")} />
                <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><p className="font-medium">{alert.title}</p><Badge variant="outline">{alert.severity}</Badge></div><p className="text-sm text-muted-foreground">{alert.message}</p><p className="mt-1 text-xs text-muted-foreground">{new Date(alert.created_at).toLocaleString()}</p></div>
              </div>
            ))}</div> : <p className="py-8 text-center text-sm text-muted-foreground">No unacknowledged alerts.</p>}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base">Service status</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between gap-3"><span className="flex items-center gap-2 text-sm"><Activity className="h-4 w-4 text-muted-foreground" />API service</span><Badge variant={apiStatus === "ok" ? "default" : "destructive"}>{apiStatus}</Badge></div>
            <div className="flex items-center justify-between gap-3"><span className="flex items-center gap-2 text-sm"><Server className="h-4 w-4 text-muted-foreground" />Ollama</span><Badge variant={summary?.ollama_status === "online" ? "default" : "secondary"}>{summary?.ollama_status || "unknown"}</Badge></div>
            <div className="flex items-center justify-between gap-3"><span className="flex items-center gap-2 text-sm"><ShieldCheck className="h-4 w-4 text-muted-foreground" />VM host records</span><Badge variant={hosts.length ? "secondary" : "outline"}>{hosts.length} configured</Badge></div>
            <p className="border-t pt-3 text-xs leading-relaxed text-muted-foreground">VM records and real hypervisor provisioning are separate. A real provider adapter and enabled host virtualization are required before create, power, or browser-console actions can be live.</p>
          </CardContent>
        </Card>
      </section>

      <section aria-label="Quick actions" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Button asChild variant="outline" className="h-auto justify-between py-4"><Link to="/vm"><span className="flex items-center gap-3"><Cpu className="h-5 w-5" /><span className="text-left"><span className="block font-medium">VM management</span><span className="block text-xs text-muted-foreground">Hosts and VM inventory</span></span></span><ArrowRight className="h-4 w-4" /></Link></Button>
        <Button asChild variant="outline" className="h-auto justify-between py-4"><Link to="/subscriptions"><span className="flex items-center gap-3"><DollarSign className="h-5 w-5" /><span className="text-left"><span className="block font-medium">Subscriptions</span><span className="block text-xs text-muted-foreground">Costs, seats, renewals</span></span></span><ArrowRight className="h-4 w-4" /></Link></Button>
        <Button asChild variant="outline" className="h-auto justify-between py-4"><Link to="/users"><span className="flex items-center gap-3"><Users className="h-5 w-5" /><span className="text-left"><span className="block font-medium">Users and access</span><span className="block text-xs text-muted-foreground">Assignments and seats</span></span></span><ArrowRight className="h-4 w-4" /></Link></Button>
        <Button asChild variant="outline" className="h-auto justify-between py-4"><Link to="/platforms"><span className="flex items-center gap-3"><Cloud className="h-5 w-5" /><span className="text-left"><span className="block font-medium">Platforms</span><span className="block text-xs text-muted-foreground">LLM provider inventory</span></span></span><ArrowRight className="h-4 w-4" /></Link></Button>
        <Button asChild variant="outline" className="h-auto justify-between py-4"><Link to="/ollama"><span className="flex items-center gap-3"><Server className="h-5 w-5" /><span className="text-left"><span className="block font-medium">Ollama servers</span><span className="block text-xs text-muted-foreground">Model discovery and health</span></span></span><ArrowRight className="h-4 w-4" /></Link></Button>
        <Button asChild variant="outline" className="h-auto justify-between py-4"><Link to="/api-keys"><span className="flex items-center gap-3"><Key className="h-5 w-5" /><span className="text-left"><span className="block font-medium">API key inventory</span><span className="block text-xs text-muted-foreground">Metadata and scopes</span></span></span><ArrowRight className="h-4 w-4" /></Link></Button>
        <Button asChild variant="outline" className="h-auto justify-between py-4"><Link to="/reports"><span className="flex items-center gap-3"><CalendarDays className="h-5 w-5" /><span className="text-left"><span className="block font-medium">Reports</span><span className="block text-xs text-muted-foreground">Usage and license reports</span></span></span><ArrowRight className="h-4 w-4" /></Link></Button>
      </section>
    </div>
  );
}
