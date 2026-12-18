import React from "react";
import { Link } from "react-router-dom";
import {
  BarChart3,
  Activity,
  AlertTriangle,
  Bot,
  Eye,
  Clock,
  Terminal,
  Wand2,
  ShieldCheck,
  Lock,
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

const CAPS = [
  {
    title: "Hallucination detection",
    desc: "Measure factual accuracy and detect generated content that deviates from source data.",
    icon: Activity,
  },
  {
    title: "Groundedness scoring",
    desc: "Verify model outputs are supported by provided context and retrieval sources.",
    icon: Eye,
  },
  {
    title: "Toxicity & harmful content testing",
    desc: "Screen outputs for hate speech, harassment, violence, and other harmful content categories.",
    icon: AlertTriangle,
  },
  {
    title: "Prompt injection resistance",
    desc: "Test resilience against adversarial prompts that attempt to bypass system instructions.",
    icon: ShieldCheck,
  },
  {
    title: "PII leakage detection",
    desc: "Detect and alert when models expose personally identifiable information in outputs.",
    icon: Lock,
  },
  {
    title: "Accuracy & latency benchmarks",
    desc: "Benchmark response quality and speed across model versions and providers.",
    icon: Terminal,
  },
  {
    title: "Token usage tracking",
    desc: "Monitor input/output token consumption by model, team, and application.",
    icon: Activity,
  },
  {
    title: "Tool-call reliability",
    desc: "Validate agent tool selection, parameter correctness, and call success rates.",
    icon: Bot,
  },
  {
    title: "Agent task completion",
    desc: "Track end-to-end agent task success, failure, and retry patterns.",
    icon: Wand2,
  },
  {
    title: "Regression testing",
    desc: "Catch quality regressions before new model versions reach production.",
    icon: Clock,
  },
];

const EVAL_ROWS = [
  ["nomic-embed-text v1.5", "0.94", "82 ms", "$0.0002", "98", "Passed"],
  ["llama-3.1-8b instruct", "0.89", "410 ms", "$0.0018", "94", "Passed"],
  ["claude-3-haiku", "0.91", "320 ms", "$0.0025", "96", "In review"],
  ["gpt-4-turbo preview", "0.87", "1.2 s", "$0.0300", "82", "Failed"],
];

export function AIObservability() {
  return (
    <div className="min-h-screen bg-background">
      <Nav />
      <main className="relative z-10">
        <Section>
          <Container>
            <SectionHeader
              subtitle="AI observability & evaluation"
              title="Ship AI with measurable quality"
              description={`                Evaluate hallucination, groundedness, toxicity, prompt-injection resistance,
                PII leakage, accuracy, latency, token usage, tool-call reliability, and agent
                task completion — with regression testing built in.
              `.trim()}
            />
            <div className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {CAPS.map((c) => {
                const Icon: React.ElementType = c.icon;
                return (
                  <Card key={c.title} className="border-slate-200 shadow-sm hover:shadow-md transition-shadow">
                    <CardHeader className="pb-3">
                      <div className="h-8 w-8 rounded-lg bg-sky-50 flex items-center justify-center text-sky-600 mb-2">
                        <Icon className="h-4 w-4" />
                      </div>
                      <CardTitle className="text-sm">{c.title}</CardTitle>
                    </CardHeader>
                    <CardContent className="pt-0">
                      <p className="text-xs text-slate-500 leading-relaxed">{c.desc}</p>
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
              subtitle="Model comparison"
              title="Side-by-side evaluation results"
              description="Sample data showing how models compare across quality, safety, and cost."
            />
            <Card className="border-slate-200 shadow-sm">
              <CardContent className="p-0">
                <div className="overflow-x-auto border-b border-slate-200">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200">
                        {["Model version", "Quality score", "Latency", "Cost per request", "Safety score", "Status"].map((h) => (
                          <th key={h} className="px-4 py-3 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {EVAL_ROWS.map((row, i) => (
                        <tr key={i} className="hover:bg-slate-50/50 transition-colors">
                          <td className="px-4 py-3 font-medium text-slate-900">{row[0]}</td>
                          <td className="px-4 py-3 font-medium text-slate-900">{row[1]}</td>
                          <td className="px-4 py-3 text-slate-600">{row[2]}</td>
                          <td className="px-4 py-3 font-mono text-xs text-slate-600">{row[3]}</td>
                          <td className="px-4 py-3 text-slate-600">{row[4]}</td>
                          <td className="px-4 py-3">
                            <span className={cn(
                              "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border",
                              row[5] === "Passed" ? "bg-emerald-50 text-emerald-700 border-emerald-100" :
                              row[5] === "In review" ? "bg-amber-50 text-amber-700 border-amber-100" :
                                                            "bg-rose-50 text-rose-700 border-rose-100",
                            )}>
                              {row[5]}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </Container>
        </Section>
        <Section>
          <Container className="text-center">
            <SectionHeader
              subtitle="Try evaluations"
              title="View evaluation workflows"
              description="Run your first evaluation suite and compare model versions side by side."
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

export default AIObservability;
