import React from "react";
import { Link } from "react-router-dom";
import {
  DollarSign,
  Users,
  Cloud,
  ShieldCheck,
  BarChart3,
  Lock,
  Rocket,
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

const PLANS = [
  {
    name: "Starter",
    price: "$0",
    period: "/mo",
    description: "For individuals and small teams getting started.",
    features: [
      "Up to 3 models",
      "1 environment",
      "Basic observability",
      "Community support",
    ],
    highlight: false,
    cta: "Start free",
    ctaVariant: "default",
  },
  {
    name: "Team",
    price: "$499",
    period: "/mo",
    description: "For growing teams managing production AI.",
    features: [
      "Up to 25 models",
      "3 environments",
      "Policy enforcement",
      "Evaluations & regression testing",
      "Cost attribution",
      "Email support",
    ],
    highlight: true,
    cta: "Start free trial",
    ctaVariant: "default",
  },
  {
    name: "Enterprise",
    price: "Contact us",
    period: "",
    description: "For large organizations with compliance requirements.",
    features: [
      "Unlimited models",
      "Unlimited environments",
      "SSO, SAML, SCIM, RBAC/ABAC",
      "Private & air-gapped deployment",
      "Audit logs & compliance evidence",
      "AI FinOps & chargeback",
      "Dedicated support & SLA",
    ],
    highlight: false,
    cta: "Contact sales",
    ctaVariant: "outline",
  },
];

const FAQ = [
  {
    q: "Is there a free trial?",
    a: "Yes. The Starter plan is free forever, and Team includes a 14-day free trial.",
  },
  {
    q: "Can I deploy air-gapped?",
    a: "Yes. Enterprise supports fully disconnected, air-gapped environments with local model serving.",
  },
  {
    q: "How is data handled?",
    a: "The control plane is private-first. Your model data and telemetry stay within your environments; we do not train on your data.",
  },
  {
    q: "What support is included?",
    a: "Starter includes community support. Team includes email support. Enterprise includes dedicated support with an SLA.",
  },
];

export function Pricing() {
  return (
    <div className="min-h-screen bg-background">
      <Nav />
      <main className="relative z-10">
        <Section>
          <Container>
            <SectionHeader
              subtitle="Pricing"
              title="Simple, transparent pricing"
              description="Choose the plan that fits your team. All plans include access to the full control plane."
            />
            <div className="mt-12 grid gap-8 lg:grid-cols-3">
              {PLANS.map((plan) => (
                <Card
                  key={plan.name}
                  className={cn(
                    "border-slate-200 shadow-sm hover:shadow-lg transition-shadow flex flex-col",
                    plan.highlight
                      ? "border-sky-700 bg-sky-50/30 ring-1 ring-sky-700/20"
                      : "",
                  )}
                >
                  <CardHeader className="pb-4">
                    {plan.highlight && (
                      <div className="mb-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-sky-700 text-white uppercase tracking-wider">
                        Most popular
                      </div>
                    )}
                    <div className="flex items-baseline gap-1">
                      <span className="text-3xl font-bold text-slate-900">{plan.price}</span>
                      <span className="text-sm font-medium text-slate-500">{plan.period}</span>
                    </div>
                    <CardTitle className="mt-2 text-base">{plan.name}</CardTitle>
                    <p className="text-sm text-slate-600">{plan.description}</p>
                  </CardHeader>
                  <CardContent className="flex-1">
                    <ul className="space-y-3 text-sm text-slate-600">
                      {plan.features.map((f) => (
                        <li key={f} className="flex items-start gap-2">
                          <span className="h-1.5 w-1.5 rounded-full bg-sky-600 mt-[9px] shrink-0" />
                          {f}
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                  <CardContent className="border-t border-slate-200/50 pt-5">
                    <Button
                      size="lg"
                      variant={plan.ctaVariant}
                      className="w-full py-3"
                      asChild
                    >
                      <Link to={plan.highlight ? "/start-free" : plan.name === "Enterprise" ? "/contact-sales" : "/start-free"}>
                        {plan.cta}
                      </Link>
                    </Button>
                  </CardContent>
                </Card>
              ))}
            </div>
          </Container>
        </Section>
        <Section bg="muted">
          <Container>
            <SectionHeader
              subtitle="Frequently asked questions"
              title="Pricing questions"
            />
            <div className="mt-10 space-y-3">
              {FAQ.map((item) => (
                <Card key={item.q} className="border-slate-200 shadow-sm p-5">
                  <div className="text-sm font-medium text-slate-900">{item.q}</div>
                  <p className="text-sm text-slate-600 mt-2">{item.a}</p>
                </Card>
              ))}
            </div>
          </Container>
        </Section>
        <Section>
          <Container className="text-center">
            <SectionHeader
              subtitle="Get started"
              title="Ready to govern your AI estate?"
              description="Start free or talk to our team about your requirements."
            />
            <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4">
              <Button size="lg" className="px-8 py-3" asChild>
                <Link to="/start-free">Start free</Link>
              </Button>
              <Button size="lg" variant="outline" className="px-8 py-3" asChild>
                <Link to="/contact-sales">Contact sales</Link>
              </Button>
            </div>
          </Container>
        </Section>
      </main>
      <Footer />
    </div>
  );
}

export default Pricing;
