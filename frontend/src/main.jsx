import React from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Routes, Route, Navigate, Outlet } from "react-router-dom";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { Toaster } from "@/components/ui/toast";
import { TooltipProvider } from "@/components/ui/tooltip";
import "./styles.css";
import { LandingPage } from "@/components/landing/LandingPage";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { installApiInterceptor } from "@/lib/demoApi";

try {
  installApiInterceptor();
} catch (err) {
  console.error("[installApiInterceptor failed]", err);
}

window.addEventListener("error", (event) => {
  console.error("[Global error]", event.message, event.filename, event.lineno);
});
window.addEventListener("unhandledrejection", (event) => {
  console.error("[Global unhandled rejection]", event.reason);
});

const isPartnerSurface = import.meta.env.VITE_SURFACE === "partner";
const authGateEnabled = import.meta.env.VITE_AUTH_ENABLED !== "false";

function hasValidToken() {
  try {
    const token = window.localStorage.getItem("auth_token");
    if (!token) return false;
    const payload = JSON.parse(
      atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")),
    );
    return typeof payload.exp === "number" && payload.exp * 1000 > Date.now();
  } catch {
    return false;
  }
}

function AuthGate({ children, surface }) {
  const [authed, setAuthed] = React.useState(
    () => !authGateEnabled || hasValidToken(),
  );

  React.useEffect(() => {
    const onExpired = () => setAuthed(false);
    window.addEventListener("auth-expired", onExpired);
    return () => window.removeEventListener("auth-expired", onExpired);
  }, []);

  if (!authed) {
    const LoginPage = React.lazy(() =>
      import("./pages/Login").then((m) => ({ default: m.LoginPage })),
    );
    return (
      <React.Suspense fallback={<div className="flex items-center justify-center h-screen">Loading login…</div>}>
        <LoginPage defaultWorkspace={surface} partnerOnly={surface === "partner"} />
      </React.Suspense>
    );
  }
  return (
    <ErrorBoundary fallback={<div className="flex items-center justify-center h-screen text-red-600">Authenticated page failed to load.</div>}>
      <Outlet />
    </ErrorBoundary>
  );
}

const Onboarding = React.lazy(() =>
  import("./pages/Onboarding").then((m) => ({ default: m.Onboarding })),
);
const ProductOverview = React.lazy(() =>
  import("./pages/marketing/ProductOverview").then((m) => ({ default: m.ProductOverview })),
);
const PlatformCapabilities = React.lazy(() =>
  import("./pages/marketing/PlatformCapabilities").then((m) => ({ default: m.PlatformCapabilities })),
);
const AIGovernance = React.lazy(() =>
  import("./pages/marketing/AIGovernance").then((m) => ({ default: m.AIGovernance })),
);
const AIObservability = React.lazy(() =>
  import("./pages/marketing/AIObservability").then((m) => ({ default: m.AIObservability })),
);
const Security = React.lazy(() =>
  import("./pages/marketing/Security").then((m) => ({ default: m.Security })),
);
const AIFinOps = React.lazy(() =>
  import("./pages/marketing/AIFinOps").then((m) => ({ default: m.AIFinOps })),
);
const Integrations = React.lazy(() =>
  import("./pages/marketing/Integrations").then((m) => ({ default: m.Integrations })),
);
const EnterpriseDeployment = React.lazy(() =>
  import("./pages/marketing/EnterpriseDeployment").then((m) => ({ default: m.EnterpriseDeployment })),
);
const Resources = React.lazy(() =>
  import("./pages/marketing/Resources").then((m) => ({ default: m.Resources })),
);
const Pricing = React.lazy(() =>
  import("./pages/marketing/Pricing").then((m) => ({ default: m.Pricing })),
);
const RequestDemo = React.lazy(() =>
  import("./pages/marketing/RequestDemo").then((m) => ({ default: m.RequestDemo })),
);

