import React, { useState } from "react";
import { Link } from "react-router-dom";
import {
  Mail,
  Building2,
  Calendar,
  ChevronRight,
  AlertCircle,
  CheckCircle,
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

export function RequestDemo() {
  const [submitted, setSubmitted] = useState(false);
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    company: "",
    role: "",
    useCase: "",
    message: "",
  });

  const handleChange = (key: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setFormData((prev) => ({ ...prev, [key]: e.target.value }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
  };

  if (submitted) {
    return (
      <div className="min-h-screen bg-background">
        <Nav />
        <main className="relative z-10">
          <Section>
            <Container className="text-center py-24">
              <div className="mx-auto max-w-md">
                <div className="h-16 w-16 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-600 mb-6">
                  <CheckCircle className="h-8 w-8" />
                </div>
                <h1 className="text-3xl font-bold text-slate-900 mb-4">Demo requested</h1>
                <p className="text-slate-600 mb-8">
                  Thank you. An AI infrastructure specialist will reach out within one
                  business day to schedule your demo.
                </p>
                <Button asChild className="px-8 py-3">
                  <Link to="/">Return to homepage</Link>
                </Button>
              </div>
            </Container>
          </Section>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Nav />
      <main className="relative z-10">
        <Section>
          <Container>
            <div className="max-w-3xl mx-auto">
              <SectionHeader
                subtitle="Request a demo"
                title="See the control plane in action"
                description={`                  A specialist will walk you through deployment, governance, observability,
                  and FinOps for your specific environment.
                `.trim()}
              />
              <div className="mt-12 grid gap-8 lg:grid-cols-2">
                <form onSubmit={handleSubmit} className="space-y-6">
                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="name">Full name</Label>
                      <Input
                        id="name"
                        placeholder="Jane Doe"
                        value={formData.name}
                        onChange={handleChange("name")}
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="email">Work email</Label>
                      <Input
                        id="email"
                        type="email"
                        placeholder="jane@company.com"
                        value={formData.email}
                        onChange={handleChange("email")}
                        required
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="company">Company</Label>
                    <Input
                      id="company"
                      placeholder="Acme Corporation"
                      value={formData.company}
                      onChange={handleChange("company")}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="role">Role</Label>
                    <Input
                      id="role"
                      placeholder="Platform engineer"
                      value={formData.role}
                      onChange={handleChange("role")}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="useCase">Primary use case</Label>
                    <Input
                      id="useCase"
                      placeholder="e.g. LLM observability, AI cost control, air-gapped deployment"
                      value={formData.useCase}
                      onChange={handleChange("useCase")}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="message">Additional details</Label>
                    <textarea
                      id="message"
                      placeholder="Tell us about your environment and goals"
                      rows={4}
                      className="input"
                      value={formData.message}
                      onChange={handleChange("message")}
                    />
                  </div>
                  <Button type="submit" className="w-full py-3 text-base font-semibold">
                    Request demo
                  </Button>
                  <p className="text-xs text-slate-500">
                    By requesting a demo, you agree to our terms and privacy policy.
                  </p>
                </form>
                <Card className="border-slate-200 shadow-sm p-6">
                  <CardHeader>
                    <CardTitle className="text-base">What to expect</CardTitle>
                  </CardHeader>
                  <CardContent className="pt-0 space-y-5">
                    {[
                      {
                        title: "30-minute live walkthrough",
                        desc: "A platform specialist demonstrates deployment, governance, and cost controls.",
                      },
                      {
                        title: "Tailored to your environment",
                        desc: "We focus on your stack — cloud, Kubernetes, private, or air-gapped.",
                      },
                      {
                        title: "No sales pressure",
                        desc: "An honest conversation about fit, not a scripted pitch.",
                      },
                    ].map((f) => (
                      <div key={f.title} className="flex items-start gap-3">
                        <div className="h-2.5 w-2.5 rounded-full bg-sky-600 mt-[9px] shrink-0" />
                        <div>
                          <div className="text-sm font-medium text-slate-900">{f.title}</div>
                          <div className="text-xs text-slate-500">{f.desc}</div>
                        </div>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              </div>
            </div>
          </Container>
        </Section>
        <Section bg="muted">
          <Container className="text-center py-16">
            <SectionHeader
              subtitle="Prefer self-serve?"
              title="Start free"
              description="Create an organization and begin governing your AI estate immediately."
            />
            <div className="mt-8 flex justify-center">
              <Button size="lg" className="px-8 py-3" asChild>
                <Link to="/start-free">Start free →</Link>
              </Button>
            </div>
          </Container>
        </Section>
      </main>
      <Footer />
    </div>
  );
}

export default RequestDemo;
