"use client";

import React, { useState, useCallback, useMemo } from "react";
import {
  LayoutDashboard,
  Server,
  Cloud,
  Cpu,
  CreditCard,
  Users,
  ShieldCheck,
  KeyRound,
  BarChart3,
  Sparkles,
  Settings,
  Sun,
  Moon,
  MoreHorizontal,
  Play,
  Pause,
  RotateCcw,
  Copy,
  Database,
  Activity,
  Zap,
  CheckCircle2,
} from "lucide-react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  AreaChart,
  Area,
} from "recharts";
import { cn, formatNumber, formatBytes, formatRelativeTime, getInitials } from "@/lib/utils";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

type Theme = "light" | "dark";

interface TelemetryPoint {
  time: string;
  ollamaLoad: number;
  tokenThroughput: number;
  apiKeyUsage: number;
}

interface VMCard {
  id: string;
  name: string;
  vcpu: number;
  memoryGb: number;
  diskGb: number;
  state: "running" | "stopped" | "snapshot";
  host: string;
  lastActivity: string;
}

interface AuditEntry {
  id: string;
  time: string;
  operator: string;
  action: string;
  target: string;
  status: "success" | "warning" | "failed";
  snapshot: boolean;
}

interface TimelineSnapshot {
  label: string;
  subtitle: string;
  telemetry: TelemetryPoint[];
  vms: VMCard[];
  audit: AuditEntry[];
  totals: {
    ollamaLoad: number;
    tokenThroughput: number;
    apiKeyUsage: number;
    runningVms: number;
  };
}

const SIDE_NAV = [
  { label: "Dashboard", icon: LayoutDashboard, href: "/infra-ops" },
  { label: "Ollama Servers", icon: Server, href: "/infra-ops/ollama" },
  { label: "Platforms", icon: Cloud, href: "/infra-ops/platforms" },
  { label: "VM Management", icon: Cpu, href: "/infra-ops/vm" },
  { label: "Subscriptions", icon: CreditCard, href: "/infra-ops/subscriptions" },
  { label: "Users", icon: Users, href: "/infra-ops/users" },
  { label: "Access & Roles", icon: ShieldCheck, href: "/infra-ops/access" },
  { label: "API Keys", icon: KeyRound, href: "/infra-ops/api-keys" },
  { label: "Reports", icon: BarChart3, href: "/infra-ops/reports" },
  { label: "Feature Preview", icon: Sparkles, href: "/infra-ops/feature-preview" },
  { label: "Settings", icon: Settings, href: "/infra-ops/settings" },
];

const TELEMETRY_BASE: TelemetryPoint[] = [
  { time: "00:00", ollamaLoad: 32, tokenThroughput: 1200, apiKeyUsage: 45 },
  { time: "04:00", ollamaLoad: 48, tokenThroughput: 1800, apiKeyUsage: 62 },
  { time: "08:00", ollamaLoad: 64, tokenThroughput: 2400, apiKeyUsage: 88 },
  { time: "12:00", ollamaLoad: 78, tokenThroughput: 3100, apiKeyUsage: 120 },
  { time: "16:00", ollamaLoad: 56, tokenThroughput: 2200, apiKeyUsage: 95 },
  { time: "20:00", ollamaLoad: 42, tokenThroughput: 1600, apiKeyUsage: 70 },
];

const BASE_VMS: VMCard[] = [
  { id: "vm-1", name: "ollama-prod", vcpu: 8, memoryGb: 32, diskGb: 250, state: "running", host: "hypervisor-01", lastActivity: "just now" },
  { id: "vm-2", name: "governance-worker", vcpu: 4, memoryGb: 16, diskGb: 120, state: "running", host: "hypervisor-01", lastActivity: "2m ago" },
  { id: "vm-3", name: "inference-batch", vcpu: 16, memoryGb: 64, diskGb: 500, state: "running", host: "hypervisor-02", lastActivity: "5m ago" },
  { id: "vm-4", name: "db-primary", vcpu: 8, memoryGb: 48, diskGb: 1000, state: "running", host: "hypervisor-02", lastActivity: "10m ago" },
  { id: "vm-5", name: "sandbox", vcpu: 2, memoryGb: 8, diskGb: 60, state: "stopped", host: "hypervisor-01", lastActivity: "1h ago" },
];

