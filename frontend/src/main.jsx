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

function App() {
  return (
    <TooltipProvider>
      <BrowserRouter>
        <Routes>
          {isPartnerSurface ? (
            <>
              <Route path="/" element={<Navigate to="/partner" replace />} />
              <Route path="/partner" element={<PartnerConsole />} />
              <Route path="*" element={<Navigate to="/partner" replace />} />
            </>
          ) : (
            <>
              <Route path="/" element={<LandingPage />} />
              {/* Partner console: deliberately outside DashboardLayout (separate shell/audience). */}
              <Route path="/partner" element={<PartnerConsole />} />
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
              </Route>
            </>
          )}
        </Routes>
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
const APIKeys = React.lazy(() => import("./pages/APIKeys").then(m => ({ default: m.APIKeys })));
const Reports = React.lazy(() => import("./pages/Reports").then(m => ({ default: m.Reports })));
const VMDashboard = React.lazy(() => import("./pages/VMDashboard").then(m => ({ default: m.VMDashboard })));
const Settings = React.lazy(() => import("./pages/Settings").then(m => ({ default: m.Settings })));
const FeaturePreview = React.lazy(() => import("./pages/FeaturePreview").then(m => ({ default: m.FeaturePreview })));

createRoot(document.getElementById("root")).render(
  <React.Suspense fallback={<div className="flex items-center justify-center h-screen">Loading...</div>}>
    <App />
  </React.Suspense>
);
