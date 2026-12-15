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

const chartColors = ["#EC4899", "#7C3AED", "#38BDF8", "#F59E0B", "#94A3B8"];

const glassCard =
  "rounded-2xl border-white/[0.08] bg-white/[0.03] text-slate-200 shadow-[0_12px_40px_-16px_rgba(0,0,0,0.5)] backdrop-blur-xl transition-colors hover:border-white/[0.14] hover:bg-white/[0.05]";

const enabledBadge = "border-pink-500/30 bg-pink-500/20 text-pink-300 hover:bg-pink-500/30";

const chartTooltipStyle = {
  backgroundColor: "#161A26",
  border: "1px solid rgba(255,255,255,0.1)",
  borderRadius: 12,
  color: "#F8FAFC",
};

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
    { label: "Monthly spend", value: summary ? formatCurrency(summary.monthly_cost) : "—", detail: `${summary?.subscription_count ?? 0} subscriptions`, icon: DollarSign, tone: "text-pink-300" },
    { label: "Seat utilization", value: summary ? `${summary.seat_utilization.toFixed(1)}%` : "—", detail: "Active seats / entitled seats", icon: Users, tone: "text-sky-300" },
    { label: "Virtual machines", value: summary ? `${summary.running_vms}/${summary.total_vms}` : "—", detail: `${summary?.total_hosts ?? 0} registered hosts`, icon: Cpu, tone: "text-purple-300" },
    { label: "Open alerts", value: summary ? String(summary.active_alerts) : "—", detail: "Unacknowledged alerts", icon: AlertTriangle, tone: "text-rose-300" },
    { label: "Ollama servers", value: summary ? String(summary.total_servers) : "—", detail: summary?.ollama_status ?? "Status unknown", icon: Server, tone: "text-orange-300" },
    { label: "Local models", value: summary ? String(summary.total_models) : "—", detail: `${summary?.total_users ?? 0} active users`, icon: Database, tone: "text-teal-300" },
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
    return <div className="flex min-h-[50vh] items-center justify-center text-sm text-slate-400">Loading live dashboard data...</div>;
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-[28px] font-semibold tracking-tight text-white">Operations Dashboard</h1>
          <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-slate-400">Live overview of your LLM services, subscriptions, alerts, and VM inventory.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <label className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 text-sm text-slate-300 backdrop-blur-xl transition-colors hover:bg-white/[0.07]">
            Usage window
            <select className="bg-transparent py-2 text-slate-100 outline-none [&>option]:bg-[#161A26] [&>option]:text-slate-100" value={days} onChange={event => setDays(Number(event.target.value))}>
              <option value={7}>7 days</option>
              <option value={30}>30 days</option>
              <option value={90}>90 days</option>
            </select>
          </label>
          <Button variant="outline" className="rounded-xl border-white/10 bg-white/[0.04] text-slate-200 backdrop-blur-xl hover:bg-white/[0.08] hover:text-white" onClick={exportDashboard} disabled={!summary}>
            <Download className="mr-2 h-4 w-4" />Export CSV
          </Button>
          <Button className="rounded-xl border-transparent bg-pink-500 px-5 text-white shadow-md shadow-pink-500/20 hover:bg-pink-400 focus-visible:ring-pink-500/60" onClick={() => setRefreshKey(value => value + 1)} disabled={loading}>
            <RefreshCw className={cn("mr-2 h-4 w-4", loading && "animate-spin")} />Refresh
          </Button>
        </div>
      </header>

      {error && <div className="rounded-xl border border-pink-500/30 bg-pink-500/10 px-4 py-3 text-sm text-pink-200" role="alert">Dashboard data is incomplete: {error}</div>}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6" aria-label="Live summary">
        {metrics.map(({ label, value, detail, icon: Icon, tone }) => (
          <Card key={label} className={glassCard}>
            <CardContent className="flex items-start justify-between gap-3 p-5">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold tracking-[0.12em] text-slate-500 uppercase">{label}</p>
                <p className="mt-2 text-[26px] leading-none font-semibold tracking-tight text-white tabular-nums">{value}</p>
                <p className="mt-2 truncate text-xs text-slate-500">{detail}</p>
              </div>
              <span className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/[0.04]", tone)}><Icon className="h-[18px] w-[18px]" /></span>
            </CardContent>
          </Card>
        ))}
      </section>

      <section className="grid gap-4 xl:grid-cols-2">
        <Card className={glassCard}>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-[15px] font-semibold tracking-tight text-slate-100">Subscription utilization</CardTitle>
            <Button asChild variant="ghost" size="sm" className="rounded-lg text-slate-400 hover:bg-white/[0.06] hover:text-slate-100"><Link to="/reports">Reports <ArrowRight className="ml-1 h-4 w-4" /></Link></Button>
          </CardHeader>
          <CardContent>
            {licenses.length ? (
              <div className="h-64" aria-label="Actual subscription seat utilization chart">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={licenses.map(item => ({ name: item.product, utilization: item.utilization_percent }))} layout="vertical" margin={{ left: 8, right: 12 }}>
                    <CartesianGrid stroke="rgba(255,255,255,0.08)" strokeDasharray="3 3" />
                    <XAxis type="number" domain={[0, 100]} unit="%" tick={{ fill: "#94A3B8" }} />
                    <YAxis dataKey="name" type="category" width={130} tick={{ fill: "#94A3B8" }} />
                    <Tooltip contentStyle={chartTooltipStyle} itemStyle={{ color: "#F8FAFC" }} labelStyle={{ color: "#F8FAFC" }} formatter={(value: number) => `${value.toFixed(1)}%`} />
                    <Bar dataKey="utilization" fill="#EC4899" radius={[0, 3, 3, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : <p className="py-10 text-center text-sm text-slate-400">No subscription records yet. Add a subscription to see seat utilization.</p>}
          </CardContent>
        </Card>

        <Card className={glassCard}>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-[15px] font-semibold tracking-tight text-slate-100">Recorded usage ({days} days)</CardTitle>
            <Button asChild variant="ghost" size="sm" className="rounded-lg text-slate-400 hover:bg-white/[0.06] hover:text-slate-100"><Link to="/reports">Usage report <ArrowRight className="ml-1 h-4 w-4" /></Link></Button>
          </CardHeader>
          <CardContent>
            {usage.length ? (
              <div className="h-64" aria-label="Recorded API calls by subscription">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={usage} margin={{ left: 8, right: 12 }}>
                    <CartesianGrid stroke="rgba(255,255,255,0.08)" strokeDasharray="3 3" />
                    <XAxis dataKey="product" tick={{ fill: "#94A3B8" }} />
                    <YAxis tick={{ fill: "#94A3B8" }} />
                    <Tooltip contentStyle={chartTooltipStyle} itemStyle={{ color: "#F8FAFC" }} labelStyle={{ color: "#F8FAFC" }} formatter={(value: number, name: string) => name === "cost" ? formatCurrency(value) : formatNumber(value)} />
                    <Legend wrapperStyle={{ color: "#CBD5E1" }} />
                    <Bar dataKey="api_calls" name="API calls" fill="#7C3AED" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
                <p className="mt-2 text-xs text-slate-400">Token total: {formatNumber(usage.reduce((total, item) => total + item.tokens, 0))}</p>
              </div>
            ) : <p className="py-10 text-center text-sm text-slate-400">No usage records in this period. Usage is not estimated from sample data.</p>}
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-4 xl:grid-cols-3">
        <Card className={cn(glassCard, "xl:col-span-2")}>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-[15px] font-semibold tracking-tight text-slate-100">Virtual machine inventory</CardTitle>
            <Button asChild variant="outline" size="sm" className="rounded-lg border-white/10 bg-white/[0.04] text-slate-200 backdrop-blur-xl hover:bg-white/[0.08] hover:text-white"><Link to="/vm">Open VM management</Link></Button>
          </CardHeader>
          <CardContent className="space-y-4">
            {!hosts.length && <div className="rounded-xl border border-purple-500/20 bg-purple-500/20 p-3 text-sm text-purple-200">No VM hosts are configured. This app currently stores VM inventory; real provisioning needs an enabled hypervisor integration.</div>}
            {vms.length ? (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="border-b border-white/10 text-left text-[11px] font-semibold tracking-[0.12em] text-slate-500 uppercase"><th className="py-2 pr-3 font-medium">VM</th><th className="py-2 pr-3 font-medium">Host</th><th className="py-2 pr-3 font-medium">OS</th><th className="py-2 font-medium">State</th></tr></thead>
                  <tbody>{vms.slice(0, 6).map(vm => (
                    <tr key={vm.id} className="border-b border-white/10 transition-colors last:border-0 hover:bg-white/[0.03]">
                      <td className="py-3 pr-3 font-medium text-slate-100">{vm.name}</td>
                      <td className="py-3 pr-3">{hosts.find(host => host.id === vm.host_id)?.name || `Host ${vm.host_id}`}</td>
                      <td className="py-3 pr-3">{vm.os_type || "Not specified"}</td>
                      <td className="py-3"><Badge className={vm.status === "running" ? enabledBadge : undefined} variant={vm.status === "running" ? "default" : vm.status === "error" ? "destructive" : "secondary"}>{vm.status}</Badge></td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            ) : hosts.length > 0 ? <p className="py-6 text-center text-sm text-slate-400">No VM inventory records. Open VM Management to review the configured host.</p> : null}
          </CardContent>
        </Card>

        <Card className={glassCard}>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-[15px] font-semibold tracking-tight text-slate-100">VM state</CardTitle>
            <Cpu className="h-4 w-4 text-slate-400" />
          </CardHeader>
          <CardContent>
            {vmStatuses.length ? (
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={vmStatuses} dataKey="value" nameKey="name" innerRadius={45} outerRadius={76} paddingAngle={3}>
                      {vmStatuses.map((entry, index) => <Cell key={entry.name} fill={chartColors[index % chartColors.length]} />)}
                    </Pie>
                    <Tooltip contentStyle={chartTooltipStyle} itemStyle={{ color: "#F8FAFC" }} />
                    <Legend wrapperStyle={{ color: "#CBD5E1" }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            ) : <p className="py-10 text-center text-sm text-slate-400">No VM status data yet.</p>}
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-4 xl:grid-cols-2">
        <Card className={glassCard}>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-[15px] font-semibold tracking-tight text-slate-100">Ollama model inventory</CardTitle>
            <Button asChild variant="ghost" size="sm" className="rounded-lg text-slate-400 hover:bg-white/[0.06] hover:text-slate-100"><Link to="/ollama">Manage servers <ArrowRight className="ml-1 h-4 w-4" /></Link></Button>
          </CardHeader>
          <CardContent>
            {servers.length ? (
              <div className="space-y-3">
                {servers.slice(0, 5).map(server => (
                  <div key={server.id} className="flex items-center justify-between gap-4 rounded-xl border border-white/5 bg-white/[0.03] p-4">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-100">{server.name}</p>
                      <p className="truncate font-mono text-xs text-slate-400">{server.url}</p>
                    </div>
                    <Badge className={server.is_active ? enabledBadge : undefined} variant={server.is_active ? "default" : "secondary"}>{server.is_active ? "Enabled" : "Disabled"}</Badge>
                  </div>
                ))}
                {models.length > 0 && (
                  <div className="space-y-2 border-t border-white/10 pt-3">
                    <p className="text-xs font-medium text-slate-400">Discovered models</p>
                    {models.slice(0, 6).map(model => (
                      <div key={model.id} className="flex items-center justify-between gap-3 rounded-xl border border-white/5 bg-white/[0.03] px-3 py-2.5 text-sm">
                        <div className="min-w-0">
                          <p className="truncate font-medium text-slate-100">{model.name}{model.tag ? `:${model.tag}` : ""}</p>
                          <p className="text-xs text-slate-400">{servers.find(server => server.id === model.server_id)?.name || "Unknown server"}</p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <Badge className={model.status === "available" ? enabledBadge : undefined} variant={model.status === "available" ? "default" : "secondary"}>{model.status}</Badge>
                          {model.size_bytes ? <span className="font-mono text-xs text-slate-400">{(model.size_bytes / 1_000_000_000).toFixed(2)} GB</span> : null}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : <p className="py-8 text-center text-sm text-slate-400">No Ollama server configured.</p>}
          </CardContent>
        </Card>

        <Card className={glassCard}>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-[15px] font-semibold tracking-tight text-slate-100">Upcoming renewals</CardTitle>
            <Button asChild variant="ghost" size="sm" className="rounded-lg text-slate-400 hover:bg-white/[0.06] hover:text-slate-100"><Link to="/subscriptions">Subscriptions <ArrowRight className="ml-1 h-4 w-4" /></Link></Button>
          </CardHeader>
          <CardContent>
            {renewals.length ? (
              <div className="space-y-3">
                {renewals.slice(0, 5).map(renewal => (
                  <div key={renewal.subscription_id} className="flex items-center justify-between gap-4 border-b border-white/10 pb-3 last:border-0 last:pb-0">
                    <div><p className="font-medium text-slate-100">{renewal.product}</p><p className="text-xs text-slate-400">{renewal.tier} · {new Date(`${renewal.renewal_date}T00:00:00`).toLocaleDateString()}</p></div>
                    <Badge variant={renewal.days_until_renewal <= 14 ? "destructive" : "secondary"}>{renewal.days_until_renewal} days</Badge>
                  </div>
                ))}
              </div>
            ) : <p className="py-8 text-center text-sm text-slate-400">No renewals due in the next 90 days.</p>}
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-4 xl:grid-cols-3">
        <Card className={cn(glassCard, "xl:col-span-2")}>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-[15px] font-semibold tracking-tight text-slate-100">Active alerts</CardTitle>
            <div className="flex items-center gap-2"><Badge variant={alerts.length ? "destructive" : "secondary"}>{alerts.length} open</Badge><Button asChild variant="ghost" size="sm" className="rounded-lg text-slate-400 hover:bg-white/[0.06] hover:text-slate-100"><Link to="/reports">Reports</Link></Button></div>
          </CardHeader>
          <CardContent>
            {alerts.length ? <div className="space-y-3">{alerts.map(alert => (
              <div key={alert.id} className="flex gap-3 border-b border-white/10 pb-3 last:border-0 last:pb-0">
                <AlertTriangle className={cn("mt-0.5 h-4 w-4 shrink-0", alert.severity.toLowerCase() === "critical" ? "text-destructive" : "text-amber-400")} />
                <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><p className="font-medium text-slate-100">{alert.title}</p><Badge className="border-white/15 text-slate-300" variant="outline">{alert.severity}</Badge></div><p className="text-sm text-slate-400">{alert.message}</p><p className="mt-1 font-mono text-xs text-slate-400">{new Date(alert.created_at).toLocaleString()}</p></div>
              </div>
            ))}</div> : <p className="py-8 text-center text-sm text-slate-400">No unacknowledged alerts.</p>}
          </CardContent>
        </Card>

        <Card className={glassCard}>
          <CardHeader><CardTitle className="text-[15px] font-semibold tracking-tight text-slate-100">Service status</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between gap-3"><span className="flex items-center gap-2 text-sm"><Activity className="h-4 w-4 text-slate-400" />API service</span><Badge className={apiStatus === "ok" ? enabledBadge : undefined} variant={apiStatus === "ok" ? "default" : "destructive"}>{apiStatus}</Badge></div>
            <div className="flex items-center justify-between gap-3"><span className="flex items-center gap-2 text-sm"><Server className="h-4 w-4 text-slate-400" />Ollama</span><Badge className={summary?.ollama_status === "online" ? enabledBadge : undefined} variant={summary?.ollama_status === "online" ? "default" : "secondary"}>{summary?.ollama_status || "unknown"}</Badge></div>
            <div className="flex items-center justify-between gap-3"><span className="flex items-center gap-2 text-sm"><ShieldCheck className="h-4 w-4 text-slate-400" />VM host records</span><Badge variant={hosts.length ? "secondary" : "outline"}>{hosts.length} configured</Badge></div>
            <p className="border-t border-white/10 pt-3 text-xs leading-relaxed text-slate-400">VM records and real hypervisor provisioning are separate. A real provider adapter and enabled host virtualization are required before create, power, or browser-console actions can be live.</p>
          </CardContent>
        </Card>
      </section>

      <section aria-label="Quick actions" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Button asChild variant="outline" className="h-auto justify-between rounded-2xl border-white/[0.08] bg-white/[0.03] py-4 text-slate-300 backdrop-blur-xl transition-colors hover:border-white/[0.14] hover:bg-white/[0.05] hover:text-white"><Link to="/vm"><span className="flex items-center gap-3.5"><Cpu className="h-5 w-5 text-pink-300" /><span className="text-left"><span className="block text-sm font-medium text-slate-100">VM management</span><span className="block text-xs text-slate-500">Hosts and VM inventory</span></span></span><ArrowRight className="h-4 w-4" /></Link></Button>
        <Button asChild variant="outline" className="h-auto justify-between rounded-2xl border-white/[0.08] bg-white/[0.03] py-4 text-slate-300 backdrop-blur-xl transition-colors hover:border-white/[0.14] hover:bg-white/[0.05] hover:text-white"><Link to="/subscriptions"><span className="flex items-center gap-3.5"><DollarSign className="h-5 w-5 text-pink-300" /><span className="text-left"><span className="block text-sm font-medium text-slate-100">Subscriptions</span><span className="block text-xs text-slate-500">Costs, seats, renewals</span></span></span><ArrowRight className="h-4 w-4" /></Link></Button>
        <Button asChild variant="outline" className="h-auto justify-between rounded-2xl border-white/[0.08] bg-white/[0.03] py-4 text-slate-300 backdrop-blur-xl transition-colors hover:border-white/[0.14] hover:bg-white/[0.05] hover:text-white"><Link to="/users"><span className="flex items-center gap-3.5"><Users className="h-5 w-5 text-pink-300" /><span className="text-left"><span className="block text-sm font-medium text-slate-100">Users and access</span><span className="block text-xs text-slate-500">Assignments and seats</span></span></span><ArrowRight className="h-4 w-4" /></Link></Button>
        <Button asChild variant="outline" className="h-auto justify-between rounded-2xl border-white/[0.08] bg-white/[0.03] py-4 text-slate-300 backdrop-blur-xl transition-colors hover:border-white/[0.14] hover:bg-white/[0.05] hover:text-white"><Link to="/platforms"><span className="flex items-center gap-3.5"><Cloud className="h-5 w-5 text-pink-300" /><span className="text-left"><span className="block text-sm font-medium text-slate-100">Platforms</span><span className="block text-xs text-slate-500">LLM provider inventory</span></span></span><ArrowRight className="h-4 w-4" /></Link></Button>
        <Button asChild variant="outline" className="h-auto justify-between rounded-2xl border-white/[0.08] bg-white/[0.03] py-4 text-slate-300 backdrop-blur-xl transition-colors hover:border-white/[0.14] hover:bg-white/[0.05] hover:text-white"><Link to="/ollama"><span className="flex items-center gap-3.5"><Server className="h-5 w-5 text-pink-300" /><span className="text-left"><span className="block text-sm font-medium text-slate-100">Ollama servers</span><span className="block text-xs text-slate-500">Model discovery and health</span></span></span><ArrowRight className="h-4 w-4" /></Link></Button>
        <Button asChild variant="outline" className="h-auto justify-between rounded-2xl border-white/[0.08] bg-white/[0.03] py-4 text-slate-300 backdrop-blur-xl transition-colors hover:border-white/[0.14] hover:bg-white/[0.05] hover:text-white"><Link to="/api-keys"><span className="flex items-center gap-3.5"><Key className="h-5 w-5 text-pink-300" /><span className="text-left"><span className="block text-sm font-medium text-slate-100">API key inventory</span><span className="block text-xs text-slate-500">Metadata and scopes</span></span></span><ArrowRight className="h-4 w-4" /></Link></Button>
        <Button asChild variant="outline" className="h-auto justify-between rounded-2xl border-white/[0.08] bg-white/[0.03] py-4 text-slate-300 backdrop-blur-xl transition-colors hover:border-white/[0.14] hover:bg-white/[0.05] hover:text-white"><Link to="/reports"><span className="flex items-center gap-3.5"><CalendarDays className="h-5 w-5 text-pink-300" /><span className="text-left"><span className="block text-sm font-medium text-slate-100">Reports</span><span className="block text-xs text-slate-500">Usage and license reports</span></span></span><ArrowRight className="h-4 w-4" /></Link></Button>
      </section>
    </div>
  );
}