const BASE_AUDIT: AuditEntry[] = [
  { id: "AUD-1001", time: "just now", operator: "mchennamreddi@llm.local", action: "power.start", target: "sandbox", status: "success", snapshot: false },
  { id: "AUD-1002", time: "2m ago", operator: "mchennamreddi@llm.local", action: "snapshot.create", target: "ollama-prod", status: "success", snapshot: true },
  { id: "AUD-1003", time: "5m ago", operator: "mchennamreddi@llm.local", action: "template.clone", target: "golden-baseline", status: "success", snapshot: false },
  { id: "AUD-1004", time: "10m ago", operator: "mchennamreddi@llm.local", action: "power.stop", target: "sandbox", status: "warning", snapshot: false },
  { id: "AUD-1005", time: "15m ago", operator: "mchennamreddi@llm.local", action: "backup.restore", target: "governance-worker", status: "success", snapshot: true },
];

const buildSnapshots = (): TimelineSnapshot[] => {
  const now = new Date();
  const snapshots: TimelineSnapshot[] = [];

  const states = [
    { label: "Now", subtitle: "Live telemetry", vmState: "running" as const },
    { label: "Pre-restore", subtitle: "Backup state restored", vmState: "running" as const },
    { label: "Pre-change", subtitle: "Before template clone", vmState: "stopped" as const },
    { label: "-1h", subtitle: "Idle baseline", vmState: "stopped" as const },
  ];

  states.forEach((s, i) => {
    const factor = i === 0 ? 1 : i === 1 ? 1.15 : i === 2 ? 0.7 : 0.5;
    const telemetry = TELEMETRY_BASE.map((p) => ({
      ...p,
      ollamaLoad: Math.round(p.ollamaLoad * factor),
      tokenThroughput: Math.round(p.tokenThroughput * factor),
      apiKeyUsage: Math.round(p.apiKeyUsage * factor),
    }));
    const vms = BASE_VMS.map((vm) => ({
      ...vm,
      state: i === 2 || i === 3 ? "stopped" : vm.state,
      lastActivity: i === 2 ? "2h ago" : i === 3 ? "6h ago" : vm.lastActivity,
    }));
    const audit = BASE_AUDIT.filter((a) => !a.snapshot || i === 0).map((a) => ({
      ...a,
      time: i === 1 ? "12m ago" : a.time,
    }));
    const runningVms = vms.filter((v) => v.state === "running").length;
    snapshots.push({
      label: s.label,
      subtitle: s.subtitle,
      telemetry,
      vms,
      audit,
      totals: {
        ollamaLoad: telemetry[telemetry.length - 1].ollamaLoad,
        tokenThroughput: telemetry[telemetry.length - 1].tokenThroughput,
        apiKeyUsage: telemetry[telemetry.length - 1].apiKeyUsage,
        runningVms,
      },
    });
  });

  return snapshots;
};

const SNAPSHOTS = buildSnapshots();

const OPERATOR = {
  name: "M. Chennareddi",
  email: "mchennamreddi@llm.local",
  role: "Platform Engineer",
  tenant: "LLM Governance Console",
};

function GlassCard({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <Card
      className={cn(
        "bg-white/50 backdrop-blur-md border-white/40 shadow-[0_8px_32px_0_rgba(0,0,0,0.06)] transition-all duration-300 hover:shadow-[0_12px_40px_0_rgba(0,0,0,0.1)] dark:bg-slate-900/40 dark:border-white/10",
        className
      )}
    >
      {children}
    </Card>
  );
}

