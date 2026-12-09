import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Zap,
  Shield,
  Database,
  Cpu,
  Cloud,
  Activity,
  ArrowRight,
  CheckCircle,
  ExternalLink,
  Terminal,
  Server,
  Lock,
  WifiOff,
  HardDrive,
  Network,
  Layers,
  FileKey,
  Eye,
  Gauge
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Link } from "react-router-dom";

const features = [
  {
    icon: Cpu,
    title: "Ollama Model Management",
    description: "Discover, monitor, and manage local Ollama deployments with real-time health checks and model inventory.",
    badge: "Local-First",
  },
  {
    icon: Cloud,
    title: "Paid LLM Subscription Tracking",
    description: "Track subscriptions, renewals, budgets, and utilization across OpenAI, Anthropic, and other providers.",
    badge: "Multi-Provider",
  },
  {
    icon: Database,
    title: "VM Infrastructure Dashboard",
    description: "Manage virtual machines across libvirt, VirtualBox, VMware, and cloud providers with power operations.",
    badge: "New",
  },
  {
    icon: Shield,
    title: "Governance & Access Control",
    description: "Role-based access, approval workflows, audit logs, and compliance policies for AI resource usage.",
    badge: "Enterprise",
  },
  {
    icon: Activity,
    title: "Real-time Metrics & Alerts",
    description: "Monitor costs, usage, health, and performance with configurable alerts and automated reporting.",
    badge: "Live",
  },
  {
    icon: Zap,
    title: "API-First Architecture",
    description: "RESTful API with OpenAPI docs, MCP server integration, and webhook support for extensibility.",
    badge: "Developer",
  },
];

const stats = [
  { value: "50+", label: "Models Tracked", icon: Cpu },
  { value: "$12.5K", label: "Monthly Budget", icon: Database },
  { value: "99.9%", label: "Uptime SLA", icon: Activity },
  { value: "12", label: "Active VMs", icon: Cpu },
];

