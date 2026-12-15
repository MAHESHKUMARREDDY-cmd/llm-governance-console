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

const chartColors = ["#0369A1", "#0F766E", "#F59E0B", "#DC2626", "#64748B"];

const glassCard =
  "rounded-xl border-slate-200 bg-gradient-to-b from-white to-slate-50 text-slate-800 shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_1px_2px_rgba(15,23,42,0.05),0_10px_30px_-12px_rgba(15,23,42,0.22)] transition-all duration-200 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_2px_4px_rgba(15,23,42,0.06),0_18px_40px_-12px_rgba(15,23,42,0.28)] motion-reduce:transition-none motion-reduce:hover:translate-y-0";

const enabledBadge = "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100";

const chartTooltipStyle = {
  backgroundColor: "#FFFFFF",
  border: "1px solid #E2E8F0",
  borderRadius: 12,
  color: "#0F172A",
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
    { label: "Monthly spend", value: summary ? formatCurrency(summary.monthly_cost) : "—", detail: `${summary?.subscription_count ?? 0} subscriptions`, icon: DollarSign, tone: "text-sky-600" },
    { label: "Seat utilization", value: summary ? `${summary.seat_utilization.toFixed(1)}%` : "—", detail: "Active seats / entitled seats", icon: Users, tone: "text-teal-600" },
    { label: "Virtual machines", value: summary ? `${summary.running_vms}/${summary.total_vms}` : "—", detail: `${summary?.total_hosts ?? 0} registered hosts`, icon: Cpu, tone: "text-indigo-600" },
    { label: "Open alerts", value: summary ? String(summary.active_alerts) : "—", detail: "Unacknowledged alerts", icon: AlertTriangle, tone: "text-red-600" },
    { label: "Ollama servers", value: summary ? String(summary.total_servers) : "—", detail: summary?.ollama_status ?? "Status unknown", icon: Server, tone: "text-cyan-700" },
    { label: "Local models", value: summary ? String(summary.total_models) : "—", detail: `${summary?.total_users ?? 0} active users`, icon: Database, tone: "text-slate-600" },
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
    return <div className="flex min-h-[50vh] items-center justify-center text-sm text-slate-600">Loading live dashboard data...</div>;
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-[28px] font-semibold tracking-tight text-slate-900">Operations Dashboard</h1>
          <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-slate-600">Live overview of your LLM services, subscriptions, alerts, and VM inventory.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 text-sm text-slate-700 shadow-sm transition-colors hover:bg-slate-50">
            Usage window
            <select className="bg-transparent py-2 text-slate-900 outline-none [&>option]:bg-white [&>option]:text-slate-900" value={days} onChange={event => setDays(Number(event.target.value))}>
              <option value={7}>7 days</option>
              <option value={30}>30 days</option>
              <option value={90}>90 days</option>
            </select>
          </label>
          <Button variant="outline" className="rounded-lg border-slate-200 bg-white text-slate-700 shadow-sm hover:bg-slate-50 hover:text-slate-900" onClick={exportDashboard} disabled={!summary}>
            <Download className="mr-2 h-4 w-4" />Export CSV
          </Button>
          <Button className="rounded-lg border-transparent bg-sky-700 px-5 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_6px_16px_-6px_rgba(3,105,161,0.55)] transition-transform hover:bg-sky-800 focus-visible:ring-sky-600/50 active:translate-y-px motion-reduce:transition-none motion-reduce:active:translate-y-0" onClick={() => setRefreshKey(value => value + 1)} disabled={loading}>
            <RefreshCw className={cn("mr-2 h-4 w-4", loading && "animate-spin")} />Refresh
          </Button>
        </div>
      </header>

      {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">Dashboard data is incomplete: {error}</div>}

      {alerts.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3" role="alert">
          <p className="flex min-w-0 items-center gap-2 text-sm font-medium text-red-800">
            <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
            <span className="truncate">
              {alerts.length} active alert{alerts.length === 1 ? "" : "s"} — {alerts[0].title}
            </span>
          </p>
          <Button asChild variant="outline" size="sm" className="shrink-0 rounded-lg border-red-200 bg-white text-red-700 shadow-sm hover:bg-red-50 hover:text-red-800">
            <Link to="/reports">Review alerts</Link>
          </Button>
        </div>
      )}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6" aria-label="Live summary">
        {metrics.map(({ label, value, detail, icon: Icon, tone }, index) => (
          <Card
            key={label}
            className={
              index === 0
                ? cn(glassCard, "border-sky-200 bg-gradient-to-br from-white via-white to-sky-50 hover:border-sky-300")
                : glassCard
            }
          >
            <CardContent className="flex items-start justify-between gap-3 p-5">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold tracking-[0.12em] text-slate-600 uppercase">{label}</p>
                <p className={cn("mt-2 text-[26px] leading-none font-semibold tracking-tight text-slate-900 tabular-nums", index === 0 && "text-sky-800")}>{value}</p>
                <p className="mt-2 truncate text-xs text-slate-600">{detail}</p>
              </div>
              <span className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-slate-200 bg-gradient-to-b from-white to-slate-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_4px_10px_-4px_rgba(15,23,42,0.25)]", tone)}><Icon className="h-[18px] w-[18px]" /></span>
            </CardContent>
          </Card>
        ))}
      </section>

      <section className="grid gap-4 xl:grid-cols-2">
        <Card className={glassCard}>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-[15px] font-semibold tracking-tight text-slate-900">Subscription utilization</CardTitle>
            <Button asChild variant="ghost" size="sm" className="rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900"><Link to="/reports">Reports <ArrowRight className="ml-1 h-4 w-4" /></Link></Button>
          </CardHeader>
          <CardContent>
            {licenses.length ? (
              <div className="h-64" aria-label="Actual subscription seat utilization chart">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={licenses.map(item => ({ name: item.product, utilization: item.utilization_percent }))} layout="vertical" margin={{ left: 8, right: 12 }}>
                    <CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" />
                    <XAxis type="number" domain={[0, 100]} unit="%" tick={{ fill: "#475569" }} />
                    <YAxis dataKey="name" type="category" width={130} tick={{ fill: "#475569" }} />
                    <Tooltip contentStyle={chartTooltipStyle} itemStyle={{ color: "#0F172A" }} labelStyle={{ color: "#0F172A" }} formatter={(value: number) => `${value.toFixed(1)}%`} />
                    <Bar dataKey="utilization" fill="#0369A1" radius={[0, 3, 3, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : <p className="py-10 text-center text-sm text-slate-600">No subscription records yet. Add a subscription to see seat utilization.</p>}
          </CardContent>
        </Card>

        <Card className={glassCard}>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-[15px] font-semibold tracking-tight text-slate-900">Recorded usage ({days} days)</CardTitle>
            <Button asChild variant="ghost" size="sm" className="rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900"><Link to="/reports">Usage report <ArrowRight className="ml-1 h-4 w-4" /></Link></Button>
          </CardHeader>
          <CardContent>
            {usage.length ? (
              <div className="h-64" aria-label="Recorded API calls by subscription">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={usage} margin={{ left: 8, right: 12 }}>
                    <CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" />
                    <XAxis dataKey="product" tick={{ fill: "#475569" }} />
                    <YAxis tick={{ fill: "#475569" }} />
                    <Tooltip contentStyle={chartTooltipStyle} itemStyle={{ color: "#0F172A" }} labelStyle={{ color: "#0F172A" }} formatter={(value: number, name: string) => name === "cost" ? formatCurrency(value) : formatNumber(value)} />
                    <Legend wrapperStyle={{ color: "#475569" }} />
                    <Bar dataKey="api_calls" name="API calls" fill="#0F766E" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
                <p className="mt-2 text-xs text-slate-600">Token total: {formatNumber(usage.reduce((total, item) => total + item.tokens, 0))}</p>
              </div>
            ) : <p className="py-10 text-center text-sm text-slate-600">No usage records in this period. Usage is not estimated from sample data.</p>}
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-4 xl:grid-cols-3">
        <Card className={cn(glassCard, "xl:col-span-2")}>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-[15px] font-semibold tracking-tight text-slate-900">Virtual machine inventory</CardTitle>
            <Button asChild variant="outline" size="sm" className="rounded-lg border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900"><Link to="/vm">Open VM management</Link></Button>
          </CardHeader>
          <CardContent className="space-y-4">
            {!hosts.length && <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">No VM hosts are configured. This app currently stores VM inventory; real provisioning needs an enabled hypervisor integration.</div>}
            {vms.length ? (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="border-b border-slate-200 text-left text-[11px] font-semibold tracking-[0.12em] text-slate-600 uppercase"><th className="py-2 pr-3 font-medium">VM</th><th className="py-2 pr-3 font-medium">Host</th><th className="py-2 pr-3 font-medium">OS</th><th className="py-2 font-medium">State</th></tr></thead>
                  <tbody>{vms.slice(0, 6).map(vm => (
                    <tr key={vm.id} className="border-b border-slate-200 transition-colors last:border-0 hover:bg-slate-50">
                      <td className="py-3 pr-3 font-medium text-slate-900">{vm.name}</td>
                      <td className="py-3 pr-3">{hosts.find(host => host.id === vm.host_id)?.name || `Host ${vm.host_id}`}</td>
                      <td className="py-3 pr-3">{vm.os_type || "Not specified"}</td>
                      <td className="py-3"><Badge className={vm.status === "running" ? enabledBadge : undefined} variant={vm.status === "running" ? "default" : vm.status === "error" ? "destructive" : "secondary"}>{vm.status}</Badge></td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            ) : hosts.length > 0 ? <p className="py-6 text-center text-sm text-slate-600">No VM inventory records. Open VM Management to review the configured host.</p> : null}
          </CardContent>
        </Card>

        <Card className={glassCard}>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-[15px] font-semibold tracking-tight text-slate-900">VM state</CardTitle>
            <Cpu className="h-4 w-4 text-slate-600" />
          </CardHeader>
          <CardContent>
            {vmStatuses.length ? (
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={vmStatuses} dataKey="value" nameKey="name" innerRadius={45} outerRadius={76} paddingAngle={3}>
                      {vmStatuses.map((entry, index) => <Cell key={entry.name} fill={chartColors[index % chartColors.length]} />)}
                    </Pie>
                    <Tooltip contentStyle={chartTooltipStyle} itemStyle={{ color: "#0F172A" }} />
                    <Legend wrapperStyle={{ color: "#475569" }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            ) : <p className="py-10 text-center text-sm text-slate-600">No VM status data yet.</p>}
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-4 xl:grid-cols-2">
        <Card className={glassCard}>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-[15px] font-semibold tracking-tight text-slate-900">Ollama model inventory</CardTitle>
            <Button asChild variant="ghost" size="sm" className="rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900"><Link to="/ollama">Manage servers <ArrowRight className="ml-1 h-4 w-4" /></Link></Button>
          </CardHeader>
          <CardContent>
            {servers.length ? (
              <div className="space-y-3">
                {servers.slice(0, 5).map(server => (
                  <div key={server.id} className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 shadow-[inset_0_1px_2px_rgba(15,23,42,0.05),inset_0_1px_0_rgba(255,255,255,0.7)]">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-900">{server.name}</p>
                      <p className="truncate font-mono text-xs text-slate-600">{server.url}</p>
                    </div>
                    <Badge className={server.is_active ? enabledBadge : undefined} variant={server.is_active ? "default" : "secondary"}>{server.is_active ? "Enabled" : "Disabled"}</Badge>
                  </div>
                ))}
                {models.length > 0 && (
                  <div className="space-y-2 border-t border-slate-200 pt-3">
                    <p className="text-xs font-medium text-slate-600">Discovered models</p>
                    {models.slice(0, 6).map(model => (
                      <div key={model.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm shadow-[inset_0_1px_2px_rgba(15,23,42,0.05),inset_0_1px_0_rgba(255,255,255,0.7)]">
                        <div className="min-w-0">
                          <p className="truncate font-medium text-slate-900">{model.name}{model.tag ? `:${model.tag}` : ""}</p>
                          <p className="text-xs text-slate-600">{servers.find(server => server.id === model.server_id)?.name || "Unknown server"}</p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <Badge className={model.status === "available" ? enabledBadge : undefined} variant={model.status === "available" ? "default" : "secondary"}>{model.status}</Badge>
                          {model.size_bytes ? <span className="font-mono text-xs text-slate-600">{(model.size_bytes / 1_000_000_000).toFixed(2)} GB</span> : null}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : <p className="py-8 text-center text-sm text-slate-600">No Ollama server configured.</p>}
          </CardContent>
        </Card>

        <Card className={glassCard}>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-[15px] font-semibold tracking-tight text-slate-900">Upcoming renewals</CardTitle>
            <Button asChild variant="ghost" size="sm" className="rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900"><Link to="/subscriptions">Subscriptions <ArrowRight className="ml-1 h-4 w-4" /></Link></Button>
          </CardHeader>
          <CardContent>
            {renewals.length ? (
              <div className="space-y-3">
                {renewals.slice(0, 5).map(renewal => (
                  <div key={renewal.subscription_id} className="flex items-center justify-between gap-4 border-b border-slate-200 pb-3 last:border-0 last:pb-0">
                    <div><p className="font-medium text-slate-900">{renewal.product}</p><p className="text-xs text-slate-600">{renewal.tier} · {new Date(`${renewal.renewal_date}T00:00:00`).toLocaleDateString()}</p></div>
                    <Badge variant={renewal.days_until_renewal <= 14 ? "destructive" : "secondary"}>{renewal.days_until_renewal} days</Badge>
                  </div>
                ))}
              </div>
            ) : <p className="py-8 text-center text-sm text-slate-600">No renewals due in the next 90 days.</p>}
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-4 xl:grid-cols-3">
        <Card className={cn(glassCard, "xl:col-span-2")}>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-[15px] font-semibold tracking-tight text-slate-900">Active alerts</CardTitle>
            <div className="flex items-center gap-2"><Badge variant={alerts.length ? "destructive" : "secondary"}>{alerts.length} open</Badge><Button asChild variant="ghost" size="sm" className="rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900"><Link to="/reports">Reports</Link></Button></div>
          </CardHeader>
          <CardContent>
            {alerts.length ? <div className="space-y-3">{alerts.map(alert => (
              <div key={alert.id} className="flex gap-3 border-b border-slate-200 pb-3 last:border-0 last:pb-0">
                <AlertTriangle className={cn("mt-0.5 h-4 w-4 shrink-0", alert.severity.toLowerCase() === "critical" ? "text-destructive" : "text-amber-600")} />
                <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><p className="font-medium text-slate-900">{alert.title}</p><Badge className="border-slate-200 text-slate-600" variant="outline">{alert.severity}</Badge></div><p className="text-sm text-slate-600">{alert.message}</p><p className="mt-1 font-mono text-xs text-slate-600">{new Date(alert.created_at).toLocaleString()}</p></div>
              </div>
            ))}</div> : <p className="py-8 text-center text-sm text-slate-600">No unacknowledged alerts.</p>}
          </CardContent>
        </Card>

        <Card className={glassCard}>
          <CardHeader><CardTitle className="text-[15px] font-semibold tracking-tight text-slate-900">Service status</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between gap-3"><span className="flex items-center gap-2 text-sm"><Activity className="h-4 w-4 text-slate-600" />API service</span><Badge className={apiStatus === "ok" ? enabledBadge : undefined} variant={apiStatus === "ok" ? "default" : "destructive"}>{apiStatus}</Badge></div>
            <div className="flex items-center justify-between gap-3"><span className="flex items-center gap-2 text-sm"><Server className="h-4 w-4 text-slate-600" />Ollama</span><Badge className={summary?.ollama_status === "online" ? enabledBadge : undefined} variant={summary?.ollama_status === "online" ? "default" : "secondary"}>{summary?.ollama_status || "unknown"}</Badge></div>
            <div className="flex items-center justify-between gap-3"><span className="flex items-center gap-2 text-sm"><ShieldCheck className="h-4 w-4 text-slate-600" />VM host records</span><Badge variant={hosts.length ? "secondary" : "outline"}>{hosts.length} configured</Badge></div>
            <p className="border-t border-slate-200 pt-3 text-xs leading-relaxed text-slate-600">VM records and real hypervisor provisioning are separate. A real provider adapter and enabled host virtualization are required before create, power, or browser-console actions can be live.</p>
          </CardContent>
        </Card>
      </section>

      <section aria-label="Quick actions" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Button asChild variant="outline" className="h-auto justify-between rounded-xl border-slate-200 bg-white py-4 text-slate-700 shadow-sm transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900"><Link to="/vm"><span className="flex items-center gap-3.5"><Cpu className="h-5 w-5 text-sky-700" /><span className="text-left"><span className="block text-sm font-medium text-slate-900">VM management</span><span className="block text-xs text-slate-600">Hosts and VM inventory</span></span></span><ArrowRight className="h-4 w-4" /></Link></Button>
        <Button asChild variant="outline" className="h-auto justify-between rounded-xl border-slate-200 bg-white py-4 text-slate-700 shadow-sm transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900"><Link to="/subscriptions"><span className="flex items-center gap-3.5"><DollarSign className="h-5 w-5 text-sky-700" /><span className="text-left"><span className="block text-sm font-medium text-slate-900">Subscriptions</span><span className="block text-xs text-slate-600">Costs, seats, renewals</span></span></span><ArrowRight className="h-4 w-4" /></Link></Button>
        <Button asChild variant="outline" className="h-auto justify-between rounded-xl border-slate-200 bg-white py-4 text-slate-700 shadow-sm transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900"><Link to="/users"><span className="flex items-center gap-3.5"><Users className="h-5 w-5 text-sky-700" /><span className="text-left"><span className="block text-sm font-medium text-slate-900">Users and access</span><span className="block text-xs text-slate-600">Assignments and seats</span></span></span><ArrowRight className="h-4 w-4" /></Link></Button>
        <Button asChild variant="outline" className="h-auto justify-between rounded-xl border-slate-200 bg-white py-4 text-slate-700 shadow-sm transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900"><Link to="/platforms"><span className="flex items-center gap-3.5"><Cloud className="h-5 w-5 text-sky-700" /><span className="text-left"><span className="block text-sm font-medium text-slate-900">Platforms</span><span className="block text-xs text-slate-600">LLM provider inventory</span></span></span><ArrowRight className="h-4 w-4" /></Link></Button>
        <Button asChild variant="outline" className="h-auto justify-between rounded-xl border-slate-200 bg-white py-4 text-slate-700 shadow-sm transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900"><Link to="/ollama"><span className="flex items-center gap-3.5"><Server className="h-5 w-5 text-sky-700" /><span className="text-left"><span className="block text-sm font-medium text-slate-900">Ollama servers</span><span className="block text-xs text-slate-600">Model discovery and health</span></span></span><ArrowRight className="h-4 w-4" /></Link></Button>
        <Button asChild variant="outline" className="h-auto justify-between rounded-xl border-slate-200 bg-white py-4 text-slate-700 shadow-sm transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900"><Link to="/api-keys"><span className="flex items-center gap-3.5"><Key className="h-5 w-5 text-sky-700" /><span className="text-left"><span className="block text-sm font-medium text-slate-900">API key inventory</span><span className="block text-xs text-slate-600">Metadata and scopes</span></span></span><ArrowRight className="h-4 w-4" /></Link></Button>
        <Button asChild variant="outline" className="h-auto justify-between rounded-xl border-slate-200 bg-white py-4 text-slate-700 shadow-sm transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900"><Link to="/reports"><span className="flex items-center gap-3.5"><CalendarDays className="h-5 w-5 text-sky-700" /><span className="text-left"><span className="block text-sm font-medium text-slate-900">Reports</span><span className="block text-xs text-slate-600">Usage and license reports</span></span></span><ArrowRight className="h-4 w-4" /></Link></Button>
      </section>
    </div>
  );
}
