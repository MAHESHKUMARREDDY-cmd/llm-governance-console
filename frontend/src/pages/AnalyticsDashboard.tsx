"use client";

import React, { useState, useCallback, useMemo } from "react";
import {
  LayoutDashboard,
  Activity,
  TrendingUp,
  Users,
  CreditCard,
  ShieldCheck,
  Clock,
  User,
  Sun,
  Moon,
  ArrowRight,
  ChevronRight,
  MoreHorizontal,
  Mail,
  Phone,
  Globe,
} from "lucide-react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  AreaChart,
  Area,
} from "recharts";
import { cn, formatCurrency, formatNumber, formatRelativeTime, getInitials } from "@/lib/utils";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const SIDEBAR_WIDTH = 260;

interface KPIStat {
  label: string;
  value: string;
  delta: string;
  deltaPositive: boolean;
  icon: React.ElementType;
  accent: string;
}

interface ChartPoint {
  name: string;
  revenue: number;
  users: number;
  transactions: number;
}

interface Transaction {
  id: string;
  date: string;
  user: string;
  type: "payment" | "refund" | "subscription" | "payout";
  amount: number;
  status: "completed" | "pending" | "failed";
}

const SNAPSHOTS: ChartPoint[] = [
  { name: "Mon", revenue: 4200, users: 1240, transactions: 310 },
  { name: "Tue", revenue: 5100, users: 1380, transactions: 385 },
  { name: "Wed", revenue: 6200, users: 1520, transactions: 440 },
  { name: "Thu", revenue: 5400, users: 1410, transactions: 405 },
  { name: "Fri", revenue: 7100, users: 1680, transactions: 520 },
  { name: "Sat", revenue: 8300, users: 1890, transactions: 610 },
  { name: "Sun", revenue: 9100, users: 2010, transactions: 680 },
];

const TIME_LABELS = ["Now", "-1h", "-6h", "-24h", "-7d", "-30d"];

const KPI_DATA: KPIStat[] = [
  {
    label: "Revenue",
    value: "$84.2k",
    delta: "+12.4%",
    deltaPositive: true,
    icon: TrendingUp,
    accent: "text-emerald-500",
  },
  {
    label: "Active Users",
    value: "2.1k",
    delta: "+8.1%",
    deltaPositive: true,
    icon: Users,
    accent: "text-indigo-500",
  },
  {
    label: "Transactions",
    value: "12.4k",
    delta: "+4.2%",
    deltaPositive: true,
    icon: CreditCard,
    accent: "text-violet-500",
  },
  {
    label: "Avg. Session",
    value: "14m",
    delta: "-1.3%",
    deltaPositive: false,
    icon: Clock,
    accent: "text-amber-500",
  },
];

const TRANSACTIONS: Transaction[] = [
  { id: "TX-1029", date: "2m ago", user: "Aria Chen", type: "payment", amount: 249.0, status: "completed" },
  { id: "TX-1028", date: "12m ago", user: "Darius Boone", type: "subscription", amount: 89.0, status: "completed" },
  { id: "TX-1027", date: "45m ago", user: "Lina Voss", type: "refund", amount: -49.0, status: "pending" },
  { id: "TX-1026", date: "2h ago", user: "Mira Sato", type: "payment", amount: 199.0, status: "completed" },
  { id: "TX-1025", date: "5h ago", user: "Omar Yusuf", type: "payout", amount: -1200.0, status: "completed" },
  { id: "TX-1024", date: "8h ago", user: "Talia Reed", type: "subscription", amount: 89.0, status: "failed" },
  { id: "TX-1023", date: "1d ago", user: "Jalen Moss", type: "payment", amount: 349.0, status: "completed" },
  { id: "TX-1022", date: "2d ago", user: "Sofia Kim", type: "payment", amount: 149.0, status: "completed" },
];

const SIDE_NAV = [
  { label: "Overview", icon: LayoutDashboard, href: "/analytics" },
  { label: "Revenue", icon: TrendingUp, href: "/analytics/revenue" },
  { label: "Users", icon: Users, href: "/analytics/users" },
  { label: "Billing", icon: CreditCard, href: "/analytics/billing" },
  { label: "Security", icon: ShieldCheck, href: "/analytics/security" },
];

const USER = { name: "Alex Rivera", email: "alex@nebula.io", role: "Admin", initials: "AR" };

