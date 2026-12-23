import React from "react";
import { Link } from "react-router-dom";
import { NavLink } from "react-router-dom";
import {
  LayoutDashboard,
  ServerCog,
  ShieldCheck,
  BarChart3,
  Layers,
  CreditCard,
  Zap,
  Users,
  Settings,
  Lock,
  DollarSign,
  Globe,
  Cloud,
  Bot,
  Monitor,
  Database,
  Terminal,
  FileText,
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

const FEATURES = [
  {
    title: "Model & agent registry",
    description:
      "A single system of record for every model and agent, with owners, versions, environments, and risk classification.",
    icon: Bot,
  },
  {
    title: "Policy enforcement",
    description:
      "Declarative AI policies that block, route, or flag requests based on content, data classification, and destination.",
    icon: ShieldCheck,
  },
  {
    title: "Evaluation harness",
    description:
      "Measure hallucination, groundedness, toxicity, PII leakage, latency, and tool-call reliability with regression tests.",
    icon: BarChart3,
  },
  {
    title: "Unified observability",
    description:
      "Real-time telemetry for GPU, CPU, memory, latency, error rates, and uptime across cloud, hybrid, and private deployments.",
    icon: Monitor,
  },
  {
    title: "AI FinOps",
    description:
      "Attribute spend by model, team, and application; set budgets, forecast cost, and detect anomalies.",
    icon: CreditCard,
  },
  {
    title: "Audit & compliance",
    description:
      "Immutable activity logs, access reviews, and evidence collection for SOC 2, ISO 42001, and EU AI Act readiness.",
    icon: FileText,
  },
];

export function ProductOverview() {
  return (
    <div className="min-h-screen bg-background">
      <Nav />
      <main className="relative z-10">
        <Section>
          <Container>
            <SectionHeader
              subtitle="Product"
              title="One control plane for your entire AI estate"
              description={`                Govern, monitor, secure, evaluate, and optimize models, agents, deployments,
                cost, and compliance across cloud, hybrid, on-premises, and private
                environments — from a single console.
              `.trim()}
            />
            <div className="grid gap-8 lg:grid-cols-3">
              {FEATURES.map((f) => {
                const Icon = (ICONS as any)[f.icon];
                return (
                  <Card key={f.title} className="border-slate-200 shadow-sm hover:shadow-md transition-shadow">
                    <CardHeader>
                      <div className="h-10 w-10 rounded-xl bg-sky-50 flex items-center justify-center text-sky-600 mb-4">
                        <Icon className="h-5 w-5" />
                      </div>
                      <CardTitle className="text-base">{f.title}</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <p className="text-sm text-slate-600 leading-relaxed">{f.description}</p>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </Container>
        </Section>
        <Section bg="muted">
          <Container>
            <SectionHeader
              subtitle="How it works"
              title="Connect, govern, optimize"
              description="Three steps to bring your AI estate under control."
            />
            <div className="grid gap-8 lg:grid-cols-3 items-start">
              {[
                {
                  step: "1",
                  title: "Connect your environments",
                  desc: "Link cloud, Kubernetes, private, and offline deployments. Auto-discover models and agents.",
                },
                {
                  step: "2",
                  title: "Apply policies & evaluations",
                  desc: "Register models, assign owners, classify risk, and run evaluation suites.",
                },
                {
                  step: "3",
                  title: "Monitor & optimize",
                  desc: "Watch spend, quality, and security in real time. Act on anomalies and violations.",
                },
              ].map((s) => (
                <div key={s.step} className="relative pl-10">
                  <div className="absolute left-0 top-0 h-8 w-8 rounded-full bg-sky-700 flex items-center justify-center text-white text-xs font-bold">
                    {s.step}
                  </div>
                  <div className="text-sm text-slate-600 leading-relaxed">
                    <div className="text-base font-semibold text-slate-900 mb-1">{s.title}</div>
                    {s.desc}
                  </div>
                </div>
              ))}
            </div>
          </Container>
        </Section>
        <Section>
          <Container className="text-center">
            <SectionHeader
              subtitle="Get started"
              title="Start governing your AI estate today"
              description="Start free, request a demo, or talk to an infrastructure expert."
            />
            <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4">
              <Button size="lg" className="px-8 py-3" asChild>
                <Link to="/start-free">Start free</Link>
              </Button>
              <Button size="lg" variant="outline" className="px-8 py-3" asChild>
                <Link to="/request-demo">Request a demo</Link>
              </Button>
            </div>
          </Container>
        </Section>
      </main>
      <Footer />
    </div>
  );
}

const ICONS: Record<string, React.ElementType> = {
  LayoutDashboard,
  ServerCog,
  ShieldCheck,
  BarChart3,
  Layers,
  CreditCard,
  Zap,
  Users,
  Settings,
  Lock,
  DollarSign,
  Globe,
  Cloud,
  Bot,
  Monitor,
  Database,
  Terminal,
};

export default ProductOverview;
