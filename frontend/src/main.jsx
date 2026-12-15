import React from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Routes, Route, NavLink, Navigate, Outlet } from "react-router-dom";
import { Toaster } from "@/components/ui/toast";
import { TooltipProvider } from "@/components/ui/tooltip";
import "./styles.css";
import { LandingPage } from "@/components/landing/LandingPage";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { installApiInterceptor } from "@/lib/demoApi";

installApiInterceptor();

// Partner deployment builds set VITE_SURFACE=partner (see Dockerfile.partner):
// the bundle mounts only the standalone partner console and redirects every
// other path to it. Internal pages are lazy-loaded and never routed here.
const isPartnerSurface = import.meta.env.VITE_SURFACE === "partner";

// Sign-in is required unless explicitly opted out with
// VITE_AUTH_ENABLED=false. This includes the public demo build
// (VITE_DEMO_MODE=true, e.g. Netlify): the demo API already answers
// POST /api/auth/login with a far-future demo token, so the gate shows the
// realistic login page there too while all data stays demo-served. The real
// API remains the authority in non-demo deployments either way.
const authGateEnabled = import.meta.env.VITE_AUTH_ENABLED !== "false";

function hasValidToken() {
  const token = window.localStorage.getItem("auth_token");
  if (!token) return false;
  try {
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return typeof payload.exp === "number" && payload.exp * 1000 > Date.now();
  } catch {
    return false;
  }
}

function AuthGate({ children, surface }) {
  const [authed, setAuthed] = React.useState(() => !authGateEnabled || hasValidToken());
  React.useEffect(() => {
    const onExpired = () => setAuthed(false);
    window.addEventListener("auth-expired", onExpired);
    return () => window.removeEventListener("auth-expired", onExpired);
  }, []);
  if (!authed) {
    return <LoginPage defaultWorkspace={surface} partnerOnly={surface === "partner"} />;
  }
  return children;
}

function App() {
  return (
    <TooltipProvider>
      <BrowserRouter>
        <AuthGate surface={isPartnerSurface ? "partner" : "internal"}>
          <Routes>
            {isPartnerSurface ? (
              <>
                <Route path="/" element={<Navigate to="/partner" replace />} />
                <Route path="/login" element={<LoginPage partnerOnly />} />
                <Route path="/partner" element={<PartnerConsole />} />
                <Route path="*" element={<Navigate to="/partner" replace />} />
              </>
            ) : (
              <>
                <Route path="/" element={<LandingPage />} />
                <Route path="/login" element={<LoginPage />} />
                {/* Partner console: deliberately outside DashboardLayout (separate shell/audience). */}
                <Route path="/partner" element={<PartnerConsole />} />
                {/* VELVET runtime console: deliberately outside DashboardLayout (full-bleed dark shell). */}
                <Route path="/runtime-console" element={<RuntimeConsole />} />
                <Route element={<DashboardLayout />}>
                  <Route path="/dashboard" element={<Dashboard />} />
                  <Route path="/ollama" element={<OllamaServers />} />
                  <Route path="/platforms" element={<Platforms />} />
                  <Route path="/subscriptions" element={<Subscriptions />} />
                  <Route path="/users" element={<Users />} />
                  <Route path="/access-control" element={<AccessControl />} />
                  <Route path="/api-keys" element={<APIKeys />} />
                  <Route path="/reports" element={<Reports />} />
                  <Route path="/vm" element={<VMDashboard />} />
                  <Route path="/settings" element={<Settings />} />
                  <Route path="/feature-preview" element={<FeaturePreview />} />
                  <Route path="/reset-password" element={<ResetPassword />} />
                </Route>
              </>
            )}
          </Routes>
        </AuthGate>
        <Toaster />
      </BrowserRouter>
    </TooltipProvider>
  );
}

// Import dashboard components (will be created next)
// Page modules use named exports. Adapt them to React.lazy's default-export contract.
const Dashboard = React.lazy(() => import("./pages/OperationsDashboard").then(m => ({ default: m.OperationsDashboard })));
const OllamaServers = React.lazy(() => import("./pages/OllamaServers").then(m => ({ default: m.OllamaServers })));
const Platforms = React.lazy(() => import("./pages/Platforms").then(m => ({ default: m.Platforms })));
const Subscriptions = React.lazy(() => import("./pages/Subscriptions").then(m => ({ default: m.Subscriptions })));
const Users = React.lazy(() => import("./pages/Users").then(m => ({ default: m.Users })));
const AccessControl = React.lazy(() => import("./pages/AccessControl").then(m => ({ default: m.AccessControl })));
const PartnerConsole = React.lazy(() => import("./pages/PartnerConsole").then(m => ({ default: m.PartnerConsole })));
const LoginPage = React.lazy(() => import("./pages/Login").then(m => ({ default: m.LoginPage })));
const APIKeys = React.lazy(() => import("./pages/APIKeys").then(m => ({ default: m.APIKeys })));
const Reports = React.lazy(() => import("./pages/Reports").then(m => ({ default: m.Reports })));
const VMDashboard = React.lazy(() => import("./pages/VMDashboard").then(m => ({ default: m.VMDashboard })));
const Settings = React.lazy(() => import("./pages/Settings").then(m => ({ default: m.Settings })));
const FeaturePreview = React.lazy(() => import("./pages/FeaturePreview").then(m => ({ default: m.FeaturePreview })));
const ResetPassword = React.lazy(() => import("./pages/ResetPassword").then(m => ({ default: m.ResetPassword })));
const RuntimeConsole = React.lazy(() => import("./pages/RuntimeConsole").then(m => ({ default: m.RuntimeConsole })));

createRoot(document.getElementById("root")).render(
  <React.Suspense fallback={<div className="flex items-center justify-center h-screen">Loading...</div>}>
    <App />
  </React.Suspense>
);
