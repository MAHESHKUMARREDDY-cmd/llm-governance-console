export interface KPIBadge {
  color: string;
  text: string;
}

export interface KPI {
  id: string;
  label: string;
  value: string;
  sub: string;
  badge: KPIBadge;
}

export interface NavItem {
  id: string;
  label: string;
  section: string;
}

export interface Module {
  id: string;
  title: string;
  link?: string;
  linkLabel?: string;
  body?: string;
  badge?: KPIBadge;
  banner?: { text: string; color: string };
  icon?: string;
  subLabel?: string;
  subItems?: Array<{ title: string; value: string; badge?: KPIBadge }>;
}

export interface ServiceStatus {
  id: string;
  name: string;
  status: "ok" | "warn" | "down";
}

export const ELECTRIC_BLUE = "#0066ff";
const BG = "#f4f6f9";

export const dashboardData = {
  appName: "LLM Governance",
  appSubtitle: "OPERATIONS CONSOLE",
  bg: BG,
  user: {
    avatar: "M",
    email: "mchennamreddi@llm.local",
    status: "Authenticated session",
  },
  nav: [
    { id: "dashboard", label: "Dashboard", section: "OVERVIEW" },
    { id: "ollama", label: "Ollama Servers", section: "INFRASTRUCTURE" },
    { id: "platforms", label: "Platforms", section: "INFRASTRUCTURE" },
    { id: "vm", label: "VM Management", section: "INFRASTRUCTURE" },
    { id: "subscriptions", label: "Subscriptions", section: "GOVERNANCE" },
    { id: "users", label: "Users", section: "GOVERNANCE" },
    { id: "access-control", label: "Access & Roles", section: "GOVERNANCE" },
    { id: "api-keys", label: "API Keys", section: "GOVERNANCE" },
    { id: "reports", label: "Reports", section: "INSIGHTS" },
    { id: "feature-preview", label: "Feature Preview", section: "INSIGHTS" },
    { id: "settings", label: "Settings", section: "SYSTEM" },
  ] as NavItem[],
  kpis: [
    {
      id: "spend",
      label: "MONTHLY SPEND",
      value: "$0",
      sub: "0 subscriptions",
      badge: { color: "#10b981", text: "" },
    },
    {
      id: "seats",
      label: "SEAT UTILIZATION",
      value: "0.0%",
      sub: "Active seats /",
      badge: { color: "#3b82f6", text: "" },
    },
    {
      id: "vms",
      label: "VIRTUAL MACHINES",
      value: "0/0",
      sub: "0 registered h...",
      badge: { color: "#a855f7", text: "" },
    },
    {
      id: "alerts",
      label: "OPEN ALERTS",
      value: "0",
      sub: "Unacknowled...",
      badge: { color: "#f59e0b", text: "" },
    },
    {
      id: "ollama-servers",
      label: "OLLAMA SERVERS",
      value: "1",
      sub: "online",
      badge: { color: "#64748b", text: "" },
    },
    {
      id: "local-models",
      label: "LOCAL MODELS",
      value: "1",
      sub: "2 active users",
      badge: { color: "#64748b", text: "" },
    },
  ] as KPI[],
  modules: [
    {
      id: "subscription-utilization",
      title: "Subscription utilization",
      link: "Reports ->",
      linkLabel: "Reports",
      body: "No subscription records yet. Add a subscription to see seat utilization.",
    },
    {
      id: "recorded-usage",
      title: "Recorded usage (30 days)",
      link: "Usage report ->",
      linkLabel: "Usage report",
      body: "No usage records in this period. Usage is not estimated from sample data.",
    },
    {
      id: "vm-inventory",
      title: "Virtual machine inventory",
      link: "Open VM management",
      banner: {
        text: "No VM hosts are configured. This app currently stores VM inventory; real provisioning needs an enabled hypervisor integration.",
        color: "#fef6e7",
      },
    },
    {
      id: "vm-state",
      title: "VM state",
      icon: "Server",
      body: "No VM status data yet.",
      subLabel: "Donut gauge ready for live data (toggle hidden)",
    },
    {
      id: "ollama-inventory",
      title: "Ollama model inventory",
      link: "Manage servers ->",
      linkLabel: "Manage servers",
      subItems: [
        {
          title: "Local Ollama",
          value: "http://docker.internal",
          badge: { color: "#10b981", text: "Enabled" },
        },
        {
          title: "nomic-embed-text:latest",
          value: "Local Ollama · 6.27 GB",
          badge: { color: "#10b981", text: "available" },
        },
      ],
    },
    {
      id: "upcoming-renewals",
      title: "Upcoming renewals",
      link: "Subscriptions ->",
      linkLabel: "Subscriptions",
      body: "No renewals due in the next 90 days.",
    },
    {
      id: "active-alerts",
      title: "Active alerts",
      badge: { color: "#10b981", text: "0 open" },
      link: "Reports",
      linkLabel: "Reports",
    },
    {
      id: "service-status",
      title: "Service status",
      services: [
        { id: "api-service", name: "API service", status: "ok" },
      ] as ServiceStatus[],
    },
  ] as Module[],
};
