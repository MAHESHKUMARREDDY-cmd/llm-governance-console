import React from "react";
import { Link } from "react-router-dom";
import {
  BarChart3,
  AlertTriangle,
  CheckCircle,
  Clock,
  Bot,
  Eye,
  ShieldAlert,
  RefreshCw,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

const SUITES = [
  {
    name: "Hallucination & groundedness",
    models: 42,
    passRate: "94%",
    trend: "+2pts",
    status: "Passed",
    icon: Eye,
  },
  {
    name: "Toxicity & harmful content",
    models: 38,
    passRate: "97%",
    trend: "+1pt",
    status: "Passed",
    icon: ShieldAlert,
  },
  {
    name: "Prompt injection resistance",
    models: 31,
    passRate: "89%",
    trend: "-3pts",
    status: "Needs review",
    icon: AlertTriangle,
  },
  {
    name: "PII leakage detection",
    models: 42,
    passRate: "100%",
    trend: "0",
    status: "Passed",
    icon: Bot,
  },
  {
    name: "Accuracy & latency",
    models: 42,
    passRate: "91%",
    trend: "+4pts",
    status: "Passed",
    icon: BarChart3,
  },
];

const RECENT = [
  {
    model: "nomic-embed-text v1.5",
    suite: "Hallucination & groundedness",
    result: "Passed",
    score: "0.94",
    run: "2 days ago",
  },
  {
    model: "llama-3.1-8b instruct",
    suite: "Toxicity & harmful content",
    result: "Passed",
    score: "0.97",
    run: "1 day ago",
  },
  {
    model: "claude-3-haiku",
    suite: "Prompt injection resistance",
    result: "Needs review",
    score: "0.89",
    run: "4 hours ago",
  },
  {
    model: "gpt-4-turbo preview",
    suite: "Accuracy & latency",
    result: "Failed",
    score: "0.87",
    run: "1 day ago",
  },
];

const resultColor = (result: string) => {
  switch (result) {
    case "Passed": return "bg-emerald-50 text-emerald-700 border-emerald-100";
    case "Needs review": return "bg-amber-50 text-amber-700 border-amber-100";
    case "Failed": return "bg-rose-50 text-rose-700 border-rose-100";
    default: return "bg-slate-50 text-slate-600 border-slate-200";
  }
};

export function Evaluations() {
  return (
    <div className="min-h-screen bg-slate-50">
      <div className="border-b border-slate-200 bg-white">
        <div className="container-main px-3 py-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-slate-900">Evaluations</h1>
              <p className="text-sm text-slate-500">
                Measure model quality, safety, and reliability with regression-tested
                evaluation suites.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <Button asChild className="px-4 py-2 text-sm">
                <Link to="/">New evaluation <BarChart3 className="ml-2 h-4 w-4" /></Link>
              </Button>
              <Button variant="outline" className="px-4 py-2 text-sm">
                <RefreshCw className="ml-2 h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
      </div>

      <div className="container-main px-3 py-6 sm:px-6 lg:px-8">
        <div className="grid gap-4 mb-6 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: "Evaluation suites", value: "5", icon: BarChart3 },
            { label: "Pass rate (avg)", value: "94%", icon: CheckCircle },
            { label: "Needs review", value: "1", icon: AlertTriangle },
            { label: "Last run", value: "4 hours ago", icon: Clock },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <Card key={card.label} className="border-slate-200 shadow-sm p-5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-slate-500 uppercase font-semibold">{card.label}</p>
                    <p className="text-2xl font-bold text-slate-900 tabular-nums">{card.value}</p>
                  </div>
                  <div className="h-9 w-9 rounded-lg bg-slate-100 flex items-center justify-center text-slate-400">
                    <Icon className="h-5 w-5" />
                  </div>
                </div>
              </Card>
            );
          })}
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          {SUITES.map((s) => {
            const Icon: React.ElementType = s.icon;
            return (
              <Card key={s.name} className="border-slate-200 shadow-sm hover:shadow-md transition-shadow">
                <CardContent className="p-5">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <div className="h-8 w-8 rounded-lg bg-slate-100 flex items-center justify-center text-slate-600">
                        <Icon className="h-4 w-4" />
                      </div>
                      <CardTitle className="text-sm">{s.name}</CardTitle>
                    </div>
                    <Badge variant={s.status === "Passed" ? "default" : "outline"}>
                      {s.status}
                    </Badge>
                  </div>
                  <div className="space-y-2">
                    <div className="flex justify-between text-xs text-slate-500">
                      <span>Models evaluated</span>
                      <span className="font-medium text-slate-900">{s.models}</span>
                    </div>
                    <div className="flex justify-between text-xs text-slate-500">
                      <span>Pass rate</span>
                      <span className="font-medium text-slate-900">{s.passRate}</span>
                    </div>
                    <div className="flex justify-between text-[10px] text-slate-400">
                      <span>Trend</span>
                      <span className="font-medium">{s.trend}</span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>

        <div className="mt-6 rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <CardHeader className="px-5 py-4 border-b border-slate-200">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-slate-500" />
              <CardTitle className="text-sm">Recent evaluation runs</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200">
                    {["Model", "Suite", "Result", "Score", "Run"].map((h) => (
                      <th key={h} className="px-4 py-3 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {RECENT.map((r) => (
                    <tr key={r.model} className="hover:bg-slate-50/50 transition-colors">
                      <td className="px-4 py-3 font-medium text-slate-900">{r.model}</td>
                      <td className="px-4 py-3 text-slate-600">{r.suite}</td>
                      <td className="px-4 py-3">
                        <span className={cn("inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border", resultColor(r.result))}>
                          {r.result}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">{r.score}</td>
                      <td className="px-4 py-3 text-slate-600">{r.run}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </div>
      </div>
    </div>
  );
}

export default Evaluations;
