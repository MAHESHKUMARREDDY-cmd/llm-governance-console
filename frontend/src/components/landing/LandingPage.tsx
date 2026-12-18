import React, { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  ArrowRight,
  CheckCircle,
  Shield,
  Cloud,
  Globe,
  Database,
  Server,
  Cpu,
  BarChart3,
  CreditCard,
  Users,
  Lock,
  Zap,
  AlertTriangle,
  TrendingUp,
  Activity,
  Eye,
  FileText,
  RefreshCw,
  LayoutDashboard,
  Terminal,
  Brain,
  Settings,
  Mail,
  Tag,
  ShieldAlert,
  Clock,
  Wand2,
  Bot,
  Hash,
  Building2,
  Monitor,
  DollarSign,
  RouterIcon,
  HardDrive,
} from "lucide-react";
import {
  Nav,
  Footer,
  Section,
  Container,
  SectionHeader,
} from "@/components/marketing/layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";

const ICONS: Record<string, React.ElementType> = {
  ArrowRight,
  CheckCircle,
  Shield,
  Cloud,
  Globe,
  Database,
  Server,
  Cpu,
  BarChart3,
  CreditCard,
  Users,
  Lock,
  Zap,
  AlertTriangle,
  TrendingUp,
  Activity,
  Eye,
  FileText,
  RefreshCw,
  LayoutDashboard,
  Terminal,
  Brain,
  Settings,
  Mail,
  Tag,
  ShieldAlert,
  Clock,
  Wand2,
  Bot,
  Hash,
  Building2,
  Monitor,
  DollarSign,
  RouterIcon,
  HardDrive,
};

const KPI_CARDS = [
  { label: "Models monitored", value: "42", tone: "text-sky-600", icon: Cpu },
  { label: "Production deployments", value: "12", tone: "text-emerald-600", icon: Server },
  { label: "Policy compliance", value: "96%", tone: "text-emerald-600", icon: Shield },
  { label: "Monthly AI spend", value: "$12,480", tone: "text-amber-600", icon: CreditCard },
  { label: "Evaluation pass rate", value: "91%", tone: "text-blue-600", icon: BarChart3 },
  { label: "Open incidents", value: "2", tone: "text-rose-600", icon: AlertTriangle },
];

const TRUST_ITEMS = [
  { label: "Private &amp; hybrid deployment", icon: Cloud },
  { label: "SSO and role-based access", icon: Lock },
  { label: "Audit-ready activity history", icon: FileText },
  { label: "Model &amp; agent observability", icon: Activity },
  { label: "Policy enforcement", icon: Shield },
  { label: "Cost visibility", icon: CreditCard },
];

const INVENTORY_FILTERS = [
  "Production",
  "Staging",
  "Development",
  "Approved",
  "Pending review",
  "Restricted",
  "Failed evaluation",
  "No owner assigned",
];

const INVENTORY_ROWS = [
  {
    model: "nomic-embed-text",
    provider: "Nomic AI",
    version: "v1.5",
    environment: "Production",
    owner: "Platform Team",
    risk: "Low",
    approval: "Approved",
    cost: "$2,140",
    eval: "Pass · 2d ago",
    health: "Healthy",
  },
  {
    model: "llama-3.1-8b",
    provider: "Meta",
    version: "instruct",
    environment: "Production",
    owner: "ML Engineering",
    risk: "Medium",
    approval: "Approved",
    cost: "$4,320",
    eval: "Pass · 5d ago",
    health: "Healthy",
  },
  {
    model: "claude-3-haiku",
    provider: "Anthropic",
    version: "20240307",
    environment: "Staging",
    owner: "Security Team",
    risk: "Medium",
    approval: "Pending review",
    cost: "$1,890",
    eval: "In progress",
    health: "Degraded",
  },
  {
    model: "gpt-4-turbo",
    provider: "OpenAI",
    version: "preview",
    environment: "Development",
    owner: "Data Science",
    risk: "High",
    approval: "Restricted",
    cost: "$3,110",
    eval: "Failed · 1d ago",
    health: "At risk",
  },
  {
    model: "mistral-7b",
    provider: "Mistral AI",
    version: "v0.3",
    environment: "Production",
    owner: "No owner assigned",
    risk: "Low",
    approval: "Approved",
    cost: "$1,020",
    eval: "Pass · 10d ago",
    health: "Healthy",
  },
];

