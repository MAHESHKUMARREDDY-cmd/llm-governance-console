import { NavLink, Outlet } from "react-router-dom";
import {
  BarChart3,
  ClipboardList,
  Cloud,
  Gauge,
  KeyRound,
  LayoutDashboard,
  LogOut,
  ScanLine,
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
      { id: "runtime-console", label: "Ultrasound Viewer", icon: ScanLine },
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
    <div className="relative min-h-screen bg-slate-100">
      <div className="app relative z-10 m-2 rounded-2xl border border-slate-200 bg-gradient-to-b from-slate-50 to-slate-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_1px_2px_rgba(15,23,42,0.06),0_24px_60px_-24px_rgba(15,23,42,0.35)] sm:m-4">
        <nav className="sidebar" aria-label="Primary">
          <div className="sidebar-header">
            <NavLink to="/" className="group flex items-center gap-3 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600/50">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sky-700 shadow-sm ring-1 ring-slate-200 transition-colors group-hover:bg-sky-800">
                <Gauge className="h-5 w-5 text-white" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-[15px] font-semibold tracking-tight text-slate-900">LLM Governance</span>
                <span className="block text-[10px] font-semibold tracking-[0.18em] text-slate-600 uppercase">Operations Console</span>
              </span>
            </NavLink>
            {import.meta.env.VITE_DEMO_MODE === "true" && (
              <span className="mt-3 inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-800" title="Using local simulated data">
                Demo mode
              </span>
            )}
          </div>

          <div className="flex-1 overflow-y-auto px-3 py-3">
            {navGroups.map((group, groupIndex) => (
              <div key={group.label} className={groupIndex > 0 ? "mt-5" : undefined}>
                <p className="px-3 pb-1.5 text-[10px] font-semibold tracking-[0.18em] text-slate-600 uppercase">{group.label}</p>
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
            <div className="border-t border-slate-200 p-4">
              <div className="flex min-w-0 items-center gap-3">
                <span aria-hidden="true" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-sky-700 text-xs font-semibold text-white ring-1 ring-slate-200">
                  {initials}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[13px] font-medium text-slate-900" title={email || undefined}>
                    {email || "Signed in"}
                  </span>
                  <span className="block text-[11px] text-slate-600">Authenticated session</span>
                </span>
              </div>
              <button
                type="button"
                onClick={signOut}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600/50"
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
