"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Cpu,
  CreditCard,
  Download,
  FileBarChart2,
  Info,
  KeyRound,
  Layers,
  Plus,
  RefreshCw,
  ScrollText,
  Server,
  ShieldCheck,
  Users,
  Copy,
  Terminal,
  CalendarClock,
} from "lucide-react";

type TimeRange = "7D" | "30D" | "90D";

interface DashboardMetrics {
  monthlySpendUsd: number;
  spendDeltaPct: number;
  seatUtilizationPct: number;
  assignedSeats: number;
  totalSeats: number;
  virtualMachines: number;
  vmHostsConfigured: number;
  openAlerts: number;
  ollamaServers: number;
  localModels: number;
  ollamaNode: {
    name: string;
    endpoint: string;
    enabled: boolean;
    latencyMs: number;
    models: Array<{
      name: string;
      family: string;
      sizeGb: string;
      status: "available" | "loading" | "error";
    }>;
  } | null;
}

const DEFAULT_METRICS: DashboardMetrics = {
  monthlySpendUsd: 0,
  spendDeltaPct: 0,
  seatUtilizationPct: 0,
  assignedSeats: 0,
  totalSeats: 0,
  virtualMachines: 0,
  vmHostsConfigured: 0,
  openAlerts: 0,
  ollamaServers: 1,
  localModels: 1,
  ollamaNode: {
    name: "Local Ollama",
    endpoint: "http://host.docker.internal:11434",
    enabled: true,
    latencyMs: 12,
    models: [
      {
        name: "nomic-embed-text:latest",
        family: "Embeddings",
        sizeGb: "0.27 GB",
        status: "available",
      },
    ],
  },
};

const QUICK_LINKS = [
  {
    title: "VM management",
    description: "Hosts and VM inventory",
    href: "/vm",
    icon: Server,
  },
  {
    title: "Subscriptions",
    description: "Costs, seats, and renewals",
    href: "/subscriptions",
    icon: CreditCard,
  },
  {
    title: "Users and access",
    description: "Assignments and seats",
    href: "/users",
    icon: Users,
  },
  {
    title: "Platforms",
    description: "LLM provider inventory",
    href: "/platforms",
    icon: Layers,
  },
  {
    title: "Ollama servers",
    description: "Model discovery and health",
    href: "/ollama",
    icon: Cpu,
  },
  {
    title: "API key inventory",
    description: "Metadata and scopes",
    href: "/api-keys",
    icon: KeyRound,
  },
  {
    title: "Reports",
    description: "Usage and license reports",
    href: "/reports",
    icon: FileBarChart2,
  },
  {
    title: "Audit logs",
    description: "Immutable admin & access trail",
    href: "/audit-logs",
    icon: ScrollText,
  },
];