const GOVERNANCE_STATS = [
  { label: "Model inventory completeness", value: "94%", tone: "text-emerald-600" },
  { label: "Assigned owners", value: "91%", tone: "text-emerald-600" },
  { label: "Required evaluations completed", value: "88%", tone: "text-blue-600" },
  { label: "Policy violations", value: "3", tone: "text-rose-600" },
  { label: "Open risk exceptions", value: "2", tone: "text-amber-600" },
];

const EVAL_COLUMNS = [
  "Model version",
  "Quality score",
  "Latency",
  "Cost per request",
  "Safety score",
  "Evaluation status",
];

const EVAL_ROWS = [
  ["nomic-embed-text v1.5", "0.94", "82 ms", "$0.0002", "98", "Passed"],
  ["llama-3.1-8b instruct", "0.89", "410 ms", "$0.0018", "94", "Passed"],
  ["claude-3-haiku", "0.91", "320 ms", "$0.0025", "96", "In review"],
  ["gpt-4-turbo preview", "0.87", "1.2 s", "$0.0300", "82", "Failed"],
];

const SECURITY_FEATURES = [
  "Single sign-on (SSO)",
  "Multi-factor authentication (MFA)",
  "SAML 2.0",
  "SCIM provisioning",
  "Role-based access (RBAC)",
  "Attribute-based access (ABAC)",
  "Private networking",
  "Encryption at rest &amp; in transit",
  "Secrets management",
  "API key rotation",
  "Tenant isolation",
  "Environment separation",
  "Immutable audit logs",
  "IP allowlists",
  "Data residency controls",
];

const FINOPS_STATS = [
  { label: "Monthly AI spend", value: "$12,480", delta: "+4.2%", tone: "text-amber-600" },
  { label: "Budget variance", value: "+$840", delta: "7.2% over", tone: "text-rose-600" },
  { label: "Token usage (30d)", value: "18.4M", delta: "+12%", tone: "text-blue-600" },
  { label: "GPU utilization", value: "64%", delta: "-8pts", tone: "text-sky-600" },
];

const MODULES = [
  {
    id: "deployment-control",
    title: "Deployment Control",
    tagline: "Manage cloud, private, hybrid, and offline model deployments from one place.",
    description:
      "Unified control over model rollouts across Kubernetes, cloud VMs, private clusters, and air-gapped environments. Canary deployments, rollback, and capacity guards built in.",
    icon: RouterIcon,
    features: ["Multi-environment rollouts", "Canary &amp; blue-green deploys", "Automated rollback", "Capacity guardrails"],
  },
  {
    id: "infrastructure-health",
    title: "Infrastructure Health",
    tagline: "Monitor GPU, CPU, memory, capacity, latency, availability, and service reliability.",
    description:
      "Real-time telemetry for every node serving inference. Track GPU/VRAM saturation, memory pressure, request latency, error rates, and uptime across your fleet.",
    icon: Monitor,
    features: ["GPU / VRAM telemetry", "Latency &amp; error budgets", "Uptime SLA tracking", "Capacity forecasting"],
  },
  {
    id: "ai-finops",
    title: "AI FinOps",
    tagline: "Track spending, budgets, subscriptions, usage, and cost anomalies.",
    description:
      "Attribute AI spend by model, team, application, and environment. Set budgets, forecast monthly cost, detect anomalies, and enable chargeback/showback.",
    icon: DollarSign,
    features: ["Cost by model &amp; team", "Budget alerts &amp; forecasting", "Token usage tracking", "Chargeback / showback"],
  },
  {
    id: "governance-compliance",
    title: "AI Governance",
    tagline: "Register models, classify risk, apply policies, and collect audit evidence.",
    description:
      "A single system of record for every model and agent. Assign owners, classify risk, enforce policies, manage approval workflows, and retire outdated models.",
    icon: Shield,
    features: ["Model &amp; agent registry", "Risk classification", "Policy enforcement", "Audit evidence"],
  },
];

