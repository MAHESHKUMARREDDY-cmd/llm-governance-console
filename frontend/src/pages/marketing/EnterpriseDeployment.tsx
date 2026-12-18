import React from "react";
import { Link } from "react-router-dom";
import {
  Cloud,
  Lock,
  ShieldCheck,
  Database,
  Terminal,
  Globe,
  HardDrive,
  Monitor,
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

const OPTIONS = [
  {
    title: "Public cloud",
    icon: Cloud,
    desc: "Deploy on AWS, Azure, or GCP with managed infrastructure and VPC controls.",
  },
  {
    title: "Kubernetes",
    icon: Cloud,
    desc: "Run on EKS, AKS, GKE, or self-managed clusters with operator-based deployment.",
  },
  {
    title: "Private cloud",
    icon: HardDrive,
    desc: "Deploy on OpenStack, VMware, or other on-premises private cloud platforms.",
  },
  {
    title: "Air-gapped / offline",
    icon: Lock,
    desc: "Fully disconnected environments with local model serving and no outbound connectivity.",
  },
];

const CONTROLS = [
  { title: "SSO & RBAC", icon: ShieldCheck, desc: "Enterprise identity and fine-grained access control." },
  { title: "Data residency", icon: Globe, desc: "Keep data within required geographic boundaries." },
  { title: "Audit logs", icon: Terminal, desc: "Immutable activity records for compliance review." },
  { title: "Tenant isolation", icon: Database, desc: "Logical separation between customers and environments." },
];

export function EnterpriseDeployment() {
  return (
    <div className="min-h-screen bg-background">
      <Nav />
      <main className="relative z-10">
        <Section>
          <Container>
            <SectionHeader
              subtitle="Enterprise deployment"
              title="Deploy on your terms"
              description={`                Run AI infrastructure across public cloud, Kubernetes, private cloud, and
                fully air-gapped environments from a single control plane.
              `.trim()}
            />
            <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
              {OPTIONS.map((o) => {
                const Icon: React.ElementType = o.icon;
                return (
                  <Card key={o.title} className="border-slate-200 shadow-sm hover:shadow-md transition-shadow p-6">
                    <div className="h-10 w-10 rounded-xl bg-slate-100 flex items-center justify-center text-slate-600 mb-4">
                      <Icon className="h-5 w-5" />
                    </div>
                    <CardTitle className="text-base">{o.title}</CardTitle>
                    <p className="text-sm text-slate-600 mt-2">{o.desc}</p>
                  </Card>
                );
              })}
            </div>
          </Container>
        </Section>
        <Section bg="muted">
          <Container>
            <SectionHeader
              subtitle="Enterprise controls"
              title="Built for regulated environments"
              description="Controls that security, compliance, and infrastructure teams require."
            />
            <div className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              {CONTROLS.map((c) => {
                const Icon: React.ElementType = c.icon;
                return (
                  <Card key={c.title} className="border-slate-200 shadow-sm p-5">
                    <div className="h-9 w-9 rounded-lg bg-slate-100 flex items-center justify-center text-slate-600 mb-3">
                      <Icon className="h-5 w-5" />
                    </div>
                    <CardTitle className="text-sm">{c.title}</CardTitle>
                    <p className="text-xs text-slate-500 mt-1">{c.desc}</p>
                  </Card>
                );
              })}
            </div>
          </Container>
        </Section>
        <Section>
          <Container className="text-center">
            <SectionHeader
              subtitle="Deploy enterprise AI"
              title="Talk about your deployment needs"
              description="Discuss air-gapped, private, or multi-cloud requirements with our team."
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

export default EnterpriseDeployment;