function GlassCard({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <Card
      className={cn(
        "bg-white/40 backdrop-blur-md border-white/30 shadow-[0_8px_32px_0_rgba(0,0,0,0.06)] transition-all duration-300 hover:shadow-[0_12px_40px_0_rgba(0,0,0,0.08)] dark:bg-slate-900/30 dark:border-white/10",
        className
      )}
    >
      {children}
    </Card>
  );
}

function KPIItem({ stat }: { stat: KPIStat }) {
  const Icon = stat.icon;
  return (
    <GlassCard className="p-5 group relative overflow-hidden">
      <div className="absolute right-5 top-5 h-10 w-10 rounded-full bg-[stat.accent]/10 flex items-center justify-center group-hover:scale-110 transition-transform">
        <Icon className="h-5 w-5" style={{ color: "inherit" }} />
      </div>
      <div className="relative z-10 flex items-center justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">{stat.label}</p>
          <p className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">{stat.value}</p>
        </div>
        <div className="flex items-center gap-1">
          <span
            className={cn(
              "text-xs font-semibold",
              stat.deltaPositive ? "text-emerald-500" : "text-rose-500",
              "dark:text-emerald-400 dark:text-rose-400"
            )}
          >
            {stat.delta}
          </span>
        </div>
      </div>
    </GlassCard>
  );
}

