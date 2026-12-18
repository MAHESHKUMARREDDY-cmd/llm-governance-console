import React from "react";
import { Link } from "react-router-dom";
import {
  ShieldCheck,
  Lock,
  FileText,
  Users,
  Cloud,
  Terminal,
  Database,
  ShieldAlert,
  KeyRound,
  Monitor,
  RefreshCw,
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
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const FEATURES = [
  { title: "Single sign-on (SSO)", icon: Lock },
  { title: "Multi-factor authentication (MFA)", icon: ShieldCheck },
  { title: "SAML 2.0", icon: FileText },
  { title: "SCIM provisioning", icon: Users },
  { title: "Role-based access (RBAC)", icon: ShieldCheck },
  { title: "Attribute-based access (ABAC)", icon: ShieldCheck },
  { title: "Private networking", icon: Cloud },
  { title: "Encryption at rest & in transit", icon: Lock },
  { title: "Secrets management", icon: KeyRound },
  { title: "API key rotation", icon: RefreshCw },
  { title: "Tenant isolation", icon: Database },
  { title: "Environment separation", icon: Monitor },
  { title: "Immutable audit logs", icon: FileText },
  { title: "IP allowlists", icon: Terminal },
  { title: "Data residency controls", icon: Globe },
];

export function Security() {
  return (
    <div className="min-h-screen bg-background">
      <Nav />
      <main className="relative z-10">
        <Section>
          <Container>
            <SectionHeader
              subtitle="Security & trust"
              title="Build AI controls security teams can trust"
              description={`                SSO, MFA, SAML, SCIM, RBAC, ABAC, private networking, encryption, secrets
                management, API key rotation, tenant isolation, environment separation,
                audit logs, IP allowlists, and data residency controls.
              `.trim()}
            />
            <div className="mt-10 grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
              {FEATURES.map((f) => {
                const Icon: React.ElementType = f.icon;
                return (
                  <Card key={f.title} className="border-slate-200 shadow-sm hover:shadow-md transition-shadow p-5">
                    <div className="h-9 w-9 rounded-lg bg-slate-100 flex items-center justify-center text-slate-600 mb-3">
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="text-sm font-medium text-slate-700">{f.title}</div>
                  </Card>
                );
              })}
            </div>
          </Container>
        </Section>
        <Section bg="muted">
          <Container>
            <SectionHeader
              subtitle="Honest about security"
              title="What our controls do — and don't — guarantee"
              description={`                These controls reduce risk and support compliance programs. They do not
                constitute legal compliance or guarantee absolute security. Customers remain
                responsible for their own regulatory obligations.
              `.trim()}
            />
            <div className="mt-10 grid gap-6 md:grid-cols-2">
              <Card className="border-slate-200 bg-slate-50 p-6 shadow-sm">
                <CardHeader>
                  <CardTitle className="text-base">We provide</CardTitle>
                </CardHeader>
                <CardContent className="pt-0 space-y-3">
                  <ul className="text-sm text-slate-600 space-y-2">
                    <li className="flex items-start gap-2">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-600 mt-[8px] shrink-0" />
                      SSO, MFA, SAML, SCIM identity controls
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-600 mt-[8px] shrink-0" />
                      RBAC and ABAC authorization
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-600 mt-[8px] shrink-0" />
                      Encryption, secrets management, key rotation
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-600 mt-[8px] shrink-0" />
                      Immutable audit logs and IP allowlists
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-600 mt-[8px] shrink-0" />
                      Tenant and environment isolation
                    </li>
                  </ul>
                </CardContent>
              </Card>
              <Card className="border-amber-200 bg-amber-50 p-6 shadow-sm">
                <CardHeader>
                  <CardTitle className="text-base text-amber-900">We do not claim</CardTitle>
                </CardHeader>
                <CardContent className="pt-0 space-y-3">
                  <ul className="text-sm text-amber-800 space-y-2">
                    <li className="flex items-start gap-2">
                      <span className="h-1.5 w-1.5 rounded-full bg-amber-600 mt-[8px] shrink-0" />
                      Automatic legal or regulatory compliance
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="h-1.5 w-1.5 rounded-full bg-amber-600 mt-[8px] shrink-0" />
                      Absolute or bulletproof security
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="h-1.5 w-1.5 rounded-full bg-amber-600 mt-[8px] shrink-0" />
                      Certification without customer audit
                    </li>
                  </ul>
                </CardContent>
              </Card>
            </div>
          </Container>
        </Section>
        <Section>
          <Container className="text-center">
            <SectionHeader
              subtitle="Explore security"
              title="Review our security controls"
              description="See how the control plane protects your AI estate."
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

export default Security;
