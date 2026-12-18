import React from "react";
import { Link } from "react-router-dom";
import {
  CreditCard,
  BarChart3,
  Users,
  Cloud,
  TrendingUp,
  AlertTriangle,
  Database,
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
import { cn } from "@/lib/utils";

const STATS = [
  { label: "Monthly AI spend", value: "$12,480", delta: "+4.2%", tone: "text-amber-600", icon: CreditCard },
  { label: "Budget variance", value: "+$840", delta: "7.2% over", tone: "text-rose-600", icon: AlertTriangle },
  { label: "Token usage (30d)", value: "18.4M", delta: "+12%", tone: "text-sky-600", icon: Database },
  { label: "GPU utilization", value: "64%", delta: "-8 pts", tone: "text-emerald-600", icon: Monitor },
];

const ATTRIBUTION = [
  { title: "Cost by model", desc: "Break down spend by model, version, and provider." },
  { title: "Cost by team", desc: "Attribute spend to the teams and applications driving it." },
  { title: "Cost by environment", desc: "Compare production, staging, and development spend." },
  { title: "Token usage", desc: "Track input and output token consumption in detail." },
  { title: "GPU utilization", desc: "Monitor GPU/VRAM saturation across your inference fleet." },
  { title: "Budget variance", desc: "Compare actual spend against approved budgets." },
  { title: "Monthly forecast", desc: "Project spend based on current usage trends." },
  { title: "Cost anomaly alerts", desc: "Detect unexpected spend spikes and investigate." },
  { title: "Chargeback & showback", desc: "Allocate AI costs to business units transparently." },
];

export function AIFinOps() {
  return (
    <div className="min-h-screen bg-background">
      <Nav />
      <main className="relative z-10">
        <Section>
          <Container>
            <SectionHeader
              subtitle="AI FinOps"
              title="Turn AI usage into measurable cost control"
              description={`                Attribute spend by model, team, application, environment, and provider.
                Track token usage, GPU utilization, budget variance, monthly forecast, and
                cost anomaly alerts with chargeback and showback.
              `.trim()}
            />
            <div className="mt-10 grid grid-cols-2 lg:grid-cols-4 gap-4">
              {STATS.map((s) => {
                const Icon: React.ElementType = s.icon;
                return (
                  <div key={s.label} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                    <div className={`text-2xl font-bold tabular-nums ${s.tone}`}>{s.value}</div>
                    <div className="mt-1 text-xs text-slate-500">{s.label}</div>
                    <div className="mt-0.5 text-[10px] font-semibold {s.delta.startsWith('+') ? 'text-rose-600' : 'text-emerald-600'}">
                      {s.delta}
                    </div>
                  </div>
                );
              })}
            </div>
          </Container>
        </Section>
        <Section bg="muted">
          <Container>
            <SectionHeader
              subtitle="Capabilities"
              title="Where every AI dollar goes"
            />
            <div className="grid gap-4 md:grid-cols-3 lg:grid-cols-4">
              {ATTRIBUTION.map((a) => {
                const Icon: React.ElementType = CreditCard;
                return (
                  <Card key={a.title} className="border-slate-200 shadow-sm hover:shadow-md transition-shadow p-5">
                    <div className="h-9 w-9 rounded-lg bg-amber-50 flex items-center justify-center text-amber-600 mb-3">
                      <Icon className="h-5 w-5" />
                    </div>
                    <CardTitle className="text-sm">{a.title}</CardTitle>
                    <p className="text-xs text-slate-500 mt-1">{a.desc}</p>
                  </Card>
                );
              })}
            </div>
          </Container>
        </Section>
        <Section>
          <Container>
            <SectionHeader
              subtitle="Spend analysis"
              title="Spend vs. budget vs. forecast"
              description="Sample data for the last six months."
            />
            <Card className="border-slate-200 shadow-sm">
              <CardContent className="p-0">
                <div className="px-6 py-4 border-b border-slate-200">
                  <h3 className="text-sm font-semibold text-slate-900">Monthly AI spend</h3>
                  <p className="text-xs text-slate-500 mt-1">Sample data</p>
                </div>
                <div className="p-6">
                  <div className="grid grid-cols-6 gap-2 h-48 items-end pt-4">
                    {[4800, 5200, 6100, 5900, 7400, 8100].map((v, i) => (
                      <div key={i} className="flex flex-col items-center gap-1">
                        <div
                          className="w-full bg-sky-600 rounded-t-sm transition-all hover:bg-sky-700"
                          style={{ height: `${(v / 8100) * 100}%` }}
                        />
                        <span className="text-[10px] text-slate-500 font-medium">
                          ${(v / 1000).toFixed(1)}K
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="flex items-center justify-between mt-4 px-2 text-xs text-slate-500">
                    {["Jan", "Feb", "Mar", "Apr", "May", "Jun"].map((m) => (
                      <span key={m} className="text-center w-full">{m}</span>
                    ))}
                  </div>
                  <p className="mt-4 text-xs text-slate-500">
                    Bars show monthly AI spend (sample data). Budget line and forecast
                    shading appear in the full product.
                  </p>
                </div>
              </CardContent>
            </Card>
          </Container>
        </Section>
        <Section bg="muted">
          <Container className="text-center">
            <SectionHeader
              subtitle="Start saving"
              title="Explore AI cost management"
              description="Bring your AI spend under control with clear attribution and budgets."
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

export default AIFinOps;
