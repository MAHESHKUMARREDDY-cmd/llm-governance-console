import React from "react";
import { Link } from "react-router-dom";
import {
  Zap,
  Cloud,
  Database,
  Terminal,
  Lock,
  Globe,
  RefreshCw,
  Settings,
  AlertTriangle,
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

const INTEGRATIONS = [
  { name: "Ollama", category: "Local model serving", icon: Cloud },
  { name: "Kubernetes", category: "Container orchestration", icon: Cloud },
  { name: "AWS", category: "Public cloud", icon: Globe },
  { name: "Azure", category: "Public cloud", icon: Globe },
  { name: "GCP", category: "Public cloud", icon: Globe },
  { name: "OpenAI", category: "Model API", icon: Zap },
  { name: "Anthropic", category: "Model API", icon: Zap },
  { name: "MCP servers", category: "Model context protocol", icon: RefreshCw },
  { name: "Prometheus", category: "Metrics & monitoring", icon: Database },
  { name: "Grafana", category: "Dashboards", icon: Database },
  { name: "Slack", category: "Alerts & notifications", icon: Terminal },
  { name: "PagerDuty", category: "Incident response", icon: AlertTriangle },
  { name: "SAML / SSO", category: "Identity", icon: Lock },
  { name: "SCIM", category: "User provisioning", icon: Settings },
];

export function Integrations() {
  return (
    <div className="min-h-screen bg-background">
      <Nav />
      <main className="relative z-10">
        <Section>
          <Container>
            <SectionHeader
              subtitle="Integrations"
              title="Connect your AI infrastructure"
              description={`                Integrate with the tools and platforms you already use to govern models,
                agents, deployments, and cost across your estate.
              `.trim()}
            />
            <div className="mt-10 grid gap-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8">
              {INTEGRATIONS.map((int) => {
                const Icon: React.ElementType = int.icon;
                return (
                  <Card
                    key={int.name}
                    className="border-slate-200 shadow-sm hover:shadow-sm p-4 text-center transition-shadow group"
                  >
                    <div className="h-9 w-9 rounded-lg bg-slate-100 flex items-center justify-center text-slate-600 mx-auto mb-3 group-hover:bg-sky-50 group-hover:text-sky-600 transition-colors">
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="text-xs font-medium text-slate-900 leading-tight">{int.name}</div>
                    <div className="text-[10px] text-slate-500 mt-1">{int.category}</div>
                  </Card>
                );
              })}
            </div>
          </Container>
        </Section>
        <Section bg="muted">
          <Container>
            <SectionHeader
              subtitle="How integrations work"
              title="Connect once, govern everywhere"
              description={`                Add an integration to discover models, ingest telemetry, enforce policies,
                and attribute cost — without rebuilding your stack.
              `.trim()}
            />
            <div className="mt-10 grid gap-6 md:grid-cols-3">
              {[
                {
                  title: "Discover models",
                  desc: "Auto-detect models and agents across connected environments.",
                },
                {
                  title: "Ingest telemetry",
                  desc: "Pull metrics, logs, and traces from your existing observability stack.",
                },
                {
                  title: "Enforce & attribute",
                  desc: "Apply policies and attribute spend across all integrations.",
                },
              ].map((c) => (
                <Card key={c.title} className="border-slate-200 shadow-sm p-6">
                  <CardTitle className="text-base">{c.title}</CardTitle>
                  <p className="text-sm text-slate-600 mt-2">{c.desc}</p>
                </Card>
              ))}
            </div>
          </Container>
        </Section>
        <Section>
          <Container className="text-center">
            <SectionHeader
              subtitle="Get connected"
              title="Start integrating your AI estate"
              description="Connect your first integration in minutes."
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

export default Integrations;
