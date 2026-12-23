import { NavLink, Outlet } from "react-router-dom";
import {
  BarChart3,
  ClipboardList,
  Cloud,
  Gauge,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Moon,
  Server,
  ServerCog,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  Users,
  AlertTriangle,
  Activity,
  Bot,
  CreditCard,
  FileText,
  Monitor,
  Zap,
  Menu,
  ChevronRight,
  type LucideIcon,
} from "lucide-react";
import { signOut } from "@/lib/demoApi";
import { cn } from "@/lib/utils";
import { useState, useEffect } from "react";

interface NavItem {
  id: string;
  label: string;
  icon: LucideIcon;
}

const navGroups: Array<{ label: string; items: NavItem[] }> = [
  {
    label: "Overview",
    items: [{ id: "dashboard", label: "Dashboard", icon: LayoutDashboard }],
  },
  {
    label: "Infrastructure",
    items: [
      { id: "ollama", label: "Ollama Servers", icon: Server },
      { id: "models-agents", label: "Models & agents", icon: Bot },
      { id: "deployments", label: "Deployments", icon: Monitor },
      { id: "platforms", label: "Platforms", icon: Cloud },
      { id: "vm", label: "VM Management", icon: ServerCog },
    ],
  },
  {
    label: "Governance",
    items: [
      { id: "subscriptions", label: "Subscriptions", icon: ClipboardList },
      { id: "policies", label: "Policies", icon: FileText },
      { id: "users", label: "Users", icon: Users },
      { id: "access-control", label: "Access & Roles", icon: ShieldCheck },
      { id: "api-keys", label: "API Keys", icon: KeyRound },
    ],
  },
  {
    label: "Insights",
    items: [
      { id: "reports", label: "Reports", icon: BarChart3 },
      { id: "evaluations", label: "Evaluations", icon: AlertTriangle },
      { id: "feature-preview", label: "Feature Preview", icon: Sparkles },
      { id: "crud-smoke-check", label: "CRUD smoke checks", icon: Activity },
    ],
  },
  {
    label: "Security",
    items: [
      { id: "security-center", label: "Security center", icon: ShieldCheck },
      { id: "audit-logs", label: "Audit logs", icon: FileText },
      { id: "incidents", label: "Incidents", icon: AlertTriangle },
    ],
  },
  {
    label: "Operations",
    items: [
      { id: "ai-cost-management", label: "AI cost management", icon: CreditCard },
      { id: "integrations", label: "Integrations", icon: Zap },
      { id: "settings", label: "Organization settings", icon: Settings },
    ],
  },
];

