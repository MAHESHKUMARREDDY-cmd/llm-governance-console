import { NavLink, Outlet } from "react-router-dom";
import { cn } from "@/lib/utils";
import { signOut } from "@/lib/demoApi";

const tabs = [
  { id: "dashboard", label: "Dashboard", icon: "📊" },
  { id: "ollama", label: "Ollama Servers", icon: "🖥️" },
  { id: "platforms", label: "Platforms", icon: "☁️" },
  { id: "subscriptions", label: "Subscriptions", icon: "📋" },
  { id: "users", label: "Users", icon: "👥" },
  { id: "access-control", label: "Access & Roles", icon: "🛡️" },
  { id: "api-keys", label: "API Keys", icon: "🔑" },
  { id: "reports", label: "Reports", icon: "📈" },
  { id: "vm", label: "VM Management", icon: "🖥️" },
  { id: "settings", label: "Settings", icon: "⚙️" },
  { id: "feature-preview", label: "Feature Preview", icon: "📝" },
  { id: "runtime-console", label: "Runtime Console", icon: "🪐" },
];

export function DashboardLayout() {
  return (
    <div className="relative min-h-screen bg-[#0D0F18]">
      <div aria-hidden="true" className="pointer-events-none fixed -top-32 -left-32 z-0 h-96 w-96 rounded-full bg-[#EC4899] opacity-30 blur-[120px]" />
      <div aria-hidden="true" className="pointer-events-none fixed -right-32 -bottom-32 z-0 h-96 w-96 rounded-full bg-[#7C3AED] opacity-30 blur-[120px]" />
    <div className="app dark relative z-10 m-2 sm:m-4 rounded-3xl border border-white/10 bg-white/[0.04] shadow-2xl backdrop-blur-2xl">
      <nav className="sidebar">
        <div className="sidebar-header">
          <NavLink to="/" className="flex items-center gap-2 text-lg font-semibold text-white hover:opacity-80 transition-opacity">
            <span className="text-2xl">🦙</span>
            <span>LLM Governance</span>
          </NavLink>
          {import.meta.env.VITE_DEMO_MODE === "true" && (
            <span className="text-xs text-pink-300" title="Using local simulated data">Demo Mode</span>
          )}
        </div>
        <ul className="nav-list">
          {tabs.map((tab) => (
            <li key={tab.id}>
              <NavLink
                to={`/${tab.id === "dashboard" ? "dashboard" : tab.id}`}
                className={({ isActive }) =>
                  `nav-item ${isActive ? "active" : ""}`
                }
              >
                <span>{tab.icon}</span>
                <span>{tab.label}</span>
              </NavLink>
            </li>
          ))}
        </ul>
        {import.meta.env.VITE_AUTH_ENABLED !== "false" && (
          <div className="border-t border-white/10 p-4">
            <p className="truncate text-xs text-slate-400" title={window.localStorage.getItem("auth_email") || undefined}>
              {window.localStorage.getItem("auth_email") || "Signed in"}
            </p>
            <button
              type="button"
              onClick={signOut}
              className="mt-2 w-full rounded-full border border-white/10 bg-white/5 px-3 py-2 text-sm font-medium text-slate-200 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-500/60"
            >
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
