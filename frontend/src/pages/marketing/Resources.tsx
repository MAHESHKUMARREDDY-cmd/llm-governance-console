import React from "react";
import { Link } from "react-router-dom";
import {
  BookOpen,
  FileText,
  Play,
  ShieldCheck,
  Globe,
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

const RESOURCES = [
  {
    title: "Documentation",
    desc: "Setup, configuration, and API reference for the control plane.",
    icon: BookOpen,
    href: "/docs",
  },
  {
    title: "API reference",
    desc: "REST API reference for models, policies, evaluations, and cost.",
    icon: FileText,
    href: "/api/docs",
  },
  {
    title: "Deployment guide",
    desc: "Step-by-step instructions for cloud, Kubernetes, and air-gapped deployments.",
    icon: Play,
    href: "/docs/deployment",
  },
  {
    title: "Security & compliance",
    desc: "Security controls, audit logging, and compliance guidance.",
    icon: ShieldCheck,
    href: "/docs/security",
  },
  {
    title: "Changelog",
    desc: "Recent releases and platform updates.",
    icon: FileText,
    href: "/changelog",
  },
  {
    title: "Support",
    desc: "Technical support and contact options for customers.",
    icon: Globe,
    href: "/support",
  },
];

export function Resources() {
  return (
    <div className="min-h-screen bg-background">
      <Nav />
      <main className="relative z-10">
        <Section>
          <Container>
            <SectionHeader
              subtitle="Resources"
              title="Learn, deploy, and operate"
              description="Documentation, guides, and reference materials for platform teams."
            />
            <div className="mt-10 grid gap-4 md:grid-cols-3 lg:grid-cols-4">
              {RESOURCES.map((r) => {
                const Icon: React.ElementType = r.icon;
                return (
                  <Card
                    key={r.title}
                    className="border-slate-200 shadow-sm hover:shadow-md transition-shadow p-6 group"
                  >
                    <div className="h-9 w-9 rounded-lg bg-sky-50 flex items-center justify-center text-sky-600 mb-4 group-hover:bg-sky-100 group-hover:text-sky-700 transition-colors">
                      <Icon className="h-5 w-5" />
                    </div>
                    <CardTitle className="text-base mb-2">{r.title}</CardTitle>
                    <p className="text-sm text-slate-600 leading-relaxed">{r.desc}</p>
                    <Link
                      to={r.href}
                      className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:underline"
                    >
                      Open resource <span aria-hidden="true">→</span>
                    </Link>
                  </Card>
                );
              })}
            </div>
          </Container>
        </Section>
        <Section bg="muted">
          <Container className="text-center">
            <SectionHeader
              subtitle="Need help?"
              title="Talk to our team"
              description="Questions about deployment, security, or pricing? We're here to help."
            />
            <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4">
              <Button size="lg" className="px-8 py-3" asChild>
                <Link to="/contact-sales">Contact sales</Link>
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

export default Resources;
