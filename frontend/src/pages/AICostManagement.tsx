import React from "react";
import { Link } from "react-router-dom";
import {
  CreditCard,
  BarChart3,
  DollarSign,
  TrendingUp,
  AlertTriangle,
  Database,
  Monitor,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

const STATS = [
  { label: "Monthly AI spend", value: "$12,480", delta: "+4.2%", tone: "text-amber-600", icon: CreditCard },
  { label: "Budget variance", value: "+$840", delta: "7.2% over", tone: "text-rose-600", icon: AlertTriangle },
  { label: "Token usage (30d)", value: "18.4M", delta: "+12%", tone: "text-sky-600", icon: Database },
  { label: "GPU utilization", value: "64%", delta: "-8 pts", tone: "text-emerald-600", icon: Monitor },
];

const BY_MODEL = [
  { model: "nomic-embed-text", cost: "$2,140", share: "17%", tokens: "4.2M" },
  { model: "llama-3.1-8b", cost: "$4,320", share: "35%", tokens: "7.1M" },
  { model: "claude-3-haiku", cost: "$1,890", share: "15%", tokens: "2.9M" },
  { model: "gpt-4-turbo", cost: "$3,110", share: "25%", tokens: "1.8M" },
  { model: "mistral-7b", cost: "$1,020", share: "8%", tokens: "2.4M" },
];

const BY_TEAM = [
  { team: "ML Engineering", cost: "$5,420", share: "43%" },
  { team: "Platform", cost: "$3,110", share: "25%" },
  { team: "Security", cost: "$1,890", share: "15%" },
  { team: "Data Science", cost: "$2,060", share: "17%" },
];

export function AICostManagement() {
  return (
    <div className="min-h-screen bg-slate-50">
      <div className="border-b border-slate-200 bg-white">
        <div className="container-main px-3 py-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-slate-900">AI cost management</h1>
              <p className="text-sm text-slate-500">
                Attribute spend by model, team, and application; track budgets, forecast
                cost, and detect anomalies.
              </p>
            </div>
            <Button asChild className="px-4 py-2 text-sm">
              <Link to="/">Export CSV <DollarSign className="ml-2 h-4 w-4" /></Link>
            </Button>
          </div>
        </div>
      </div>

      <div className="container-main px-3 py-6 sm:px-6 lg:px-8">
        <div className="grid gap-4 mb-6 sm:grid-cols-2 lg:grid-cols-4">
          {STATS.map((s) => {
            const Icon: React.ElementType = s.icon;
            return (
              <Card key={s.label} className="border-slate-200 shadow-sm p-5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-slate-500 uppercase font-semibold">{s.label}</p>
                    <p className={`text-2xl font-bold text-slate-900 tabular-nums ${s.tone}`}>{s.value}</p>
                    <p className={`text-[10px] font-semibold ${s.delta.startsWith("+") ? "text-rose-600" : "text-emerald-600"}`}>
                      {s.delta}
                    </p>
                  </div>
                  <div className="h-9 w-9 rounded-lg bg-slate-100 flex items-center justify-center text-slate-400">
                    <Icon className="h-5 w-5" />
                  </div>
                </div>
              </Card>
            );
          })}
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="border-slate-200 shadow-sm">
            <CardHeader className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <CardTitle className="text-sm">Cost by model</CardTitle>
              <Link to="/" className="text-xs font-semibold text-sky-700 hover:underline">
                View all
              </Link>
            </CardHeader>
            <CardContent className="p-4">
              <div className="space-y-3">
                {BY_MODEL.map((m) => (
                  <div key={m.model} className="flex items-center justify-between py-2">
                    <div className="flex items-center gap-2">
                      <div className="h-6 w-6 shrink-0 rounded-lg border border-slate-200 bg-white flex items-center justify-center">
                        <ChipIcon className="h-3 w-3 text-slate-500" />
                      </div>
                      <span className="text-sm text-slate-900 font-medium">{m.model}</span>
                    </div>
                    <div className="flex items-end gap-2 text-right">
                      <span className="font-mono text-xs font-bold text-slate-900">{m.cost}</span>
                      <span className="text-[10px] text-slate-500">{m.share}</span>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card className="border-slate-200 shadow-sm">
            <CardHeader className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <CardTitle className="text-sm">Cost by team</CardTitle>
              <Link to="/" className="text-xs font-semibold text-sky-700 hover:underline">
                View all
              </Link>
            </CardHeader>
            <CardContent className="p-4">
              <div className="space-y-3">
                {BY_TEAM.map((t) => (
                  <div key={t.team} className="flex items-center justify-between py-2">
                    <span className="text-sm text-slate-900 font-medium">{t.team}</span>
                    <div className="flex items-end gap-2 text-right">
                      <span className="font-mono text-xs font-bold text-slate-900">{t.cost}</span>
                      <span className="text-[10px] text-slate-500">{t.share}</span>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="mt-6 rounded-xl border border-slate-200 bg-white shadow-sm p-1">
          <div className="px-6 py-4 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">Monthly spend forecast</h3>
            <p className="text-xs text-slate-500 mt-1">Sample data — projected vs. budget</p>
          </div>
          <div className="p-6">
            <div className="grid grid-cols-6 gap-2 h-40 items-end pt-4">
              {[5200, 5900, 6100, 7400, 8100, 9200].map((v, i) => (
                <div key={i} className="flex flex-col items-center gap-1">
                  <div
                    className="w-full bg-amber-500 rounded-t-sm transition-all hover:bg-amber-600"
                    style={{ height: `${(v / 9200) * 100}%` }}
                  />
                  <span className="text-[10px] text-slate-500 font-medium">${(v / 1000).toFixed(1)}K</span>
                </div>
              ))}
            </div>
            <div className="flex items-center justify-between mt-4 px-2 text-xs text-slate-500">
              {["Jan", "Feb", "Mar", "Apr", "May", "Jun"].map((m) => (
                <span key={m} className="text-center w-full">{m}</span>
              ))}
            </div>
            <p className="mt-4 text-xs text-slate-500">
              Amber bars = projected spend (sample data). Budget threshold line appears in
              the full product.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default AICostManagement;

const ChipIcon = ({ className }: { className: string }) => (
  <svg className={className} xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
  </svg>
);