function Sparkline({ data, color }: { data: ChartPoint[]; color: string }) {
  const values = data.map((d) => d.revenue);
  const max = Math.max(...values);
  const min = Math.min(...values);
  return (
    <div className="h-12 w-full">
      <svg className="w-full h-full" viewBox="0 0 100 30" fill="none">
        <polyline
          points={data
            .map((_, i) => {
              const x = (i / (data.length - 1)) * 100;
              const y = 30 - ((values[i] - min) / (max - min || 1)) * 24;
              return `${x},${y}`;
            })
            .join(" ")}
          stroke={color}
          strokeWidth="2"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

export function AnalyticsDashboard() {
  const [dark, setDark] = useState(false);
  const [scrubberIndex, setScrubberIndex] = useState(SNAPSHOTS.length - 1);
  const [drillDown, setDrillDown] = useState(false);
  const [activeNav, setActiveNav] = useState("/analytics");

  const snapshot = useMemo(() => SNAPSHOTS[scrubberIndex], [scrubberIndex]);
  const progress = useMemo(() => scrubberIndex / (SNAPSHOTS.length - 1), [scrubberIndex]);

  const toggleTheme = useCallback(() => setDark((d) => !d), []);

  const handleScrubberChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setScrubberIndex(Number(e.target.value));
  }, []);

  const rootStyle: React.CSSProperties = {
    colorScheme: dark ? "dark" : "light",
  };

  return (
    <div
      style={rootStyle}
      className={cn(
        "flex min-h-full min-w-0 transition-colors duration-500",
        dark ? "bg-slate-950 text-slate-100" : "bg-slate-50 text-slate-900"
      )}
    >
      {/* Glass Sidebar */}
      <aside
        className={cn(
          "hidden sticky top-0 h-screen w-64 shrink-0 border-r",
          dark ? "border-white/10 bg-slate-900/60 backdrop-blur-xl" : "border-slate-200/60 bg-white/70 backdrop-blur-lg",
          "flex flex-col transition-colors duration-500"
        )}
      >
        <div className="flex items-center gap-3 px-6 py-5">
          <div className="h-8 w-8 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-500 flex items-center justify-center text-white font-bold text-xs shadow-lg shadow-indigo-500/20">
            N
          </div>
          <span className="font-semibold text-slate-900 dark:text-white tracking-tight">Nebula</span>
        </div>

        <nav className="flex-1 px-3 py-2 space-y-1">
          {SIDE_NAV.map((item) => {
            const Icon = item.icon;
            const isActive = activeNav === item.href;
            return (
              <button
                key={item.label}
                onClick={() => setActiveNav(item.href)}
                className={cn(
                  "flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all duration-200",
                  isActive
                    ? "bg-indigo-600/20 text-indigo-600 dark:bg-indigo-500/30 dark:text-indigo-400 shadow-[0_0_20px_rgba(79,70,229,0.15)]"
                    : "text-slate-500 dark:text-slate-400 hover:bg-slate-100/60 dark:hover:bg-white/10 hover:text-slate-700 dark:hover:text-slate-200"
                )}
              >
                <Icon className="h-5 w-5 shrink-0" />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="px-4 py-4 border-t border-white/10 dark:border-white/5">
          <button
            onClick={toggleTheme}
            className="flex items-center gap-3 w-full px-3 py-2.5 rounded-xl text-sm font-medium text-slate-500 dark:text-slate-400 hover:bg-slate-100/60 dark:hover:bg-white/10 transition-colors"
          >
            {dark ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            {dark ? "Light mode" : "Dark mode"}
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className={cn("min-w-0 flex-1 px-6 pt-6 pb-12", dark ? "dark" : "")}>
        {/* Top Header */}
        <header className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 mb-8">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">Analytics</h1>
            <p className="text-slate-500 dark:text-slate-400 text-sm mt-1">
              Real-time performance overview · {TIME_LABELS[scrubberIndex]}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              className={cn(
                "flex items-center gap-2 px-3 py-2 rounded-xl border transition-colors duration-200",
                dark
                  ? "border-white/10 bg-white/5 text-white hover:bg-white/10"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              )}
            >
              <MoreHorizontal className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2 pl-2 border-l border-white/20 dark:border-white/10">
              <div className="flex flex-col items-end">
                <p className="text-sm font-medium text-slate-900 dark:text-white">{USER.name}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">{USER.role}</p>
              </div>
              <Avatar className="h-9 w-9 border border-white/30 dark:border-white/10 ml-2">
                <AvatarImage alt={USER.name} />
                <AvatarFallback>{getInitials(USER.name)}</AvatarFallback>
              </Avatar>
            </div>
          </div>
        </header>

        {/* KPI Strip */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 mb-8">
          {KPI_DATA.map((stat) => (
            <KPIItem key={stat.label} stat={stat} />
          ))}
        </div>

        {/* Charts Row */}
        <div className="grid gap-6 lg:grid-cols-2 mb-8">
          {/* Revenue Trend */}
          <GlassCard className="lg:col-span-1 p-0">
            <CardHeader className="px-6 py-4">
              <CardTitle className="text-sm font-semibold text-slate-900 dark:text-white">Revenue Trend</CardTitle>
            </CardHeader>
            <CardContent className="px-6 pb-6">
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={SNAPSHOTS.slice(0, scrubberIndex + 1)} margin={{ top: 20, right: 20, bottom: 0, left: 0 }}>
                    <defs>
                      <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.8} />
                        <stop offset="95%" stopColor="#4f46e5" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(0,0,0,0.04)" vertical={false} />
                    <XAxis dataKey="name" stroke="rgba(0,0,0,0.3)" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis stroke="rgba(0,0,0,0.3)" fontSize={11} tickLine={false} axisLine={false} hide />
                    <Tooltip contentStyle={{ backgroundColor: "rgba(255,255,255,0.85)", border: "1px solid rgba(0,0,0,0.08)", borderRadius: 8, color: "#0f172a" }} />
                    <Line type="monotone" dataKey="revenue" stroke="#4f46e5" strokeWidth={3} dot={false} />
                    <Area type="monotone" dataKey="revenue" fill="url(#colorRevenue)" />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-4 flex items-center justify-between">
                <span className="text-xs font-medium text-slate-900 dark:text-white">Current run-rate</span>
                <span className="text-xs font-bold text-slate-900 dark:text-white">${formatCurrency(snapshot.revenue, "USD").replace("$", "")}</span>
              </div>
            </CardContent>
          </GlassCard>

          {/* User Growth */}
          <GlassCard className="lg:col-span-1 p-0">
            <CardHeader className="px-6 py-4">
              <CardTitle className="text-sm font-semibold text-slate-900 dark:text-white">User Growth</CardTitle>
            </CardHeader>
            <CardContent className="px-6 pb-6">
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={SNAPSHOTS.slice(0, scrubberIndex + 1)} margin={{ top: 20, right: 20, bottom: 0, left: 0 }}>
                    <defs>
                      <linearGradient id="colorUsers" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#9333ea" stopOpacity={0.8} />
                        <stop offset="95%" stopColor="#9333ea" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(0,0,0,0.04)" vertical={false} />
                    <XAxis dataKey="name" stroke="rgba(0,0,0,0.3)" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis stroke="rgba(0,0,0,0.3)" fontSize={11} tickLine={false} axisLine={false} hide />
                    <Tooltip contentStyle={{ backgroundColor: "rgba(255,255,255,0.85)", border: "1px solid rgba(0,0,0,0.08)", borderRadius: 8, color: "#0f172a" }} />
                    <Area type="monotone" dataKey="users" stroke="#9333ea" strokeWidth={3} dot={false} fill="url(#colorUsers)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-4 flex items-center justify-between">
                <span className="text-xs font-medium text-slate-900 dark:text-white">Active users</span>
                <span className="text-xs font-bold text-slate-900 dark:text-white">{formatNumber(snapshot.users)}</span>
              </div>
            </CardContent>
          </GlassCard>
        </div>

        {/* Timeline Scrubber */}
        <GlassCard className="p-6 mb-8">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Time Rewind Scrubber</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Drag to rewind metrics and tables to a historical snapshot
              </p>
            </div>
            <Badge
              className={cn(
                "px-2.5 py-1 text-[10px]",
                dark ? "bg-indigo-500/20 text-indigo-400 border-indigo-500/30" : "bg-indigo-50 text-indigo-600 border-indigo-100"
              )}
            >
              {TIME_LABELS[scrubberIndex]}
            </Badge>
          </div>
          <div className="relative h-6 mt-2">
            <input
              type="range"
              min="0"
              max={SNAPSHOTS.length - 1}
              step="1"
              value={scrubberIndex}
              onChange={handleScrubberChange}
              className="w-full h-2 bg-slate-200/60 dark:bg-white/10 rounded-lg appearance-none cursor-pointer accent-indigo-600 dark:accent-indigo-400"
            />
            <div className="absolute -top-8 left-0 w-full flex justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
              {TIME_LABELS.map((label, i) => (
                <span key={label} style={{ left: `${(i / (SNAPSHOTS.length - 1)) * 100}%`, transform: "translateX(-50%)" }}>
                  {label}
                </span>
              ))}
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-4 text-xs">
            <div className="flex items-center gap-2">
              <div className="h-2 w-2 rounded-full bg-indigo-500" />
              <span className="text-slate-500 dark:text-slate-400">Revenue</span>
            </div>
            <div className="flex items-center gap-2 justify-end">
              <span className="text-slate-900 dark:text-white font-medium">{formatCurrency(snapshot.revenue)}</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="h-2 w-2 rounded-full bg-violet-500" />
              <span className="text-slate-500 dark:text-slate-400">Users</span>
            </div>
            <div className="flex items-center gap-2 justify-end">
              <span className="text-slate-900 dark:text-white font-medium">{formatNumber(snapshot.users)}</span>
            </div>
          </div>
        </GlassCard>

        {/* Floating Cards Row */}
        <div className="grid gap-4 md:grid-cols-3 mb-8">
          {[
            { title: "Conversion", value: "3.4%", icon: Activity, accent: "text-rose-500", subtitle: "vs 2.9% last period" },
            { title: "Churn Rate", value: "1.2%", icon: Users, accent: "text-emerald-500", subtitle: "vs 1.8% last period" },
            { title: "Uptime", value: "99.98%", icon: ShieldCheck, accent: "text-indigo-500", subtitle: "4 nines SLA" },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <GlassCard className="p-5 group cursor-default relative overflow-hidden">
                <div className="absolute right-4 top-4 h-8 w-8 rounded-full bg-[card.accent]/10 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                  <Icon className="h-4 w-4" style={{ color: "inherit" }} />
                </div>
                <div className="relative z-10 flex flex-col">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">{card.title}</p>
                  <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">{card.value}</p>
                  <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">{card.subtitle}</p>
                </div>
              </GlassCard>
            );
          })}
        </div>

        {/* Bottom Split: Transactions + Profile Drill-down */}
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Transactions */}
          <div className="lg:col-span-7">
            <GlassCard className="p-0 flex flex-col h-full">
              <CardHeader className="px-6 py-4 flex items-center justify-between">
                <CardTitle className="text-sm font-semibold text-slate-900 dark:text-white">Transaction Logs</CardTitle>
                <Button variant="outline" size="sm" className="px-3 py-1.5 text-xs border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/5">
                  Export <ArrowRight className="ml-1 h-3 w-3" />
                </Button>
              </CardHeader>
              <CardContent className="px-0 pt-0 pb-6">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-xs font-medium text-slate-500 dark:text-slate-400 px-6 py-3">ID</TableHead>
                      <TableHead className="text-xs font-medium text-slate-500 dark:text-slate-400 px-6 py-3">Date</TableHead>
                      <TableHead className="text-xs font-medium text-slate-500 dark:text-slate-400 px-6 py-3">User</TableHead>
                      <TableHead className="text-xs font-medium text-slate-500 dark:text-slate-400 px-6 py-3">Type</TableHead>
                      <TableHead className="text-xs font-medium text-slate-500 dark:text-slate-400 px-6 py-3 text-right">Amount</TableHead>
                      <TableHead className="text-xs font-medium text-slate-500 dark:text-slate-400 px-6 py-3">Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {TRANSACTIONS.map((tx) => (
                      <TableRow key={tx.id} className="hover:bg-slate-50/50 dark:hover:bg-white/5 transition-colors border-b border-slate-100/50 dark:border-white/5 last:border-0">
                        <TableCell className="px-6 py-3.5 text-xs font-mono text-slate-500 dark:text-slate-400">{tx.id}</TableCell>
                        <TableCell className="px-6 py-3.5 text-xs text-slate-600 dark:text-slate-300">{tx.date}</TableCell>
                        <TableCell className="px-6 py-3.5 text-xs font-medium text-slate-900 dark:text-white">
                          <div className="flex items-center gap-2">
                            <Avatar className="h-6 w-6 border border-white/20 dark:border-white/10">
                              <AvatarFallback>{getInitials(tx.user)}</AvatarFallback>
                            </Avatar>
                            {tx.user}
                          </div>
                        </TableCell>
                        <TableCell className="px-6 py-3.5 text-xs text-slate-600 dark:text-slate-300 capitalize">{tx.type}</TableCell>
                        <TableCell className="px-6 py-3.5 text-xs font-mono text-right text-slate-900 dark:text-white">
                          {tx.amount < 0 ? "-" : "+"}${Math.abs(tx.amount).toFixed(2)}
                        </TableCell>
                        <TableCell className="px-6 py-3.5 text-right">
                          <Badge
                            variant={tx.status === "completed" ? "default" : tx.status === "pending" ? "secondary" : "destructive"}
                            className="text-xs px-2 py-1"
                          >
                            {tx.status}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </GlassCard>
          </div>

          {/* Profile Drill-down */}
          <div className="lg:col-span-5">
            <GlassCard className="p-0 flex flex-col h-full">
              <CardHeader className="px-6 py-4">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-500 flex items-center justify-center text-white font-bold shadow-lg shadow-indigo-500/30">
                    {USER.initials}
                  </div>
                  <div>
                    <p className="text-sm font-bold text-slate-900 dark:text-white">{USER.name}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{USER.email}</p>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="px-6 pb-0">
                <div className="grid gap-3">
                  {[
                    { label: "Plan", value: "Enterprise", badge: "Pro" },
                    { label: "Member since", value: "Mar 2024" },
                    { label: "Last login", value: "2m ago" },
                    { label: "Sessions", value: "142" },
                  ].map((row) => (
                    <div key={row.label} className="flex justify-between items-center border-b border-slate-100/50 dark:border-white/5 pb-2">
                      <span className="text-xs text-slate-500 dark:text-slate-400">{row.label}</span>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-medium text-slate-900 dark:text-white">{row.value}</span>
                        <Badge variant="outline" className="text-[10px] px-2 py-0.5 border-slate-200 dark:border-white/10">
                          {row.badge}
                        </Badge>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
              <Separator className="my-0 border-slate-200/50 dark:border-white/5" />
              <CardContent className="px-6 pb-6">
                <p className="text-xs font-semibold text-slate-900 dark:text-white uppercase tracking-wider mb-3">Recent Activity</p>
                <div className="space-y-3">
                  {[...TRANSACTIONS].slice(0, 4).map((tx) => (
                    <div key={tx.id} className="flex items-start gap-3">
                      <div className="h-8 w-8 shrink-0 rounded-lg bg-slate-100/60 dark:bg-white/10 flex items-center justify-center text-slate-500 dark:text-slate-400">
                        <Mail className="h-4 w-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-medium text-slate-900 dark:text-white leading-tight">{tx.type} — ${Math.abs(tx.amount).toFixed(2)}</p>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">{tx.date} · {tx.status}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </GlassCard>
          </div>
        </div>
      </div>
    </div>
  );
}