export function DashboardLayout() {
  const email = window.localStorage.getItem("auth_email") || "";
  const audience = window.localStorage.getItem("auth_audience") || "internal";
  const orgName = window.localStorage.getItem("auth_org") || "Your organization";
  const roleLabel = audience === "partner" ? "Partner" : "Member";
  const environment = window.localStorage.getItem("llm_environment") || "Production";
  const initials = email ? email.charAt(0).toUpperCase() : "L";
  const [isDark, setIsDark] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const roleColor = (aud: string) => {
    switch (aud) {
      case "partner": return "bg-amber-50 text-amber-700 border-amber-100";
      case "internal": return "bg-emerald-50 text-emerald-700 border-emerald-100";
      default: return "bg-slate-50 text-slate-600 border-slate-200";
    }
  };

  const envColor = (env: string) => {
    switch (env) {
      case "demo": return "bg-slate-100 text-slate-600 border-slate-200";
      case "production": return "bg-emerald-50 text-emerald-700 border-emerald-100";
      default: return "bg-slate-50 text-slate-600 border-slate-200";
    }
  };

  const toggleTheme = () => {
    setIsDark((prev) => {
      const next = !prev;
      try {
        document.documentElement.classList.toggle("dark", next);
        document.documentElement.dataset.theme = next ? "dark" : "light";
        window.localStorage.setItem("llm-theme", next ? "dark" : "light");
        window.localStorage.removeItem("theme");
      } catch {}
      return next;
    });
  };

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem("llm-theme") || window.localStorage.getItem("theme");
      const next = stored === "dark" || stored === "light" ? stored === "dark" : false;
      setIsDark(next);
      document.documentElement.classList.toggle("dark", next);
      document.documentElement.dataset.theme = next ? "dark" : "light";
    } catch {}
  }, []);

  const isActive = (id: string) => location.pathname === `/${id}` || location.pathname.startsWith(`/${id}/`);

  return (
    <div className="flex h-screen w-full overflow-hidden bg-background text-foreground antialiased">
      <nav className={cn(
          "sidebar fixed inset-y-0 left-0 z-40 flex h-screen w-64 shrink-0 flex-col border-r border-border bg-surface backdrop-blur-md transition-transform duration-300 md:static md:inset-auto md:translate-x-0 md:overflow-y-auto",
          sidebarOpen ? "translate-x-0" : "-translate-x-full",
        )}>
        <div className="flex flex-col h-full">
          <div className="sidebar-header flex items-center gap-3 px-5 py-4 border-b border-border">
            <NavLink to="/" className="group flex items-center gap-2 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50">
              <span className="grid h-[36px] w-[36px] shrink-0 place-items-center rounded-[10px] bg-primary text-primary-foreground shadow-sm ring-1 ring-white/20 transition-colors group-hover:bg-primary/90">
                <Gauge className="h-[18px] w-[18px]" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block truncate font-display text-sm font-bold tracking-tight text-foreground">LLM Governance</span>
                <span className="block text-[9px] font-semibold tracking-[0.22em] uppercase text-muted-foreground">Operations Console</span>
              </span>
            </NavLink>
            {import.meta.env.VITE_DEMO_MODE === "true" && (
              <span className="mt-2 inline-flex items-center rounded-full border border-border px-2.5 py-0.5 text-[10px] font-medium text-foreground" title="Using local simulated data">
                Demo mode
              </span>
            )}
          </div>

          <div className="flex-1 overflow-y-auto px-3 py-3">
            {navGroups.map((group, groupIndex) => (
              <div key={group.label} className={groupIndex > 0 ? "mt-6" : undefined}>
                <p className="px-2 pb-1 text-[9px] font-semibold tracking-[0.22em] uppercase text-muted-foreground">{group.label}</p>
                <ul className="flex flex-col gap-0.5">
                  {group.items.map((tab) => (
                    <li key={tab.id}>
                      <NavLink
                        to={`/${tab.id}`}
                        onClick={() => setSidebarOpen(false)}
                        className={({ isActive: active }) => cn(
                          "flex items-center gap-3 w-full px-3 py-2 rounded-lg text-sm transition-colors",
                          active ? "bg-primary text-white font-medium shadow-sm" : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
                        )}
                      >
                        <tab.icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span className="truncate">{tab.label}</span>
                        <ChevronRight className="h-3 w-3 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity ml-auto" aria-hidden="true" />
                      </NavLink>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          {import.meta.env.VITE_AUTH_ENABLED !== "false" && (
            <div className="border-t border-border p-4">
              <div className="flex min-w-0 items-center gap-3">
                <span aria-hidden="true" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground text-xs font-medium ring-1 ring-border">
                  {initials}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-foreground" title={email || undefined}>
                    {email || "Signed in"}
                  </span>
                  <span className="block text-[11px] text-muted-foreground">Authenticated session</span>
                </span>
                <div className="flex items-center gap-1 ml-auto shrink-0">
                  <span className={cn("inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border", roleColor(audience))}>
                    {roleLabel}
                  </span>
                  <span className={cn("inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border", envColor(environment))}>
                    {environment.charAt(0).toUpperCase() + environment.slice(1)}
                  </span>
                </div>
              </div>
              <div className="mt-4 border-t border-border pt-3">
                <p className="text-[10px] font-semibold uppercase mb-2 text-muted-foreground">Workspace</p>
                <div className="flex items-center gap-2 w-full">
                  <span className="flex-1 truncate px-2 py-1.5 rounded-lg border border-border bg-card text-sm text-foreground">
                    {orgName}
                  </span>
                  <div className="h-5 w-5 shrink-0 rounded-full border border-border bg-card flex items-center justify-center text-muted-foreground">
                    <Users className="h-3 w-3" />
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={signOut}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-sm font-medium text-foreground shadow-sm transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                Sign out
              </button>
            </div>
          )}
        </div>
      </nav>

      <button
        type="button"
        aria-label="Close navigation"
        onClick={() => setSidebarOpen(false)}
        className={cn(
          "fixed inset-0 z-30 bg-black/40 backdrop-blur-sm transition-opacity duration-300 md:hidden",
          sidebarOpen ? "opacity-100" : "pointer-events-none opacity-0",
        )}
      />

      <main className="main-content flex h-screen min-w-0 flex-1 flex-col overflow-hidden">
        <header className="sticky top-0 z-20 flex shrink-0 items-center justify-between gap-4 border-b border-border bg-background/80 px-4 py-4 backdrop-blur-sm sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="p-2 rounded-lg text-muted-foreground hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:hidden"
              aria-label="Open navigation"
              aria-expanded={sidebarOpen}
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <div className="min-w-0">
              <h1 className="font-display text-sm font-bold tracking-tight text-foreground">Operations Console</h1>
              <p className="mt-1 hidden text-sm text-muted-foreground sm:block">Unified view of LLM services, subscriptions, and VM inventory.</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={toggleTheme}
              aria-pressed={isDark}
              aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
              className="p-2 rounded-lg text-muted-foreground hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {isDark ? <Sun className="h-4 w-4" aria-hidden="true" /> : <Moon className="h-4 w-4" aria-hidden="true" />}
            </button>
            <div className="hidden sm:flex items-center gap-2">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground text-xs font-semibold ring-1 ring-border">
                {initials}
              </span>
              <div className="min-w-0">
                <span className="block truncate text-sm font-medium text-foreground" title={email || undefined}>{email || "Signed in"}</span>
                <span className="block text-[10px] text-muted-foreground">{environment.charAt(0).toUpperCase() + environment.slice(1)} workspace</span>
              </div>
            </div>
            <button
              type="button"
              onClick={signOut}
              className="hidden sm:flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-border bg-card text-sm font-medium text-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </header>

        <div className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto bg-background p-4 sm:p-6">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
