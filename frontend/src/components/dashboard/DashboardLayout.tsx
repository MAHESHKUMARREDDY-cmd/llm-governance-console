import { NavLink, Outlet } from "react-router-dom";
import {
  BarChart3,
  ClipboardList,
  Cloud,
  Gauge,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Orbit,
  Server,
  ServerCog,
  Settings,
  ShieldCheck,
  Sparkles,
  Users,
  type LucideIcon,
} from "lucide-react";
import { signOut } from "@/lib/demoApi";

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
      { id: "platforms", label: "Platforms", icon: Cloud },
      { id: "vm", label: "VM Management", icon: ServerCog },
    ],
  },
  {
    label: "Governance",
    items: [
      { id: "subscriptions", label: "Subscriptions", icon: ClipboardList },
      { id: "users", label: "Users", icon: Users },
      { id: "access-control", label: "Access & Roles", icon: ShieldCheck },
      { id: "api-keys", label: "API Keys", icon: KeyRound },
    ],
  },
  {
    label: "Insights",
    items: [
      { id: "reports", label: "Reports", icon: BarChart3 },
      { id: "feature-preview", label: "Feature Preview", icon: Sparkles },
      { id: "runtime-console", label: "Runtime Console", icon: Orbit },
    ],
  },
  {
    label: "System",
    items: [{ id: "settings", label: "Settings", icon: Settings }],
  },
];

export function DashboardLayout() {
  const email = window.localStorage.getItem("auth_email") || "";
  const initials = email ? email.charAt(0).toUpperCase() : "L";

  return (
    <div className="relative min-h-screen bg-[#0D0F18]">
      <div aria-hidden="true" className="pointer-events-none fixed -top-32 -left-32 z-0 h-96 w-96 rounded-full bg-[#EC4899] opacity-20 blur-[120px]" />
      <div aria-hidden="true" className="pointer-events-none fixed -right-32 -bottom-32 z-0 h-96 w-96 rounded-full bg-[#7C3AED] opacity-20 blur-[120px]" />
      <div className="app dark relative z-10 m-2 rounded-3xl border border-white/[0.08] bg-white/[0.03] shadow-2xl backdrop-blur-2xl sm:m-4">
        <nav className="sidebar" aria-label="Primary">
          <div className="sidebar-header">
            <NavLink to="/" className="group flex items-center gap-3 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-500/60">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-pink-500 to-violet-600 shadow-lg shadow-pink-500/25 ring-1 ring-white/20 transition-transform group-hover:scale-[1.03]">
                <Gauge className="h-5 w-5 text-white" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-[15px] font-semibold tracking-tight text-white">LLM Governance</span>
                <span className="block text-[10px] font-semibold tracking-[0.18em] text-slate-500 uppercase">Operations Console</span>
              </span>
            </NavLink>
            {import.meta.env.VITE_DEMO_MODE === "true" && (
              <span className="mt-3 inline-flex items-center rounded-full border border-pink-500/25 bg-pink-500/10 px-2.5 py-1 text-[11px] font-medium text-pink-200" title="Using local simulated data">
                Demo mode
              </span>
            )}
          </div>

          <div className="flex-1 overflow-y-auto px-3 py-3">
            {navGroups.map((group, groupIndex) => (
              <div key={group.label} className={groupIndex > 0 ? "mt-5" : undefined}>
                <p className="px-3 pb-1.5 text-[10px] font-semibold tracking-[0.18em] text-slate-500 uppercase">{group.label}</p>
                <ul className="flex flex-col gap-0.5">
                  {group.items.map((tab) => (
                    <li key={tab.id}>
                      <NavLink
                        to={`/${tab.id}`}
                        className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`}
                      >
                        <tab.icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                        <span className="truncate">{tab.label}</span>
                      </NavLink>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          {import.meta.env.VITE_AUTH_ENABLED !== "false" && (
            <div className="border-t border-white/[0.08] p-4">
              <div className="flex min-w-0 items-center gap-3">
                <span aria-hidden="true" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-pink-500 to-violet-600 text-xs font-semibold text-white ring-1 ring-white/20">
                  {initials}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[13px] font-medium text-slate-200" title={email || undefined}>
                    {email || "Signed in"}
                  </span>
                  <span className="block text-[11px] text-slate-500">Authenticated session</span>
                </span>
              </div>
              <button
                type="button"
                onClick={signOut}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-sm font-medium text-slate-300 transition-colors hover:bg-white/[0.08] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-500/60"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                Sign out
              </button>
            </div>
          )}
        </nav>

        <main className="main-content">
          <div className="container-main">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
