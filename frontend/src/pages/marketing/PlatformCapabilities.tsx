import React from "react";
import { Link } from "react-router-dom";
import {
  ServerCog,
  Monitor,
  CreditCard,
  ShieldCheck,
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
import { cn } from "@/lib/utils";

const MODULES = [
  {
    title: "Deployment Control",
    tagline: "Manage cloud, private, hybrid, and offline model deployments from one place.",
    description:
      "Unified rollout control across Kubernetes, cloud VMs, private clusters, and air-gapped environments. Canary deployments, automated rollback, and capacity guardrails.",
    icon: ServerCog,
    color: "bg-sky-50 text-sky-600",
    features: ["Multi-environment rollouts", "Canary & blue-green deploys", "Automated rollback", "Capacity guardrails"],
  },
  {
    title: "Infrastructure Health",
    tagline: "Monitor GPU, CPU, memory, capacity, latency, availability, and service reliability.",
    description:
      "Real-time telemetry for every inference node. Track GPU/VRAM saturation, memory pressure, latency, error rates, and uptime across your fleet.",
    icon: Monitor,
    color: "bg-emerald-50 text-emerald-600",
    features: ["GPU / VRAM telemetry", "Latency & error budgets", "Uptime SLA tracking", "Capacity forecasting"],
  },
  {
    title: "AI FinOps",
    tagline: "Track spending, budgets, subscriptions, usage, and cost anomalies.",
    description:
      "Attribute AI spend by model, team, application, and environment. Set budgets, forecast monthly cost, detect anomalies, and enable chargeback/showback.",
    icon: CreditCard,
    color: "bg-amber-50 text-amber-600",
    features: ["Cost by model & team", "Budget alerts & forecasting", "Token usage tracking", "Chargeback / showback"],
  },
  {
    title: "AI Governance",
    tagline: "Register models, classify risk, apply policies, and collect audit evidence.",
    description:
      "A single system of record for every model and agent. Assign owners, classify risk, enforce policies, manage approvals, and retire outdated models.",
    icon: ShieldCheck,
    color: "bg-rose-50 text-rose-600",
    features: ["Model & agent registry", "Risk classification", "Policy enforcement", "Audit evidence"],
  },
];

const DEPLOYMENT_OPTIONS = [
  { label: "Public cloud", detail: "AWS, Azure, GCP, and managed AI services" },
  { label: "Kubernetes", detail: "EKS, AKS, GKE, and self-managed clusters" },
  { label: "Private cloud", detail: "OpenStack, VMware, and on-premises private clouds" },
  { label: "Air-gapped / offline", detail: "Fully disconnected environments with local model serving" },
];

export function PlatformCapabilities() {
  return (
    <div className="min-h-screen bg-background">
      <Nav />
      <main className="relative z-10">
        <Section>
          <Container>
            <SectionHeader
              subtitle="Platform capabilities"
              title="Deploy, observe, govern, and optimize AI infrastructure"
              description="Enterprise-grade capabilities for managing the full AI model and agent lifecycle."
            />
          </Container>
        </Section>
        <Section bg="muted">
          <Container>
            <SectionHeader
              subtitle="Core modules"
              title="Four ways to control your AI estate"
            />
            <div className="grid gap-6 lg:grid-cols-2 xl:grid-cols-4">
              {MODULES.map((m) => {
                const Icon: React.ElementType = m.icon;
                return (
                  <Card
                    key={m.title}
                    className="border-slate-200 shadow-sm hover:shadow-lg transition-shadow group"
                  >
                    <CardHeader className="pb-4">
                      <div className={cn("h-10 w-10 rounded-xl flex items-center justify-center mb-4", m.color)}>
                        <Icon className="h-5 w-5" />
                      </div>
                      <CardTitle className="text-base">{m.title}</CardTitle>
                      <p className="text-xs text-slate-500 font-medium">{m.tagline}</p>
                    </CardHeader>
                    <CardContent className="pt-0">
                      <ul className="space-y-2 text-sm text-slate-600">
                        {m.features.map((f) => (
                          <li key={f} className="flex items-start gap-2">
                            <span className="h-1.5 w-1.5 rounded-full bg-sky-600 mt-[8px] shrink-0" />
                            {f}
                          </li>
                        ))}
                      </ul>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </Container>
        </Section>
        <Section>
          <Container>
            <SectionHeader
              subtitle="Deployment flexibility"
              title="Run wherever your data lives"
              description={`                Deploy models across public cloud, Kubernetes, private cloud, and fully
                air-gapped environments from a single control plane.
              `.trim()}
            />
            <div className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              {DEPLOYMENT_OPTIONS.map((d) => (
                <div key={d.label} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="flex items-center gap-2 mb-3">
                    <div className="h-2.5 w-2.5 rounded-full bg-slate-900" />
                    <span className="text-sm font-medium text-slate-900">{d.label}</span>
                  </div>
                  <p className="text-xs text-slate-500">{d.detail}</p>
                </div>
              ))}
            </div>
          </Container>
        </Section>
        <Section bg="muted">
          <Container className="text-center">
            <SectionHeader
              subtitle="Get started"
              title="See the platform in action"
              description="Request a personalized demo with an AI infrastructure specialist."
            />
            <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4">
              <Button size="lg" className="px-8 py-3" asChild>
                <Link to="/request-demo">Request a demo</Link>
              </Button>
              <Button size="lg" variant="outline" className="px-8 py-3" asChild>
                <Link to="/start-free">Start free</Link>
              </Button>
            </div>
          </Container>
        </Section>
      </main>
      <Footer />
    </div>
  );
}

export default PlatformCapabilities;