function MetricCard({ label, value, unit, delta, icon: Icon, accent }: {
  label: string;
  value: string;
  unit?: string;
  delta: string;
  icon: React.ElementType;
  accent: string;
}) {
  const IconC = Icon;
  return (
    <GlassCard className="p-5 group relative overflow-hidden">
      <div className={cn("absolute right-4 top-4 h-10 w-10 rounded-full bg-opacity-10 flex items-center justify-center", accent)}>
        <IconC className="h-5 w-5" />
      </div>
      <div className="relative z-10">
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">{label}</p>
        <div className="flex items-baseline gap-1 mt-1">
          <span className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight tabular-nums">{value}</span>
          {unit && <span className="text-sm text-slate-400 dark:text-slate-500">{unit}</span>}
        </div>
        <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">{delta}</p>
      </div>
    </GlassCard>
  );
}

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    running: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-400 dark:border-emerald-500/30",
    stopped: "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800/50 dark:text-slate-400 dark:border-slate-700",
    snapshot: "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-500/20 dark:text-indigo-400 dark:border-indigo-500/30",
    success: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-400 dark:border-emerald-500/30",
    warning: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/20 dark:text-amber-400 dark:border-amber-500/30",
    failed: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/20 dark:text-rose-400 dark:border-rose-500/30",
  };
  return (
    <Badge variant="outline" className={cn("text-xs px-2 py-0.5 capitalize", styles[status] || "")}>
      {status}
    </Badge>
  );
}