export function Hero() {
  return (
    <section className="relative pt-20 lg:pt-32 pb-24 lg:pb-32 overflow-hidden">
      <div className="container-main relative z-10">
        <div className="max-w-2xl mx-auto text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-sky-50 px-3 py-1 text-[11px] font-semibold text-sky-700 uppercase tracking-wider mb-6">
            Private-first AI control plane
          </div>
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-slate-900 mb-6">
            Control your entire{" "}
            <span className="text-sky-700">AI estate</span> from one trusted console.
          </h1>
          <p className="text-lg sm:text-xl text-slate-600 leading-relaxed mb-10 max-w-2xl mx-auto">
            Govern models, agents, deployments, cost, security, evaluations, and
            compliance across cloud, hybrid, and private environments — from a
            single unified control plane.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <Button size="lg" className="px-8 py-3 text-base font-semibold shadow-sm hover:shadow-md transition-all" asChild>
              <Link to="/start-free">Start free</Link>
            </Button>
            <Button
              size="lg"
              variant="outline"
              className="px-8 py-3 text-base font-semibold"
              asChild
            >
              <Link to="/request-demo">Explore the live demo</Link>
            </Button>
            <Button
              size="lg"
              variant="ghost"
              className="px-8 py-3 text-base font-semibold text-slate-600 hover:text-slate-900"
              asChild
            >
              <Link to="/contact-sales">Talk to an AI infrastructure expert</Link>
            </Button>
          </div>

          {/* Dashboard preview */}
          <div className="mt-16 relative">
            <div className="absolute inset-0 bg-slate-100/60 rounded-2xl blur-[40px]" />
            <Card
              className={cn(
                "relative z-10 border-slate-200 shadow-2xl ring-1 ring-slate-900/5 overflow-hidden",
                "max-w-5xl mx-auto",
              )}
            >
              <CardHeader className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="h-2.5 w-2.5 rounded-full bg-emerald-500 shadow-[0_0_8px_#10b98199]" />
                  <span className="text-xs font-medium text-slate-900">System status · Good</span>
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <RefreshCw className="h-3 w-3" /> Updated 2m ago
                </div>
              </CardHeader>
              <CardContent className="p-0">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 p-5 bg-white">
                  {KPI_CARDS.map((card) => {
                    const Icon = ICONS[card.icon];
                    return (
                      <div
                        key={card.label}
                        className="flex flex-col gap-1.5 px-3 py-3 rounded-xl border border-slate-200/50 bg-white/80 backdrop-blur-sm"
                      >
                        <div className="flex items-center gap-2">
                          <Icon className="h-4 w-4 text-slate-400" />
                          <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">
                            {card.label}
                          </span>
                        </div>
                        <div className="text-xl font-bold text-slate-900 tabular-nums">
                          {card.value}
                        </div>
                        <span className={`text-[10px] font-semibold ${card.tone}`}>
                          {card.label === "Open incidents" ? "2 open" : card.label === "Policy compliance" ? "Policy compliant" : ""}
                        </span>
                      </div>
                    );
                  })}
                </div>
                <div className="border-t border-slate-200/50">
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-0 border-r border-slate-200/50 p-4 text-center">
                    <div className="border-r border-slate-200/50 py-3">
                      <div className="text-[10px] font-semibold text-slate-500 uppercase">Overall health</div>
                      <div className="text-sm font-semibold text-slate-900">Good · 99.4% uptime</div>
                    </div>
                    <div className="border-r border-slate-200/50 py-3">
                      <div className="text-[10px] font-semibold text-slate-500 uppercase">Active agents</div>
                      <div className="text-sm font-semibold text-slate-900">17 running</div>
                    </div>
                    <div className="border-r border-slate-200/50 py-3">
                      <div className="text-[10px] font-semibold text-slate-500 uppercase">Blocked requests</div>
                      <div className="text-sm font-semibold text-slate-900">17 today</div>
                    </div>
                    <div className="py-3">
                      <div className="text-[10px] font-semibold text-slate-500 uppercase">Next renewal</div>
                      <div className="text-sm font-semibold text-slate-900">Oct 14, 2024</div>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </section>
  );
}

export function TrustStrip() {
  return (
    <Section bg="muted">
      <Container>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 lg:gap-8">
          {TRUST_ITEMS.map((item) => {
            const Icon = ICONS[item.icon];
            return (
              <div
                key={item.label}
                className="flex items-center gap-3 px-4 py-4 rounded-xl border border-slate-200 bg-white hover:shadow-sm hover:border-slate-300 transition-all"
              >
                <div className="h-9 w-9 shrink-0 rounded-lg bg-sky-50 flex items-center justify-center text-sky-600">
                  <Icon className="h-5 w-5" />
                </div>
                <span className="text-sm font-medium text-slate-700 leading-tight">
                  {item.label}
                </span>
              </div>
            );
          })}
        </div>
        <p className="mt-8 text-center text-xs text-slate-500">
          Capabilities described are product features, not independent certifications or
          compliance attestations.
        </p>
      </Container>
    </Section>
  );
}