const Dashboard = React.lazy(() =>
  import("./pages/OperationsDashboard").then((m) => ({ default: m.OperationsDashboard })),
);
const ModelsAndAgents = React.lazy(() =>
  import("./pages/ModelsAndAgents").then((m) => ({ default: m.ModelsAndAgents })),
);
const ModelDetail = React.lazy(() =>
  import("./pages/ModelDetail").then((m) => ({ default: m.ModelDetail })),
);
const Deployments = React.lazy(() =>
  import("./pages/Deployments").then((m) => ({ default: m.Deployments })),
);
const Evaluations = React.lazy(() =>
  import("./pages/Evaluations").then((m) => ({ default: m.Evaluations })),
);
const SecurityCenter = React.lazy(() =>
  import("./pages/SecurityCenter").then((m) => ({ default: m.SecurityCenter })),
);
const AICostManagement = React.lazy(() =>
  import("./pages/AICostManagement").then((m) => ({ default: m.AICostManagement })),
);
const AuditLogs = React.lazy(() =>
  import("./pages/AuditLogs").then((m) => ({ default: m.AuditLogs })),
);
const Incidents = React.lazy(() =>
  import("./pages/Incidents").then((m) => ({ default: m.Incidents })),
);
const Policies = React.lazy(() =>
  import("./pages/Policies").then((m) => ({ default: m.Policies })),
);
const AppIntegrations = React.lazy(() =>
  import("./pages/AppIntegrations").then((m) => ({ default: m.AppIntegrations })),
);
const OllamaServers = React.lazy(() =>
  import("./pages/OllamaServers").then((m) => ({ default: m.OllamaServers })),
);
const Platforms = React.lazy(() =>
  import("./pages/Platforms").then((m) => ({ default: m.Platforms })),
);
const Subscriptions = React.lazy(() =>
  import("./pages/Subscriptions").then((m) => ({ default: m.Subscriptions })),
);
const Users = React.lazy(() =>
  import("./pages/Users").then((m) => ({ default: m.Users })),
);
const AccessControl = React.lazy(() =>
  import("./pages/AccessControl").then((m) => ({ default: m.AccessControl })),
);
const PartnerConsole = React.lazy(() =>
  import("./pages/PartnerConsole").then((m) => ({ default: m.PartnerConsole })),
);
const LoginPage = React.lazy(() =>
  import("./pages/Login").then((m) => ({ default: m.LoginPage })),
);
const APIKeys = React.lazy(() =>
  import("./pages/APIKeys").then((m) => ({ default: m.APIKeys })),
);
const Reports = React.lazy(() =>
  import("./pages/Reports").then((m) => ({ default: m.Reports })),
);
const VMDashboard = React.lazy(() =>
  import("./pages/VMDashboard").then((m) => ({ default: m.VMDashboard })),
);
const Settings = React.lazy(() =>
  import("./pages/Settings").then((m) => ({ default: m.Settings })),
);
const FeaturePreview = React.lazy(() =>
  import("./pages/FeaturePreview").then((m) => ({ default: m.FeaturePreview })),
);
const ResetPassword = React.lazy(() =>
  import("./pages/ResetPassword").then((m) => ({ default: m.ResetPassword })),
);
const AnalyticsDashboard = React.lazy(() =>
  import("./pages/AnalyticsDashboard").then((m) => ({ default: m.AnalyticsDashboard })),
);
const InfraOpsDashboard = React.lazy(() =>
  import("./pages/InfraOpsDashboard").then((m) => ({ default: m.InfraOpsDashboard })),
);
const CrudSmokeCheck = React.lazy(() =>
  import("./pages/CrudSmokeCheck").then((m) => ({ default: m.CrudSmokeCheck })),
);