export function InfraOpsDashboard() {
  const [theme, setTheme] = useState<Theme>("dark");
  const [scrubberIndex, setScrubberIndex] = useState(SNAPSHOTS.length - 1);
  const [activeNav, setActiveNav] = useState("Dashboard");
  const [libvirtAction, setLibvirtAction] = useState<string | null>(null);
  const [selectedVm, setSelectedVm] = useState<string | null>(null);
  const [drillDownOpen, setDrillDownOpen] = useState(false);

  const snapshot = useMemo(() => SNAPSHOTS[scrubberIndex], [scrubberIndex]);
  const progress = scrubberIndex / (SNAPSHOTS.length - 1);

  const toggleTheme = useCallback(() => setTheme((t) => (t === "dark" ? "light" : "dark")), []);

  const handleScrubberChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setScrubberIndex(Number(e.target.value));
  }, []);

  const handleLibvirtAction = useCallback((action: string) => {
    setLibvirtAction(action);
    setTimeout(() => setLibvirtAction(null), 2500);
  }, []);

  const rootClass = cn(
    "flex min-h-full min-w-0 transition-colors duration-500",
    theme === "dark" ? "bg-slate-950 text-slate-100" : "bg-slate-50 text-slate-900"
  );

  return (
    <div style={{ colorScheme: theme === "dark" ? "dark" : "light" }} className={rootClass}>
      {/* Glass Sidebar */}
      <aside className={cn(
        "hidden sticky top-0 h-screen w-64 shrink-0 border-r flex flex-col transition-colors duration-500",
        theme === "dark" ? "border-white/10 bg-slate-900/70 backdrop-blur-xl" : "border-slate-200/60 bg-white/80 backdrop-blur-lg"
      )}>
        <div className="flex items-center gap-3 px-5 py-5">
          <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-blue-500 to-cyan-500 flex items-center justify-center text-white font-bold text-sm shadow-lg shadow-blue-500/20">
            L
          </div>
          <div className="min-w-0">
            <p className="font-semibold text-slate-900 dark:text-white tracking-tight">LLM Governance</p>
            <p className="text-[10px] font-semibold tracking-[0.18em] text-slate-500 dark:text-slate-400 uppercase">Infra Ops Console</p>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-2 space-y-0.5">
          {SIDE_NAV.map((item) => {
            const Icon = item.icon;
            const isActive = activeNav === item.label;
            return (
              <button
                key={item.label}
                onClick={() => setActiveNav(item.label)}
                className={cn(
                  "flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 w-full",
                  isActive
                    ? "bg-blue-600/20 text-blue-600 dark:bg-blue-500/30 dark:text-blue-400 shadow-[0_0_20px_rgba(37,99,235,0.15)]"
                    : "text-slate-500 dark:text-slate-400 hover:bg-slate-100/60 dark:hover:bg-white/10 hover:text-slate-700 dark:hover:text-slate-200"
                )}
              >
                <Icon className="h-[18px] w-[18px] shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="px-4 py-4 border-t border-white/10 dark:border-white/5">
          <button
            onClick={toggleTheme}
            className="flex items-center gap-3 w-full px-3 py-2.5 rounded-xl text-sm font-medium text-slate-500 dark:text-slate-400 hover:bg-slate-100/60 dark:hover:bg-white/10 transition-colors"
          >
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            {theme === "dark" ? "Light mode" : "Dark mode"}
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="min-w-0 flex-1 px-6 pt-6 pb-12">
        {/* Top Header */}
        <header className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">Infrastructure Operations</h1>
            <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">
              Real-time telemetry · Libvirt orchestration · {snapshot.label}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Button variant="outline" size="sm" className="px-3 py-1.5 text-xs border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/5">
              <MoreHorizontal className="h-4 w-4" />
            </Button>
            <button
              onClick={() => setDrillDownOpen((v) => !v)}
              className="flex items-center gap-2 pl-2 border-l border-white/20 dark:border-white/10"
            >
              <div className="flex flex-col items-end">
                <p className="text-sm font-medium text-slate-900 dark:text-white">{OPERATOR.name}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">{OPERATOR.role}</p>
              </div>
              <Avatar className="h-9 w-9 border border-white/30 dark:border-white/10 ml-2">
                <AvatarImage alt={OPERATOR.name} />
                <AvatarFallback>{getInitials(OPERATOR.name)}</AvatarFallback>
              </Avatar>
            </button>
          </div>
        </header>

        {/* Floating Metric Cards */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 mb-6">
          <MetricCard
            label="Ollama Load"
            value={String(snapshot.totals.ollamaLoad)}
            unit="%"
            delta={scrubberIndex === SNAPSHOTS.length - 1 ? "Live" : `Snapshot: ${snapshot.label}`}
            icon={Activity}
            accent="bg-blue-500/10 text-blue-500"
          />
          <MetricCard
            label="Token Throughput"
            value={formatNumber(snapshot.totals.tokenThroughput)}
            unit="tok/s"
            delta={`${snapshot.totals.runningVms} VMs running`}
            icon={Zap}
            accent="bg-cyan-500/10 text-cyan-500"
          />
          <MetricCard
            label="API Key Usage"
            value={String(snapshot.totals.apiKeyUsage)}
            unit="req"
            delta="Active keys"
            icon={KeyRound}
            accent="bg-violet-500/10 text-violet-500"
          />
          <MetricCard
            label="Running VMs"
            value={String(snapshot.totals.runningVms)}
            unit="/5"
            delta="Hypervisor hosts"
            icon={Server}
            accent="bg-emerald-500/10 text-emerald-500"
          />
        </div>

        {/* Telemetry Charts */}
        <div className="grid gap-6 lg:grid-cols-2 mb-6">
          {/* Ollama Load + Token Throughput */}
          <GlassCard className="lg:col-span-1 p-0">
            <CardHeader className="px-6 py-4">
              <CardTitle className="text-sm font-semibold text-slate-900 dark:text-white">Ollama Load & Token Throughput</CardTitle>
            </CardHeader>
            <CardContent className="px-6 pb-6">
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={snapshot.telemetry} margin={{ top: 10, right: 20, bottom: 0, left: 0 }}>
                    <defs>
                      <linearGradient id="colorOllama" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.8} />
                        <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(0,0,0,0.04)" vertical={false} />
                    <XAxis dataKey="time" stroke="rgba(0,0,0,0.3)" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis stroke="rgba(0,0,0,0.3)" fontSize={11} tickLine={false} axisLine={false} />
                    <Tooltip contentStyle={{ backgroundColor: "rgba(255,255,255,0.9)", border: "1px solid rgba(0,0,0,0.08)", borderRadius: 8 }} />
                    <Line type="monotone" dataKey="ollamaLoad" stroke="#3b82f6" strokeWidth={3} dot={false} name="Ollama Load %" />
                    <Line type="monotone" dataKey="tokenThroughput" stroke="#06b6d4" strokeWidth={3} dot={false} name="Token Throughput" />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-4 flex items-center justify-between text-xs">
                <span className="text-slate-500 dark:text-slate-400">Current</span>
                <span className="font-medium text-slate-900 dark:text-white">
                  Load {snapshot.telemetry[snapshot.telemetry.length - 1].ollamaLoad}% · {formatNumber(snapshot.telemetry[snapshot.telemetry.length - 1].tokenThroughput)} tok/s
                </span>
              </div>
            </CardContent>
          </GlassCard>

          {/* VM Resource Allocation */}
          <GlassCard className="lg:col-span-1 p-0">
            <CardHeader className="px-6 py-4">
              <CardTitle className="text-sm font-semibold text-slate-900 dark:text-white">VM Resource Allocation</CardTitle>
            </CardHeader>
            <CardContent className="px-6 pb-6">
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={snapshot.vms} margin={{ top: 10, right: 20, bottom: 0, left: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(0,0,0,0.04)" vertical={false} />
                    <XAxis dataKey="name" stroke="rgba(0,0,0,0.3)" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis stroke="rgba(0,0,0,0.3)" fontSize={11} tickLine={false} axisLine={false} />
                    <Tooltip contentStyle={{ backgroundColor: "rgba(255,255,255,0.9)", border: "1px solid rgba(0,0,0,0.08)", borderRadius: 8 }} />
                    <Bar dataKey="vcpu" fill="#3b82f6" radius={[4, 4, 0, 0]} name="vCPU" />
                    <Bar dataKey="memoryGb" fill="#8b5cf6" radius={[4, 4, 0, 0]} name="Memory (GB)" />
                    <Bar dataKey="diskGb" fill="#06b6d4" radius={[4, 4, 0, 0]} name="Disk (GB)" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-4 flex items-center justify-between text-xs">
                <span className="text-slate-500 dark:text-slate-400">Totals</span>
                <span className="font-medium text-slate-900 dark:text-white">
                  {formatNumber(snapshot.vms.reduce((n, v) => n + v.vcpu, 0))} vCPU ·{" "}
                  {snapshot.vms.reduce((n, v) => n + v.memoryGb, 0)} GB RAM ·{" "}
                  {formatBytes(snapshot.vms.reduce((n, v) => n + v.diskGb, 0) * 1024 * 1024 * 1024)}
                </span>
              </div>
            </CardContent>
          </GlassCard>
        </div>

        {/* Timeline Scrubber */}
        <GlassCard className="p-6 mb-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Timeline Scrubber</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Rewind all infrastructure metrics, VM states, and audit tables to historical snapshots / backup states
              </p>
            </div>
            <Badge className={cn("px-2.5 py-1 text-[10px]", theme === "dark" ? "bg-blue-500/20 text-blue-400 border-blue-500/30" : "bg-blue-50 text-blue-600 border-blue-100")}>
              {snapshot.label} · {snapshot.subtitle}
            </Badge>
          </div>
          <div className="relative mt-2">
            <input
              type="range"
              min="0"
              max={SNAPSHOTS.length - 1}
              step="1"
              value={scrubberIndex}
              onChange={handleScrubberChange}
              className="w-full h-2 bg-slate-200/60 dark:bg-white/10 rounded-lg appearance-none cursor-pointer accent-blue-600 dark:accent-blue-400"
            />
            <div className="absolute -top-8 left-0 w-full flex justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
              {SNAPSHOTS.map((s, i) => (
                <span key={s.label} style={{ left: `${(i / (SNAPSHOTS.length - 1)) * 100}%`, transform: "translateX(-50%)" }}>
                  {s.label}
                </span>
              ))}
            </div>
          </div>
          <div className="mt-6 grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
            <div className="flex items-center gap-2">
              <div className="h-2 w-2 rounded-full bg-blue-500" />
              <span className="text-slate-500 dark:text-slate-400">Ollama Load</span>
              <span className="ml-auto font-medium text-slate-900 dark:text-white">{snapshot.totals.ollamaLoad}%</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="h-2 w-2 rounded-full bg-cyan-500" />
              <span className="text-slate-500 dark:text-slate-400">Token Throughput</span>
              <span className="ml-auto font-medium text-slate-900 dark:text-white">{formatNumber(snapshot.totals.tokenThroughput)}</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="h-2 w-2 rounded-full bg-violet-500" />
              <span className="text-slate-500 dark:text-slate-400">API Key Usage</span>
              <span className="ml-auto font-medium text-slate-900 dark:text-white">{snapshot.totals.apiKeyUsage}</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="h-2 w-2 rounded-full bg-emerald-500" />
              <span className="text-slate-500 dark:text-slate-400">Running VMs</span>
              <span className="ml-auto font-medium text-slate-900 dark:text-white">{snapshot.totals.runningVms}/5</span>
            </div>
          </div>
        </GlassCard>

        {/* Libvirt Orchestration Control Bar */}
        <GlassCard className="p-5 mb-6">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 mr-auto">
              <Cpu className="h-4 w-4 text-slate-500 dark:text-slate-400" />
              <span className="text-sm font-semibold text-slate-900 dark:text-white">Libvirt Orchestration</span>
            </div>
            <Button
              size="sm"
              className="text-xs"
              onClick={() => handleLibvirtAction("clone")}
            >
              <Copy className="mr-1.5 h-3.5 w-3.5" /> Clone Golden Template
            </Button>
            <Button size="sm" variant="outline" className="text-xs border-slate-200 dark:border-white/10" onClick={() => handleLibvirtAction("start")}>
              <Play className="mr-1.5 h-3.5 w-3.5" /> Start
            </Button>
            <Button size="sm" variant="outline" className="text-xs border-slate-200 dark:border-white/10" onClick={() => handleLibvirtAction("stop")}>
              <Pause className="mr-1.5 h-3.5 w-3.5" /> Stop
            </Button>
            <Button size="sm" variant="outline" className="text-xs border-slate-200 dark:border-white/10" onClick={() => handleLibvirtAction("reboot")}>
              <RotateCcw className="mr-1.5 h-3.5 w-3.5" /> Reboot
            </Button>
            <Button size="sm" variant="outline" className="text-xs border-slate-200 dark:border-white/10" onClick={() => handleLibvirtAction("backup")}>
              <Database className="mr-1.5 h-3.5 w-3.5" /> Snapshot Backup
            </Button>
            <Button size="sm" variant="outline" className="text-xs border-slate-200 dark:border-white/10" onClick={() => handleLibvirtAction("restore")}>
              <Database className="mr-1.5 h-3.5 w-3.5" /> Restore Snapshot
            </Button>
          </div>
          {libvirtAction && (
            <div className="mt-3 flex items-center gap-2 text-xs text-emerald-600 dark:text-emerald-400 animate-pulse">
              <CheckCircle2 className="h-4 w-4" />
              {libvirtAction === "clone" && "Cloning golden template…"}
              {libvirtAction === "start" && "Starting VM…"}
              {libvirtAction === "stop" && "Stopping VM…"}
              {libvirtAction === "reboot" && "Rebooting VM…"}
              {libvirtAction === "backup" && "Creating snapshot backup…"}
              {libvirtAction === "restore" && "Restoring snapshot…"}
            </div>
          )}
        </GlassCard>

        {/* VM Inventory + Audit Logs */}
        <div className="grid gap-6 lg:grid-cols-12">
          {/* VM Inventory */}
          <div className="lg:col-span-7">
            <GlassCard className="p-0 flex flex-col h-full">
              <CardHeader className="px-6 py-4 flex items-center justify-between">
                <CardTitle className="text-sm font-semibold text-slate-900 dark:text-white">VM Inventory</CardTitle>
                <Badge variant="outline" className="text-xs">{snapshot.vms.length} VMs</Badge>
              </CardHeader>
              <CardContent className="px-0 pt-0 pb-6">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-xs font-medium text-slate-500 dark:text-slate-400 px-6 py-3">Name</TableHead>
                      <TableHead className="text-xs font-medium text-slate-500 dark:text-slate-400 px-6 py-3">Host</TableHead>
                      <TableHead className="text-xs font-medium text-slate-500 dark:text-slate-400 px-6 py-3">vCPU</TableHead>
                      <TableHead className="text-xs font-medium text-slate-500 dark:text-slate-400 px-6 py-3">RAM</TableHead>
                      <TableHead className="text-xs font-medium text-slate-500 dark:text-slate-400 px-6 py-3">Disk</TableHead>
                      <TableHead className="text-xs font-medium text-slate-500 dark:text-slate-400 px-6 py-3">State</TableHead>
                      <TableHead className="text-xs font-medium text-slate-500 dark:text-slate-400 px-6 py-3">Last Activity</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {snapshot.vms.map((vm) => (
                      <TableRow key={vm.id} className="hover:bg-slate-50/50 dark:hover:bg-white/5 transition-colors border-b border-slate-100/50 dark:border-white/5 last:border-0">
                        <TableCell className="px-6 py-3.5 text-xs font-medium text-slate-900 dark:text-white">{vm.name}</TableCell>
                        <TableCell className="px-6 py-3.5 text-xs text-slate-600 dark:text-slate-300">{vm.host}</TableCell>
                        <TableCell className="px-6 py-3.5 text-xs font-mono text-slate-900 dark:text-white">{vm.vcpu}</TableCell>
                        <TableCell className="px-6 py-3.5 text-xs font-mono text-slate-900 dark:text-white">{vm.memoryGb} GB</TableCell>
                        <TableCell className="px-6 py-3.5 text-xs font-mono text-slate-900 dark:text-white">{vm.diskGb} GB</TableCell>
                        <TableCell className="px-6 py-3.5">
                          <StatusBadge status={vm.state} />
                        </TableCell>
                        <TableCell className="px-6 py-3.5 text-xs text-slate-500 dark:text-slate-400">{vm.lastActivity}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </GlassCard>
          </div>

          {/* Profile Drill-down + Audit Logs */}
          <div className="lg:col-span-5">
            <GlassCard className="p-0 flex flex-col h-full">
              <CardHeader className="px-6 py-4">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-2xl bg-gradient-to-br from-blue-500 to-cyan-500 flex items-center justify-center text-white font-bold shadow-lg shadow-blue-500/30">
                    {getInitials(OPERATOR.name)}
                  </div>
                  <div>
                    <p className="text-sm font-bold text-slate-900 dark:text-white">{OPERATOR.name}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{OPERATOR.email}</p>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="px-6 pb-0">
                <div className="grid gap-3">
                  {[
                    { label: "Role", value: OPERATOR.role },
                    { label: "Tenant", value: OPERATOR.tenant },
                    { label: "Last activity", value: "just now" },
                    { label: "Access level", value: "Operator", badge: "RBAC" },
                  ].map((row) => (
                    <div key={row.label} className="flex justify-between items-center border-b border-slate-100/50 dark:border-white/5 pb-2">
                      <span className="text-xs text-slate-500 dark:text-slate-400">{row.label}</span>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-medium text-slate-900 dark:text-white">{row.value}</span>
                        {row.badge && (
                          <Badge variant="outline" className="text-[10px] px-2 py-0.5 border-slate-200 dark:border-white/10">
                            {row.badge}
                          </Badge>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
              <Separator className="my-0 border-slate-200/50 dark:border-white/5" />
              <CardContent className="px-6 pb-6">
                <p className="text-xs font-semibold text-slate-900 dark:text-white uppercase tracking-wider mb-3">Access / Transaction Logs</p>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-[10px] font-medium text-slate-500 dark:text-slate-400 px-3 py-2">Time</TableHead>
                      <TableHead className="text-[10px] font-medium text-slate-500 dark:text-slate-400 px-3 py-2">Operator</TableHead>
                      <TableHead className="text-[10px] font-medium text-slate-500 dark:text-slate-400 px-3 py-2">Action</TableHead>
                      <TableHead className="text-[10px] font-medium text-slate-500 dark:text-slate-400 px-3 py-2">Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {snapshot.audit.map((entry) => (
                      <TableRow key={entry.id} className="hover:bg-slate-50/50 dark:hover:bg-white/5 transition-colors border-b border-slate-100/50 dark:border-white/5 last:border-0">
                        <TableCell className="px-3 py-2.5 text-[10px] text-slate-500 dark:text-slate-400">{entry.time}</TableCell>
                        <TableCell className="px-3 py-2.5 text-[10px] text-slate-900 dark:text-white truncate max-w-[120px]">{entry.operator}</TableCell>
                        <TableCell className="px-3 py-2.5 text-[10px] font-mono text-slate-600 dark:text-slate-300">{entry.action}</TableCell>
                        <TableCell className="px-3 py-2.5">
                          <StatusBadge status={entry.status} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </GlassCard>
          </div>
        </div>
      </div>
    </div>
  );
}