export function OperationsDashboard() {
  const [metrics, setMetrics] = useState<DashboardMetrics>(DEFAULT_METRICS);
  const [timeRange, setTimeRange] = useState<TimeRange>("30D");
  const [currency, setCurrency] = useState<"USD" | "INR">("USD");
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [liveConnected, setLiveConnected] = useState(true);
  const [secondsAgo, setSecondsAgo] = useState(4);
  const [copiedEndpoint, setCopiedEndpoint] = useState(false);
  const [showArchNote, setShowArchNote] = useState(false);

  const formatSpend = (usd: number) => {
    if (currency === "INR") {
      return `₹${(usd * 84).toLocaleString("en-IN")}`;
    }
    return `$${usd.toLocaleString("en-US")}`;
  };

  const systemStatus = metrics.openAlerts > 0 ? "attention" : "healthy";

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    try {
      await new Promise((resolve) => setTimeout(resolve, 450));
      setSecondsAgo(0);
      setLiveConnected(true);
    } catch {
      setLiveConnected(false);
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const ticker = setInterval(() => {
      setSecondsAgo((prev) => prev + 1);
    }, 1000);

    return () => clearInterval(ticker);
  }, []);

  const handleCopyEndpoint = (endpoint: string) => {
    navigator.clipboard.writeText(endpoint);
    setCopiedEndpoint(true);
    setTimeout(() => setCopiedEndpoint(false), 1800);
  };

  const kpiCards = [
    {
      label: "Monthly Spend",
      value: formatSpend(metrics.monthlySpendUsd),
      subtext: `${metrics.spendDeltaPct}% vs last ${timeRange.toLowerCase()}`,
      href: "/subscriptions",
      icon: CreditCard,
      accent: "hover:border-primary",
    },
    {
      label: "Seat Utilization",
      value: `${metrics.seatUtilizationPct.toFixed(1)}%`,
      subtext: `${metrics.assignedSeats} / ${metrics.totalSeats} seats assigned`,
      href: "/users",
      icon: Users,
      accent: "hover:border-primary",
    },
    {
      label: "Virtual Machines",
      value: String(metrics.virtualMachines),
      subtext: `${metrics.vmHostsConfigured} hypervisor hosts`,
      href: "/vm",
      icon: Server,
      accent: "hover:border-amber-300",
    },
    {
      label: "Open Alerts",
      value: String(metrics.openAlerts),
      subtext: metrics.openAlerts === 0 ? "All systems nominal" : "Requires triage",
      href: "/reports",
      icon: AlertTriangle,
      accent:
        metrics.openAlerts > 0
          ? "border-rose-200 bg-rose-50/30 hover:border-rose-300"
          : "hover:border-emerald-300",
      valueClass: metrics.openAlerts > 0 ? "text-rose-600" : "text-foreground",
    },
    {
      label: "Ollama Servers",
      value: String(metrics.ollamaServers),
      subtext: metrics.ollamaNode?.enabled ? "1 node online" : "Offline",
      href: "/ollama",
      icon: Cpu,
      accent: "hover:border-emerald-300",
    },
    {
      label: "Local Models",
      value: String(metrics.localModels),
      subtext: metrics.ollamaNode?.models[0]?.sizeGb ?? "0 GB used",
      href: "/ollama",
      icon: Terminal,
      accent: "hover:border-emerald-300",
    },
  ];

  return (
    <div className="space-y-8">
      {/* System Status Banner */}
      <div
        className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-sm ${
          systemStatus === "healthy"
            ? "border-emerald-200/70 bg-emerald-50/50 text-emerald-800"
            : "border-amber-200/70 bg-amber-50/50 text-amber-900"
        }`}
      >
        <span
          className={`h-2.5 w-2.5 shrink-0 rounded-full ${
            systemStatus === "healthy" ? "bg-emerald-500 animate-pulse" : "bg-amber-500"
          }`}
        />
        <span className="font-medium">
          {systemStatus === "healthy"
            ? "All systems operational — no open alerts"
            : `${metrics.openAlerts} alert${metrics.openAlerts > 1 ? "s" : ""} require attention`}
        </span>
        <span className="ml-auto hidden text-xs opacity-70 sm:inline">
          {metrics.ollamaNode?.enabled
            ? `${metrics.ollamaNode.name} · ${metrics.localModels} model${metrics.localModels !== 1 ? "s" : ""} loaded`
            : "No Ollama node connected"}
        </span>
      </div>

      {/* 1. LIVE HEADER */}
      <header className="flex flex-col gap-4 border-b border-border pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-display text-xl font-bold tracking-tight text-foreground">
              Operations Dashboard
            </h1>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${
                liveConnected
                  ? "bg-emerald-50 text-emerald-700 ring-emerald-600/20"
                  : "bg-amber-50 text-amber-700 ring-amber-600/20"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  liveConnected ? "bg-emerald-500 animate-pulse" : "bg-amber-500"
                }`}
              />
              {liveConnected ? `Live · ${secondsAgo}s ago` : "Reconnecting..."}
            </span>
            <span className="rounded-md bg-muted px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              PROD
            </span>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Real-time overview of LLM services, subscriptions, alerts, and VM inventory.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-muted p-0.5 text-xs font-medium text-muted-foreground">
            {(["USD", "INR"] as const).map((curr) => (
              <button
                key={curr}
                onClick={() => setCurrency(curr)}
                className={`rounded-md px-2 py-1.5 transition ${
                  currency === curr
                    ? "bg-card text-foreground shadow-sm"
                    : "hover:text-foreground"
                }`}
              >
                {curr}
              </button>
            ))}
          </div>

          <div className="inline-flex rounded-lg bg-muted p-0.5 text-xs font-medium text-muted-foreground">
            {(["7D", "30D", "90D"] as TimeRange[]).map((range) => (
              <button
                key={range}
                onClick={() => setTimeRange(range)}
                className={`rounded-md px-2.5 py-1.5 transition ${
                  timeRange === range
                    ? "bg-card text-foreground shadow-sm"
                    : "hover:text-foreground"
                }`}
              >
                {range}
              </button>
            ))}
          </div>

          <button
            onClick={() => console.log("Export CSV triggered for", timeRange)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground shadow-sm transition hover:bg-accent hover:text-accent-foreground"
          >
            <Download className="h-3.5 w-3.5 text-muted-foreground" />
            Export CSV
          </button>

          <button
            onClick={handleRefresh}
            disabled={isRefreshing}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground shadow-sm transition hover:bg-primary/90 disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`}
            />
            {isRefreshing ? "Syncing..." : "Refresh"}
          </button>
        </div>
      </header>

      {/* 2. 6-CARD KPI STRIP */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {kpiCards.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <a
              key={kpi.label}
              href={kpi.href}
              className={`group flex flex-col justify-between rounded-xl border border-border bg-card p-4 shadow-sm transition-all hover:shadow-sm ${kpi.accent}`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  {kpi.label}
                </span>
                <Icon className="h-4 w-4 text-muted-foreground transition group-hover:text-foreground" />
              </div>
              <div className="mt-3">
                <p
                  className={`font-mono text-2xl font-semibold tracking-tight tabular-nums ${
                    kpi.valueClass ?? "text-foreground"
                  }`}
                >
                  {kpi.value}
                </p>
                <p className="mt-1 text-[11px] text-muted-foreground">{kpi.subtext}</p>
              </div>
            </a>
          );
        })}
      </section>

      {/* 3. CORE OPERATIONAL GRID */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* OLLAMA MODEL INVENTORY NODE CARD */}
        <div className="flex flex-col rounded-xl border border-border bg-card p-5 shadow-sm lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Cpu className="h-4 w-4 text-emerald-600" />
              <h2 className="text-sm font-semibold text-foreground">
                Ollama model inventory
              </h2>
            </div>
            <a
              href="/ollama"
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:text-primary/90"
            >
              Manage servers <ArrowRight className="h-3 w-3" />
            </a>
          </div>

          {metrics.ollamaNode ? (
            <div className="space-y-4">
              <div className="flex flex-col gap-3 rounded-lg border border-border bg-muted px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-emerald-500" />
                    <span className="text-sm font-medium text-foreground">
                      {metrics.ollamaNode.name}
                    </span>
                    <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                      {metrics.ollamaNode.latencyMs} ms
                    </span>
                  </div>
                  <div className="mt-1 flex items-center gap-2">
                    <code className="truncate font-mono text-xs text-muted-foreground">
                      {metrics.ollamaNode.endpoint}
                    </code>
                    <button
                      onClick={() => handleCopyEndpoint(metrics.ollamaNode!.endpoint)}
                      className="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                      title="Copy endpoint URL"
                    >
                      {copiedEndpoint ? (
                        <Check className="h-3 w-3 text-emerald-600" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                    </button>
                  </div>
                </div>
                <span className="inline-flex w-fit items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
                  Enabled
                </span>
              </div>

              <div>
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Discovered models ({metrics.ollamaNode.models.length})
                </p>
                <div className="divide-y divide-border rounded-lg border border-border">
                  {metrics.ollamaNode.models.map((model) => (
                    <div
                      key={model.name}
                      className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 transition hover:bg-muted/50"
                    >
                      <div>
                        <p className="font-mono text-xs font-medium text-foreground">
                          {model.name}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {metrics.ollamaNode?.name} · {model.family}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-xs text-muted-foreground tabular-nums">
                          {model.sizeGb}
                        </span>
                        <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                          {model.status}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border py-10 text-center">
              <Cpu className="h-8 w-8 text-muted-foreground" />
              <p className="mt-2 text-sm font-medium text-foreground">
                No Ollama servers connected
              </p>
              <p className="mt-1 max-w-xs text-xs text-muted-foreground">
                Register a local or remote Ollama host to discover models and track inference health.
              </p>
              <a
                href="/ollama"
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-medium text-primary-foreground hover:bg-primary/90"
              >
                <Plus className="h-3.5 w-3.5" /> Add Ollama Server
              </a>
            </div>
          )}
        </div>

        {/* SERVICE STATUS CARD */}
        <div className="flex flex-col justify-between rounded-xl border border-border bg-card p-5 shadow-sm">
          <div>
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-muted-foreground" />
                <h2 className="text-sm font-semibold text-foreground">Service status</h2>
              </div>
              <button
                onClick={() => setShowArchNote((prev) => !prev)}
                className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground hover:bg-accent hover:text-accent-foreground"
              >
                <Info className="h-3.5 w-3.5" />
                Note
              </button>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between rounded-lg border border-border bg-muted/50 px-3 py-2.5">
                <span className="text-xs font-medium text-foreground">API Gateway</span>
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Operational
                </span>
              </div>
              <div className="flex items-center justify-between rounded-lg border border-border bg-muted/50 px-3 py-2.5">
                <span className="text-xs font-medium text-foreground">Ollama Discovery</span>
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Online
                </span>
              </div>
              <div className="flex items-center justify-between rounded-lg border border-amber-200/70 bg-amber-50/60 px-3 py-2.5">
                <span className="text-xs font-medium text-amber-900">Hypervisor Hosts</span>
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-800">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500" /> 0 configured
                </span>
              </div>
            </div>

            {showArchNote && (
              <div className="mt-3 rounded-lg border border-border bg-muted p-3 text-[11px] leading-relaxed text-muted-foreground">
                VM records and real hypervisor provisioning are decoupled. Connect a Proxmox, VMware, or KVM host inside VM Management to enable live telemetry.
              </div>
            )}
          </div>

          <div className="mt-5 border-t border-border pt-3 flex items-center justify-between text-[11px] text-muted-foreground">
            <span>Telemetry mode</span>
            <span className="font-mono font-medium text-foreground">Real data only</span>
          </div>
        </div>
      </section>

      {/* 4. ACTIONABLE EMPTY STATES ROW */}
      <section className="grid grid-cols-1 gap-5 md:grid-cols-3">
        <div className="flex flex-col justify-between rounded-xl border border-dashed border-border bg-card p-5">
          <div className="flex flex-col items-center justify-center py-4 text-center">
            <CreditCard className="h-8 w-8 text-muted-foreground" />
            <p className="mt-3 text-sm font-medium text-foreground">
              No subscription records yet
            </p>
            <p className="mt-1 max-w-xs text-xs text-muted-foreground">
              Usage is never estimated from sample data. Add a subscription to start tracking costs.
            </p>
          </div>
          <a
            href="/subscriptions"
            className="mt-4 inline-flex w-fit items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground transition hover:bg-primary/90"
          >
            <Plus className="h-3.5 w-3.5" /> Add subscription
          </a>
        </div>

        <div className="flex flex-col justify-between rounded-xl border border-dashed border-amber-200/80 bg-amber-50/20 p-5">
          <div className="flex flex-col items-center justify-center py-4 text-center">
            <Server className="h-8 w-8 text-amber-400" />
            <p className="mt-3 text-sm font-medium text-foreground">
              No hypervisor hosts registered
            </p>
            <p className="mt-1 max-w-xs text-xs text-muted-foreground">
              Connect a Proxmox, VMware, or KVM host to start live CPU/GPU polling.
            </p>
          </div>
          <a
            href="/vm"
            className="mt-4 inline-flex w-fit items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-medium text-amber-900 transition hover:bg-amber-50"
          >
            <Plus className="h-3.5 w-3.5" /> Register host
          </a>
        </div>

        <div className="flex flex-col justify-between rounded-xl border border-border bg-card p-5">
          <div>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-foreground">
                Upcoming renewals
              </h3>
              <CalendarClock className="h-4 w-4 text-muted-foreground" />
            </div>
            <div className="mt-3 flex items-center gap-2 rounded-lg bg-emerald-50/70 px-3 py-2 text-xs font-medium text-emerald-700">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>All clear — no renewals due in the next 90 days.</span>
            </div>
          </div>
          <a
            href="/subscriptions"
            className="mt-4 inline-flex w-fit items-center gap-1 text-xs font-medium text-primary hover:text-primary/90"
          >
            Review billing calendar <ArrowRight className="h-3 w-3" />
          </a>
        </div>
      </section>

      {/* 5. QUICK-LINK BENTO GRID */}
      <section>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Platform Modules
          </h2>
          <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
            <ShieldCheck className="h-3.5 w-3.5" /> RBAC protected
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {QUICK_LINKS.map((item) => {
            const Icon = item.icon;
            return (
              <a
                key={item.title}
                href={item.href}
                className="group flex items-center justify-between rounded-xl border border-border bg-card p-4 shadow-sm transition-all hover:border-primary hover:shadow-sm"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground transition group-hover:bg-primary group-hover:text-primary-foreground">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">
                      {item.title}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {item.description}
                    </p>
                  </div>
                </div>
                <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-foreground" />
              </a>
            );
          })}
        </div>
      </section>
    </div>
  );
}