function App() {
  return (
    <ErrorBoundary fallback={<div style={{ padding: "2rem", fontFamily: "sans-serif", color: "#b91c1c", background: "#fef2f2", border: "1px solid #fecaca" }}><h2>App failed to render</h2><pre>Something went wrong during rendering.</pre></div>}>
      <TooltipProvider>
        <BrowserRouter>
          {isPartnerSurface ? (
            <Routes>
              <Route path="/" element={<Navigate to="/partner" replace />} />
              <Route path="/login" element={<LoginPage partnerOnly />} />
              <Route path="/partner" element={<PartnerConsole />} />
              <Route path="*" element={<Navigate to="/partner" replace />} />
            </Routes>
          ) : (
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/product" element={<ProductOverview />} />
              <Route path="/capabilities" element={<PlatformCapabilities />} />
              <Route path="/ai-governance" element={<AIGovernance />} />
              <Route path="/ai-observability" element={<AIObservability />} />
              <Route path="/security" element={<Security />} />
              <Route path="/ai-finops" element={<AIFinOps />} />
              <Route path="/integrations" element={<Integrations />} />
              <Route path="/enterprise-deployment" element={<EnterpriseDeployment />} />
              <Route path="/resources" element={<Resources />} />
              <Route path="/pricing" element={<Pricing />} />
              <Route path="/request-demo" element={<RequestDemo />} />
              <Route path="/sign-in" element={<LoginPage />} />
              <Route path="/start-free" element={<LoginPage />} />
              <Route path="/create-organization" element={<LoginPage />} />
              <Route path="/onboarding" element={<Onboarding />} />

              <Route element={<AuthGate surface="internal" />}>
                <Route element={<DashboardLayout />}>
                  <Route path="/dashboard" element={<Dashboard />} />
                  <Route path="/ollama" element={<OllamaServers />} />
                  <Route path="/platforms" element={<Platforms />} />
                  <Route path="/subscriptions" element={<Subscriptions />} />
                  <Route path="/users" element={<Users />} />
                  <Route path="/crud-smoke-check" element={<CrudSmokeCheck />} />
                  <Route path="/access-control" element={<AccessControl />} />
                  <Route path="/api-keys" element={<APIKeys />} />
                  <Route path="/reports" element={<Reports />} />
                  <Route path="/vm" element={<VMDashboard />} />
                  <Route path="/settings" element={<Settings />} />
                  <Route path="/feature-preview" element={<FeaturePreview />} />
                  <Route path="/reset-password" element={<ResetPassword />} />
                  <Route path="/analytics" element={<AnalyticsDashboard />} />
                  <Route path="/infra-ops" element={<InfraOpsDashboard />} />
                  <Route path="/models-agents" element={<ModelsAndAgents />} />
                  <Route path="/models-agents/:id" element={<ModelDetail />} />
                  <Route path="/deployments" element={<Deployments />} />
                  <Route path="/evaluations" element={<Evaluations />} />
                  <Route path="/security-center" element={<SecurityCenter />} />
                  <Route path="/ai-cost-management" element={<AICostManagement />} />
                  <Route path="/audit-logs" element={<AuditLogs />} />
                  <Route path="/incidents" element={<Incidents />} />
                  <Route path="/policies" element={<Policies />} />
                  <Route path="/integrations" element={<AppIntegrations />} />
                  <Route path="/partner" element={<PartnerConsole />} />
                  <Route path="*" element={<Navigate to="/dashboard" replace />} />
                </Route>
              </Route>
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          )}
          <Toaster />
        </BrowserRouter>
      </TooltipProvider>
    </ErrorBoundary>
  );
}

const rootEl = document.getElementById("root");
if (!rootEl) {
  const newEl = document.createElement("div");
  newEl.id = "root";
  document.body.insertAdjacentElement("afterbegin", newEl);
}

try {
  const el = document.getElementById("root");
  if (!el) throw new Error("root element not found");
  createRoot(el).render(
    <React.Suspense fallback={<div className="flex items-center justify-center h-screen">Loading app…</div>}>
      <App />
    </React.Suspense>,
  );
} catch (err) {
  console.error("[createRoot failed]", err);
  const el = document.getElementById("root");
  if (el) {
    el.innerHTML = `
      <div style="padding:2rem;font-family:sans-serif;color:#b91c1c;background:#fef2f2;border:1px solid #fecaca;">
        <h2>React failed to mount</h2>
        <pre>${String(err?.message ?? err)}</pre>
      </div>
    `;
  }
}