export function EstateInventory() {
  const [filter, setFilter] = useState<string | null>(null);
  const active = filter ? "bg-sky-700 text-white" : "text-slate-600 hover:bg-slate-50 hover:text-slate-900";

  const rows = filter
    ? INVENTORY_ROWS.filter((r) => {
        const fl = filter.toLowerCase();
        if (fl === "production") return r.environment === "Production";
        if (fl === "staging") return r.environment === "Staging";
        if (fl === "development") return r.environment === "Development";
        if (fl === "approved") return r.approval === "Approved";
        if (fl === "pending review") return r.approval === "Pending review";
        if (fl === "restricted") return r.approval === "Restricted";
        if (fl === "failed evaluation") return r.eval.startsWith("Failed");
        if (fl === "no owner assigned") return r.owner === "No owner assigned";
        return true;
      })
    : INVENTORY_ROWS;

  const riskColor = (risk: string) => {
    switch (risk) {
      case "Low": return "text-emerald-600 border-emerald-100 bg-emerald-50";
      case "Medium": return "text-amber-600 border-amber-100 bg-amber-50";
      case "High": return "text-rose-600 border-rose-100 bg-rose-50";
      default: return "text-slate-600 border-slate-200 bg-slate-50";
    }
  };

  const approvalColor = (approval: string) => {
    switch (approval) {
      case "Approved": return "text-emerald-600 border-emerald-100 bg-emerald-50";
      case "Pending review": return "text-amber-600 border-amber-100 bg-amber-50";
      case "Restricted": return "text-rose-600 border-rose-100 bg-rose-50";
      default: return "text-slate-600 border-slate-200 bg-slate-50";
    }
  };

  return (
    <Section>
      <Container>
        <SectionHeader
          subtitle="AI estate inventory"
          title="See your complete AI estate"
          description={`            A browsable, filterable registry of every model and agent running in your
            organization, with risk, approval, cost, and health at a glance.
          `.trim()}
        />
        <div className="flex flex-wrap items-center gap-3 mb-6">
          <Button variant="outline" size="sm" className={cn("px-3 py-2 text-sm", active)} onClick={() => setFilter(null)}>
            All models
          </Button>
          {INVENTORY_FILTERS.map((f) => (
            <Button
              key={f}
              variant="outline"
              size="sm"
              className={cn("px-3 py-2 text-sm", filter === f ? "bg-sky-700 text-white shadow-sm" : active)}
              onClick={() => setFilter(f)}
            >
              {f}
            </Button>
          ))}
          <div className="ml-auto flex items-center gap-2">
            <span className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">{rows.length} shown</span>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200">
                {[
                  "Model",
                  "Provider",
                  "Version",
                  "Environment",
                  "Owner",
                  "Risk",
                  "Approval",
                  "Monthly cost",
                  "Last evaluation",
                  "Health",
                ].map((h) => (
                  <th key={h} className="px-4 py-3 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {rows.map((row, i) => (
                <tr key={row.model} className="hover:bg-slate-50/50 transition-colors group">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <div className="h-7 w-7 shrink-0 rounded-lg border border-slate-200 bg-white flex items-center justify-center">
                        <Brain className="h-3.5 w-3.5 text-slate-500" />
                      </div>
                      <span className="font-medium text-slate-900">{row.model}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{row.provider}</td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-600">{row.version}</td>
                  <td className="px-4 py-3">
                    <span className={cn("inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border", row.environment === "Production" ? "bg-emerald-50 text-emerald-700 border-emerald-100" : row.environment === "Staging" ? "bg-amber-50 text-amber-700 border-amber-100" : "bg-slate-50 text-slate-700 border-slate-200")}>
                      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-60" />
                      {row.environment}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{row.owner}</td>
                  <td className="px-4 py-3">
                    <span className={cn("inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border", riskColor(row.risk))}>
                      {row.risk}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className={cn("inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border", approvalColor(row.approval))}>
                      {row.approval}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-600">{row.cost}</td>
                  <td className="px-4 py-3 text-slate-600">{row.eval}</td>
                  <td className="px-4 py-3">
                    <span className={cn("inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border", row.health === "Healthy" ? "bg-emerald-50 text-emerald-700 border-emerald-100" : row.health === "Degraded" ? "bg-amber-50 text-amber-700 border-amber-100" : "bg-rose-50 text-rose-700 border-rose-100")}>
                      {row.health}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-4 text-xs text-slate-500">
          Sample data shown for illustration. Connect your environments to see live inventory.
        </p>
      </Container>
    </Section>
  );
}

export function GovernanceSection() {
  return (
    <Section bg="muted">
      <Container>
        <div className="grid gap-12 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <SectionHeader
              subtitle="AI governance"
              title="Make every model accountable."
              description={`                Register models and agents, assign owners, classify risk, apply policies,
                manage approvals, track exceptions, collect audit evidence, and retire
                outdated models — all in one system of record.
              `.trim()}
            />
            <div className="mt-8 space-y-4">
              {[
                ["Register models and agents", "A single system of record for every model and agent in your estate."],
                ["Assign owners", "Every model has a named accountable owner and team."],
                ["Classify risk", "Low, medium, or high risk with tiered review requirements."],
                ["Apply policies", "Enforce data handling, access, and usage policies automatically."],
                ["Manage approvals", "Multi-stage approval workflows for deployment and model changes."],
                ["Track exceptions", "Documented, time-bound risk exceptions with review dates."],
                ["Collect audit evidence", "Immutable logs for compliance reviews and audits."],
                ["Retire outdated models", "Deprecation workflows with replacement tracking."],
              ].map(([title, desc]) => (
                <div key={title} className="flex items-start gap-3">
                  <CheckCircle className="h-4 w-4 shrink-0 text-emerald-500 mt-0.5" />
                  <div>
                    <div className="text-sm font-medium text-slate-900">{title}</div>
                    <div className="text-xs text-slate-500">{desc}</div>
                  </div>
                </div>
              ))}
            </div>
            <Link to="/ai-governance" className="mt-8 inline-flex items-center gap-2 text-sm font-semibold text-sky-700 hover:underline">
              Explore AI governance <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <div className="lg:col-span-7">
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-8">
              {GOVERNANCE_STATS.map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
                >
                  <div className={`text-2xl font-bold tabular-nums ${stat.tone}`}>{stat.value}</div>
                  <div className="mt-1 text-xs text-slate-500 leading-tight">{stat.label}</div>
                </div>
              ))}
            </div>
            <Card className="border-slate-200 shadow-sm">
              <CardHeader className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                <CardTitle className="text-sm font-semibold text-slate-900">Governance health</CardTitle>
                <Badge variant="secondary">Live</Badge>
              </CardHeader>
              <CardContent className="p-5 space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <div className="text-[10px] font-semibold text-slate-500 uppercase">Inventory completeness</div>
                    <div className="text-lg font-bold text-slate-900">94%</div>
                    <div className="h-1.5 mt-2 w-full rounded-full bg-slate-200 overflow-hidden">
                      <div className="h-full bg-emerald-600 w-[94%]" />
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <div className="text-[10px] font-semibold text-slate-500 uppercase">Owners assigned</div>
                    <div className="text-lg font-bold text-slate-900">91%</div>
                    <div className="h-1.5 mt-2 w-full rounded-full bg-slate-200 overflow-hidden">
                      <div className="h-full bg-emerald-600 w-[91%]" />
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <div className="text-[10px] font-semibold text-slate-500 uppercase">Evaluations completed</div>
                    <div className="text-lg font-bold text-slate-900">88%</div>
                    <div className="h-1.5 mt-2 w-full rounded-full bg-slate-200 overflow-hidden">
                      <div className="h-full bg-sky-600 w-[88%]" />
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <div className="text-[10px] font-semibold text-slate-500 uppercase">Open violations</div>
                    <div className="text-lg font-bold text-rose-600">3</div>
                    <div className="h-1.5 mt-2 w-full rounded-full bg-slate-200 overflow-hidden">
                      <div className="h-full bg-rose-500 w-[30%]" />
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </Container>
    </Section>
  );
}

export function ObservabilitySection() {
  return (
    <Section>
      <Container>
        <div className="grid gap-12 lg:grid-cols-12">
          <div className="lg:col-span-5 order-2 lg:order-1">
            <SectionHeader
              subtitle="AI observability &amp; evaluation"
              title="Ship AI with measurable quality."
              description={`                Evaluate hallucination, groundedness, toxicity, prompt-injection resistance,
                PII leakage, accuracy, latency, token usage, tool-call reliability, and agent
                task completion with regression testing built in.
              `.trim()}
            />
            <div className="mt-6 space-y-3 text-sm">
              {[
                "Hallucination detection",
                "Groundedness scoring",
                "Toxicity &amp; harmful content testing",
                "Prompt injection resistance",
                "PII leakage detection",
                "Accuracy &amp; latency benchmarks",
                "Token usage tracking",
                "Tool-call reliability",
                "Agent task completion",
                "Regression testing",
              ].map((cap) => (
                <div key={cap} className="flex items-start gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-sky-600 mt-[7px]" />
                  <span className="text-slate-600">{cap}</span>
                </div>
              ))}
            </div>
            <Link to="/ai-observability" className="mt-8 inline-flex items-center gap-2 text-sm font-semibold text-sky-700 hover:underline">
              View evaluation workflows <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <div className="lg:col-span-7 order-1 lg:order-2">
            <Card className="border-slate-200 shadow-sm">
              <CardHeader className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                <CardTitle className="text-sm font-semibold text-slate-900">Model evaluation comparison</CardTitle>
                <span className="text-[10px] font-semibold text-slate-500 uppercase">Sample data</span>
              </CardHeader>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200">
                        {EVAL_COLUMNS.map((h) => (
                          <th key={h} className="px-4 py-3 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {EVAL_ROWS.map((row, i) => (
                        <tr key={i} className="hover:bg-slate-50/50 transition-colors">
                          <td className="px-4 py-3 font-medium text-slate-900">{row[0]}</td>
                          <td className="px-4 py-3 font-medium text-slate-900">{row[1]}</td>
                          <td className="px-4 py-3 text-slate-600">{row[2]}</td>
                          <td className="px-4 py-3 font-mono text-xs text-slate-600">{row[3]}</td>
                          <td className="px-4 py-3 text-slate-600">{row[4]}</td>
                          <td className="px-4 py-3">
                            <span className={cn("inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border", row[5] === "Passed" ? "bg-emerald-50 text-emerald-700 border-emerald-100" : row[5] === "In review" ? "bg-amber-50 text-amber-700 border-amber-100" : "bg-rose-50 text-rose-700 border-rose-100")}>
                              {row[5]}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </Container>
    </Section>
  );
}

export function SecuritySection() {
  return (
    <Section bg="muted">
      <Container>
        <SectionHeader
          subtitle="Security &amp; trust"
          title="Build AI controls security teams can trust."
          description={`            SSO, MFA, SAML, SCIM, RBAC, ABAC, private networking, encryption, secrets
            management, API key rotation, tenant isolation, environment separation, audit
            logs, IP allowlists, and data residency controls — with careful, honest
            language about what controls do and do not guarantee.
          `.trim()}
        />
        <div className="mt-10 grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
          {SECURITY_FEATURES.map((feature, i) => (
            <div key={feature} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm hover:shadow-md transition-all">
              <CheckCircle className="h-4 w-4 text-emerald-500 mb-2" />
              <div className="text-sm text-slate-700 font-medium">{feature}</div>
            </div>
          ))}
        </div>
        <div className="mt-12 rounded-xl border border-slate-200 bg-slate-50 p-6 md:p-8">
          <div className="flex flex-col md:flex-row items-start md:items-center gap-4 md:gap-8">
            <div className="flex-shrink-0">
              <ShieldAlert className="h-8 w-8 text-amber-600" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900 mb-2">Honest about security</h3>
              <p className="text-sm text-slate-600 leading-relaxed max-w-md">
                These controls reduce risk and support compliance programs. They do not
                constitute legal compliance or guarantee absolute security. Customers remain
                responsible for their own regulatory obligations.
              </p>
            </div>
          </div>
        </div>
        <div className="mt-12 flex justify-center">
          <Link to="/security" className="inline-flex items-center gap-2 text-sm font-semibold text-sky-700 hover:underline">
            Explore security controls <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </Container>
    </Section>
  );
}

export function FinOpsSection() {
  return (
    <Section>
      <Container>
        <SectionHeader
          subtitle="AI FinOps"
          title="Turn AI usage into measurable cost control."
          description={`            Attribute spend by model, team, application, environment, and provider. Track
            token usage, GPU utilization, budget variance, monthly forecast, and cost
            anomaly alerts with chargeback and showback.
          `.trim()}
        />
        <div className="mt-10 grid grid-cols-2 lg:grid-cols-4 gap-4">
          {FINOPS_STATS.map((stat) => (
            <div key={stat.label} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className={`text-2xl font-bold tabular-nums ${stat.tone}`}>{stat.value}</div>
              <div className="mt-1 text-xs text-slate-500">{stat.label}</div>
              <div className="mt-0.5 text-[10px] font-semibold {stat.delta.startsWith('+') ? 'text-rose-600' : 'text-emerald-600'}">
                {stat.delta}
              </div>
            </div>
          ))}
        </div>
        <div className="mt-10 rounded-xl border border-slate-200 bg-white shadow-sm p-1">
          <div className="px-6 py-4 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">Spend vs. budget vs. forecast</h3>
            <p className="text-xs text-slate-500 mt-1">Sample data — last 6 months</p>
          </div>
          <div className="p-6">
            {/* Simple bar chart using CSS grid */}
            <div className="grid grid-cols-6 gap-2 h-48 items-end pt-4">
              {[4800, 5200, 6100, 5900, 7400, 8100].map((v, i) => (
                <div key={i} className="flex flex-col items-center gap-1">
                  <div className="w-full bg-sky-600 rounded-t-sm transition-all hover:bg-sky-700" style={{ height: `${(v / 8100) * 100}%` }} />
                  <span className="text-[10px] text-slate-500 font-medium">{`$${(v / 1000).toFixed(1)}K`}</span>
                </div>
              ))}
            </div>
            <div className="flex items-center justify-between mt-4 px-2 text-xs text-slate-500">
              {["Jan", "Feb", "Mar", "Apr", "May", "Jun"].map((m) => (
                <span key={m} className="text-center w-full">{m}</span>
              ))}
            </div>
            <p className="mt-4 text-xs text-slate-500">
              Bars show monthly AI spend (sample data). Budget line and forecast shading
              appear in the full product.
            </p>
          </div>
        </div>
        <div className="mt-10 flex justify-center">
          <Link to="/ai-finops" className="inline-flex items-center gap-2 text-sm font-semibold text-sky-700 hover:underline">
            Explore AI cost management <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </Container>
    </Section>
  );
}

export function PlatformModules() {
  return (
    <Section bg="muted">
      <Container>
        <SectionHeader
          subtitle="Platform modules"
          title="Four ways to control your AI estate"
          description={`            Customer-focused modules that map to how teams actually operate AI
            infrastructure — from deployment to cost to governance.
          `.trim()}
        />
        <div className="mt-12 grid grid-cols-1 lg:grid-cols-2 gap-8">
          {MODULES.map((m) => {
            const Icon = ICONS[m.icon];
            return (
              <Card
                key={m.id}
                className={cn(
                  "relative overflow-hidden group border-slate-200 hover:shadow-lg hover:border-sky-200/60 transition-all",
                  "h-[340px]",
                )}
              >
                <div className="absolute inset-0 bg-gradient-to-b from-slate-50/40 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                <CardContent className="p-6 relative z-10 h-full flex flex-col">
                  <div className="h-10 w-10 shrink-0 rounded-xl bg-white border border-slate-200 flex items-center justify-center shadow-sm mb-5">
                    <Icon className="h-5 w-5 text-sky-700" />
                  </div>
                  <CardTitle className="text-xl font-bold text-slate-900 mb-2">{m.title}</CardTitle>
                  <p className="text-sm text-slate-600 leading-relaxed mb-6 flex-1">{m.tagline}</p>
                  <div className="mt-auto space-y-2.5">
                    {m.features.map((f) => (
                      <div key={f} className="flex items-start gap-2 text-sm text-slate-600">
                        <span className="h-1.5 w-1.5 rounded-full bg-sky-600 mt-[8px] shrink-0" />
                        <span dangerouslySetInnerHTML={{ __html: f }} />
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
        <div className="mt-16 flex justify-center">
          <Link to="/platform" className="inline-flex items-center gap-2 text-sm font-semibold text-sky-700 hover:underline">
            View all platform capabilities <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </Container>
    </Section>
  );
}

export function LandingPage() {
  return (
    <div className="min-h-screen bg-background">
      <Nav />
      <Hero />
      <TrustStrip />
      <EstateInventory />
      <GovernanceSection />
      <ObservabilitySection />
      <SecuritySection />
      <FinOpsSection />
      <PlatformModules />
      <Footer />
    </div>
  );
}