export function Hero() {
  const [capabilities, setCapabilities] = useState<any>(null);

  useEffect(() => {
    fetch("/api/system/capabilities")
      .then((response) => response.ok ? response.json() : null)
      .then(setCapabilities)
      .catch(() => setCapabilities(null));
  }, []);

  const statusClass = (ok: boolean) => ok ? "text-green-600" : "text-amber-600";

  return (
    <section className="relative py-20 lg:py-32 overflow-hidden">
      <div className="container-main">
        <div className="max-w-4xl mx-auto text-center">
          <Badge variant="secondary" className="mb-6 animate-fade-in">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-primary"></span>
            </span>
            Now with VM Management & MCP Integration
          </Badge>
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight animate-slide-up">
            Govern Your <span className="text-primary">LLM Infrastructure</span> Locally
          </h1>
          <p className="mt-6 text-lg sm:text-xl text-muted-foreground max-w-2xl mx-auto animate-slide-up" style={{ animationDelay: "100ms" }}>
            A local-first portfolio application for managing offline Ollama deployments,
            paid LLM subscriptions, virtual machines, and AI governance policies — all in one dashboard.
          </p>
          <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4 animate-slide-up" style={{ animationDelay: "200ms" }}>
            <Button size="lg" className="gap-2" asChild>
              <Link to="/dashboard">Launch Dashboard →</Link>
            </Button>
            <Button variant="outline" size="lg" asChild>
              <a href="https://github.com/MAHESHKUMARREDDY-cmd/llm-governance-console" target="_blank" rel="noopener noreferrer">
                <ExternalLink className="mr-2 h-4 w-4" />
                View on GitHub
              </a>
            </Button>
          </div>
          {/* Micro-Trust Strip */}
          <div className="mt-10 flex flex-wrap items-center justify-center gap-4 sm:gap-6 text-sm animate-fade-in" style={{ animationDelay: "300ms" }}>
            <span className={cn("inline-flex items-center gap-2", statusClass(capabilities ? !capabilities.telemetry.enabled : true))} title={capabilities?.telemetry.policy || "Checking local telemetry policy"}>
              <WifiOff className="h-4 w-4" /> Zero Cloud Telemetry
              {capabilities && <CheckCircle className="h-3.5 w-3.5" />}
            </span>
            <span className={cn("inline-flex items-center gap-2", statusClass(capabilities?.air_gap?.ready ?? true))} title="Database and configured integrations are evaluated for local-only operation">
              <Shield className="h-4 w-4" /> Air-Gap {capabilities ? (capabilities.air_gap.ready ? "Ready" : "Review") : "Check"}
            </span>
            <Link className={cn("inline-flex items-center gap-2", statusClass(capabilities?.ollama?.status === "online"))} to="/ollama" title="Open Ollama server management">
              <Network className="h-4 w-4" /> Ollama {capabilities?.ollama?.status === "online" ? "Online" : "Support"} · MCP {capabilities?.mcp?.status === "online" ? "Online" : capabilities?.mcp?.configured ? "Offline" : "Ready"}
              {capabilities?.mcp?.status === "online" && <CheckCircle className="h-3.5 w-3.5" />}
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

export function StatsBar() {
  return (
    <section className="border-y border-border/50 py-12">
      <div className="container-main">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-8">
          {stats.map((stat, i) => (
            <div key={stat.label} className="text-center animate-slide-up" style={{ animationDelay: `${i * 100}ms` }}>
              <div className="flex items-center justify-center gap-2 mb-2">
                <stat.icon className="h-6 w-6 text-primary" />
              </div>
              <div className="text-3xl sm:text-4xl font-bold">{stat.value}</div>
              <div className="text-sm text-muted-foreground">{stat.label}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function InteractivePreview() {
  const [activeTab, setActiveTab] = useState("overview");

  const panels = {
    overview: {
      title: "Governance overview",
      description: "A single control plane for private inference, SaaS usage, and policy enforcement.",
      metrics: [
        { label: "Protected requests", value: "98.4%", tone: "text-green-600" },
        { label: "Policy decisions", value: "1,284", tone: "text-blue-600" },
        { label: "Monthly spend", value: "$8,420", tone: "text-purple-600" },
      ],
    },
    inventory: {
      title: "LLM inventory",
      description: "Track owners, locations, versions, licenses, health, and data classifications.",
      metrics: [
        { label: "Active assets", value: "24", tone: "text-orange-600" },
        { label: "Private models", value: "11", tone: "text-green-600" },
        { label: "Reviews due", value: "3", tone: "text-amber-600" },
      ],
    },
    routing: {
      title: "Policy-aware routing",
      description: "Keep PHI and restricted data inside approved private deployments.",
      metrics: [
        { label: "Private route", value: "72%", tone: "text-green-600" },
        { label: "Commercial route", value: "28%", tone: "text-blue-600" },
        { label: "Blocked today", value: "17", tone: "text-red-600" },
      ],
    },
  } as const;

  const panel = panels[activeTab as keyof typeof panels];

  return (
    <section className="py-16 lg:py-24 bg-muted/20">
      <div className="container-main">
        <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr] items-center">
          <div>
            <Badge variant="secondary" className="mb-4">Live platform preview</Badge>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight">
              Make every model <span className="text-primary">accountable</span>
            </h2>
            <p className="mt-4 text-lg text-muted-foreground">
              Move from scattered endpoints and subscription spreadsheets to an auditable operating model for enterprise AI.
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              {Object.entries(panels).map(([id, value]) => (
                <Button
                  key={id}
                  size="sm"
                  variant={activeTab === id ? "default" : "outline"}
                  onClick={() => setActiveTab(id)}
                >
                  {value.title}
                </Button>
              ))}
            </div>
          </div>
          <Card className="border-primary/20 shadow-xl bg-background/90">
            <CardHeader className="border-b border-border/60">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <CardTitle>{panel.title}</CardTitle>
                  <p className="text-sm text-muted-foreground mt-1">{panel.description}</p>
                </div>
                <Badge className="gap-2"><span className="h-2 w-2 rounded-full bg-green-300" />Operational</Badge>
              </div>
            </CardHeader>
            <CardContent className="p-6">
              <div className="grid gap-4 sm:grid-cols-3">
                {panel.metrics.map((metric) => (
                  <div key={metric.label} className="rounded-xl border bg-muted/30 p-4">
                    <div className={`text-2xl font-bold ${metric.tone}`}>{metric.value}</div>
                    <div className="text-xs text-muted-foreground mt-1">{metric.label}</div>
                  </div>
                ))}
              </div>
              <div className="mt-6 rounded-xl border bg-slate-950 p-5 text-slate-100">
                <div className="flex items-center gap-2 text-xs text-slate-400 mb-4">
                  <span className="h-2.5 w-2.5 rounded-full bg-red-400" />
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                  <span className="h-2.5 w-2.5 rounded-full bg-green-400" />
                  <span className="ml-2">governance-event-stream</span>
                </div>
                <div className="space-y-3 font-mono text-xs">
                  <div><span className="text-green-400">ALLOW</span> private-model / clinical-summary</div>
                  <div><span className="text-blue-400">ROUTE</span> public-content / azure-openai</div>
                  <div><span className="text-red-400">BLOCK</span> unclassified-data / external-provider</div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </section>
  );
}

export function WhatsInside() {
  const modules = [
    { icon: Cpu, title: "Offline Ollama Manager", desc: "Pull, quantize, and monitor local model weights with health checks and inventory.", color: "text-orange-600" },
    { icon: Gauge, title: "VM Resource Monitor", desc: "Track GPU/VRAM allocation, container health, and VM power operations in real time.", color: "text-purple-600" },
    { icon: Database, title: "Subscription & Spend Ledger", desc: "Log external API keys and paid LLM seats alongside local compute costs.", color: "text-green-600" },
    { icon: Shield, title: "AI Governance & MCP", desc: "Enforce local prompt policies and manage Model Context Protocol servers securely.", color: "text-blue-600" },
  ];
  return (
    <section className="py-20 lg:py-32">
      <div className="container-main">
        <div className="max-w-2xl mx-auto text-center mb-12">
          <Badge variant="secondary" className="mb-4">What&apos;s Inside</Badge>
          <h2 className="text-3xl sm:text-4xl font-bold tracking-tight">Four Modules, <span className="text-primary">One Console</span></h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {modules.map((m, i) => (
            <Card key={m.title} className="hover:shadow-lg transition-shadow">
              <CardHeader>
                <div className={cn("p-3 rounded-lg bg-muted w-fit", m.color)}>
                  <m.icon className="h-6 w-6" />
                </div>
                <CardTitle className="mt-4 text-lg">{m.title}</CardTitle>
              </CardHeader>
              <CardContent><p className="text-sm text-muted-foreground">{m.desc}</p></CardContent>
            </Card>
          ))}
        </div>
      </div>
    </section>
  );
}

export function TechStack() {
  const technologies = [
    { name: "React 18", category: "Frontend", icon: "⚛️" },
    { name: "TypeScript", category: "Language", icon: "📘" },
    { name: "Vite", category: "Build Tool", icon: "⚡" },
    { name: "Tailwind CSS", category: "Styling", icon: "🎨" },
    { name: "shadcn/ui", category: "Components", icon: "🧩" },
    { name: "Radix UI", category: "Primitives", icon: "♿" },
    { name: "FastAPI", category: "Backend", icon: "🚀" },
    { name: "Python 3.11+", category: "Language", icon: "🐍" },
    { name: "SQLAlchemy", category: "ORM", icon: "🗄️" },
    { name: "PostgreSQL", category: "Database", icon: "🐘" },
    { name: "Docker", category: "Deployment", icon: "🐳" },
    { name: "Ollama", category: "Local LLM", icon: "🦙" },
    { name: "MCP", category: "Integration", icon: "🔌" },
    { name: "PM2", category: "Process Mgmt", icon: "⚙️" },
  ];

  return (
    <section className="py-20 bg-muted/30">
      <div className="container-main">
        <div className="max-w-2xl mx-auto text-center mb-12">
          <h2 className="text-3xl sm:text-4xl font-bold tracking-tight">
            Modern <span className="text-primary">Technology Stack</span>
          </h2>
          <p className="mt-4 text-lg text-muted-foreground">
            Built with best-in-class tools for performance, type safety, and developer experience.
          </p>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-7 gap-4">
          {technologies.map((tech) => (
            <Card key={tech.name} className="text-center hover:shadow-md transition-shadow">
              <CardContent className="py-6">
                <div className="text-4xl mb-2">{tech.icon}</div>
                <div className="font-medium">{tech.name}</div>
                <div className="text-xs text-muted-foreground">{tech.category}</div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </section>
  );
}

export function CTA() {
  return (
    <section className="py-20 lg:py-32">
      <div className="container-main">
        <Card className="bg-primary text-primary-foreground relative overflow-hidden">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-from)_0%,_transparent_70%)] from-primary/20 via-transparent to-transparent" />
          <CardContent className="relative p-8 lg:p-16 text-center">
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight mb-4">
              Ready to Take Control of Your AI Infrastructure?
            </h2>
            <p className="text-lg text-primary-foreground/80 max-w-2xl mx-auto mb-8">
              Deploy locally in minutes. No cloud dependency for core features.
              Full API access for custom integrations.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <Button size="lg" variant="secondary" className="gap-2" asChild>
                <Link to="/dashboard">Launch Dashboard →</Link>
              </Button>
              <Button size="lg" variant="outline" className="bg-transparent border-primary-foreground/20 text-primary-foreground hover:bg-primary-foreground/10" asChild>
                <a href="https://github.com/MAHESHKUMARREDDY-cmd/llm-governance-console" target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="mr-2 h-4 w-4" />
                  Star on GitHub
                </a>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </section>
  );
}

export function LandingPage() {
  return (
    <div className="min-h-screen bg-background">
      <Hero />
      <StatsBar />
      <InteractivePreview />
      <WhatsInside />
      <TechStack />
      <CTA />
      <footer className="border-t border-border py-12">
        <div className="container-main text-center text-sm text-muted-foreground">
          <p>LLM Governance Console — Local-first AI infrastructure management</p>
          <p className="mt-2">
            <a href="https://github.com/MAHESHKUMARREDDY-cmd/llm-governance-console" className="underline hover:text-foreground" target="_blank" rel="noopener noreferrer">
              GitHub
            </a>
            ·
            <a href="/docs" className="underline hover:text-foreground">Documentation</a>
            ·
            <a href="/api/docs" className="underline hover:text-foreground">API Reference</a>
          </p>
        </div>
      </footer>
    </div>
  );
}
