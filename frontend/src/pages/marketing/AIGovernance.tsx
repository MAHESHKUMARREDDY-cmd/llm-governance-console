import React from "react";
import { Link } from "react-router-dom";
import {
  ShieldCheck,
  FileText,
  Users,
  Lock,
  Bot,
  AlertTriangle,
  Clock,
  RefreshCw,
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

const CAPABILITIES = [
  {
    title: "Model & agent registration",
    description:
      "Register every model and agent in a central inventory with owners, versions, environments, and risk classification.",
    icon: Bot,
  },
  {
    title: "Risk classification",
    description:
      "Classify models as low, medium, or high risk with tiered review and approval requirements based on data sensitivity and usage.",
    icon: ShieldCheck,
  },
  {
    title: "Policy management",
    description:
      "Create and enforce declarative AI policies that block, route, or flag requests based on content and data classification.",
    icon: FileText,
  },
  {
    title: "Approval workflows",
    description:
      "Multi-stage approval workflows for model deployment, policy changes, and exception requests with audit trails.",
    icon: Users,
  },
  {
    title: "Exception tracking",
    description:
      "Document time-bound risk exceptions with review dates, owners, and automatic expiry.",
    icon: AlertTriangle,
  },
  {
    title: "Audit evidence",
    description:
      "Immutable activity logs and compliance evidence collection for internal and external audits.",
    icon: Lock,
  },
];

const METRICS = [
  { label: "Model inventory completeness", value: "94%", tone: "text-emerald-600" },
  { label: "Assigned owners", value: "91%", tone: "text-emerald-600" },
  { label: "Required evaluations completed", value: "88%", tone: "text-blue-600" },
  { label: "Policy violations", value: "3", tone: "text-rose-600" },
  { label: "Open risk exceptions", value: "2", tone: "text-amber-600" },
];

export function AIGovernance() {
  return (
    <div className="min-h-screen bg-background">
      <Nav />
      <main className="relative z-10">
        <Section>
          <Container>
            <SectionHeader
              subtitle="AI governance"
              title="Make every model accountable"
              description={`                Register models and agents, assign owners, classify risk, apply policies,
                manage approvals, track exceptions, collect audit evidence, and retire
                outdated models — from one system of record.
              `.trim()}
            />
            <div className="mt-10 grid grid-cols-2 lg:grid-cols-4 gap-4">
              {METRICS.map((m) => (
                <div
                  key={m.label}
                  className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
                >
                  <div className={`text-2xl font-bold tabular-nums ${m.tone}`}>{m.value}</div>
                  <div className="mt-1 text-xs text-slate-500 leading-tight">{m.label}</div>
                </div>
              ))}
            </div>
          </Container>
        </Section>
        <Section bg="muted">
          <Container>
            <SectionHeader
              subtitle="Capabilities"
              title="Governance built for enterprise AI"
            />
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {CAPABILITIES.map((c) => {
                const Icon: React.ElementType = c.icon;
                return (
                  <Card key={c.title} className="border-slate-200 shadow-sm hover:shadow-md transition-shadow">
                    <CardHeader className="pb-4">
                      <div className="h-9 w-9 rounded-xl bg-sky-50 flex items-center justify-center text-sky-600 mb-3">
                        <Icon className="h-5 w-5" />
                      </div>
                      <CardTitle className="text-base">{c.title}</CardTitle>
                    </CardHeader>
                    <CardContent className="pt-0">
                      <p className="text-sm text-slate-600 leading-relaxed">{c.description}</p>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </Container>
        </Section>
        <Section>
          <Container className="text-center">
            <SectionHeader
              subtitle="Start governing"
              title="Take control of your AI estate"
              description="Register your first model and apply your first policy in minutes."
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

export default AIGovernance;
