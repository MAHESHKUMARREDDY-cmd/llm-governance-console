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
    <div className="app">
      <nav className="sidebar">
        <div className="sidebar-header">
          <NavLink to="/" className="flex items-center gap-2 text-lg font-semibold hover:opacity-80 transition-opacity">
            <span className="text-2xl">🦙</span>
            <span>LLM Governance</span>
          </NavLink>
          {import.meta.env.VITE_DEMO_MODE === "true" && (
            <span className="text-xs text-amber-600" title="Using local simulated data">Demo Mode</span>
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
          <div className="border-t p-4">
            <p className="truncate text-xs text-muted-foreground" title={window.localStorage.getItem("auth_email") || undefined}>
              {window.localStorage.getItem("auth_email") || "Signed in"}
            </p>
            <button
              type="button"
              onClick={signOut}
              className="mt-2 w-full rounded-md border px-3 py-2 text-sm font-medium hover:bg-accent"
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
  );
}
