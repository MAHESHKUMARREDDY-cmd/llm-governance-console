import React from "react";
import { Link, useParams } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  CheckCircle,
  Clock,
  Cpu,
  CreditCard,
  ShieldCheck,
  Users,
  ChevronRight,
  Play,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

const MODELS = [
  {
    id: "nomic-embed-text",
    name: "nomic-embed-text",
    provider: "Nomic AI",
    version: "v1.5",
    type: "Embedding",
    environment: "Production",
    owner: "Platform Team",
    risk: "Low",
    status: "Active",
    lastEval: "Passed · 2 days ago",
    cost: "$2,140",
    tokens: "4.2M",
    latency: "82 ms",
    health: "Healthy",
    policyStatus: "Compliant",
    evalsPassed: 14,
    evalsTotal: 15,
  },
  {
    id: "llama-3.1-8b",
    name: "llama-3.1-8b",
    provider: "Meta",
    version: "instruct",
    type: "LLM",
    environment: "Production",
    owner: "ML Engineering",
    risk: "Medium",
    status: "Active",
    lastEval: "Passed · 5 days ago",
    cost: "$4,320",
    tokens: "12.8M",
    latency: "310 ms",
    health: "Healthy",
    policyStatus: "Compliant",
    evalsPassed: 22,
    evalsTotal: 24,
  },
  {
    id: "claude-3-haiku",
    name: "claude-3-haiku",
    provider: "Anthropic",
    version: "20240307",
    type: "LLM",
    environment: "Staging",
    owner: "Security Team",
    risk: "Medium",
    status: "Pending",
    lastEval: "In review · 1 day ago",
    cost: "$1,890",
    tokens: "6.1M",
    latency: "240 ms",
    health: "Degraded",
    policyStatus: "Under review",
    evalsPassed: 9,
    evalsTotal: 12,
  },
  {
    id: "gpt-4-turbo",
    name: "gpt-4-turbo",
    provider: "OpenAI",
    version: "preview",
    type: "LLM",
    environment: "Development",
    owner: "Data Science",
    risk: "High",
    status: "Restricted",
    lastEval: "Failed · 1 day ago",
    cost: "$3,110",
    tokens: "8.4M",
    latency: "420 ms",
    health: "At risk",
    policyStatus: "Non-compliant",
    evalsPassed: 5,
    evalsTotal: 14,
  },
  {
    id: "mistral-7b",
    name: "mistral-7b",
    provider: "Mistral AI",
    version: "v0.3",
    type: "LLM",
    environment: "Production",
    owner: "No owner assigned",
    risk: "Low",
    status: "Active",
    lastEval: "Passed · 10 days ago",
    cost: "$1,020",
    tokens: "2.9M",
    latency: "180 ms",
    health: "Healthy",
    policyStatus: "Compliant",
    evalsPassed: 18,
    evalsTotal: 18,
  },
];

export function ModelDetail() {
  const { id } = useParams<{ id: string }>();
  const model = MODELS.find((m) => m.id === id);

  if (!model) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-xl font-bold text-slate-900">Model not found</h1>
          <p className="text-sm text-slate-500 mt-2">
            The model you requested does not exist.
          </p>
          <Button asChild variant="outline" className="mt-4">
            <Link to="/models-agents">Back to models</Link>
          </Button>
        </div>
      </div>
    );
  }

  const riskColor = (risk: string) => {
    switch (risk) {
      case "Low": return "bg-emerald-50 text-emerald-700 border-emerald-100";
      case "Medium": return "bg-amber-50 text-amber-700 border-amber-100";
      case "High": return "bg-rose-50 text-rose-700 border-rose-100";
      default: return "bg-slate-50 text-slate-600 border-slate-200";
    }
  };

  const statusColor = (status: string) => {
    switch (status) {
      case "Active": return "bg-emerald-50 text-emerald-700 border-emerald-100";
      case "Pending": return "bg-amber-50 text-amber-700 border-amber-100";
      case "Restricted": return "bg-rose-50 text-rose-700 border-rose-100";
      default: return "bg-slate-50 text-slate-600 border-slate-200";
    }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <nav className="border-b border-slate-200 bg-white">
        <div className="container-main px-3 py-4 sm:px-6 lg:px-8">
          <Link
            to="/models-agents"
            className="flex items-center gap-2 text-sm font-semibold text-slate-900"
          >
            <ChevronRight className="h-3.5 w-3.5 transform -rotate-90" /> Models &amp; agents
          </Link>
        </div>
      </nav>

      <div className="container-main px-3 py-6 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">{model.name}</h1>
            <p className="text-sm text-slate-500">
              {model.provider} · {model.version} · {model.type}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant={model.status === "Active" ? "default" : "outline"}>
              {model.status}
            </Badge>
            <Badge
              variant={
                model.risk === "Low"
                  ? "secondary"
                  : model.risk === "Medium"
                  ? "default"
                  : "destructive"
              }
            >
              {model.risk} risk
            </Badge>
          </div>
        </div>

        {/* Summary cards */}
        <div className="grid gap-4 mb-6 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              label: "Health",
              value: model.health,
              tone: model.health === "Healthy" ? "text-emerald-600" : "text-rose-600",
              icon: Activity,
            },
            {
              label: "Monthly cost",
              value: model.cost,
              tone: "text-amber-600",
              icon: CreditCard,
            },
            {
              label: "Token usage (30d)",
              value: model.tokens,
              tone: "text-sky-600",
              icon: Cpu,
            },
            {
              label: "Latency",
              value: model.latency,
              tone: "text-slate-600",
              icon: Clock,
            },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <Card key={card.label} className="border-slate-200 shadow-sm p-5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-slate-500 uppercase font-semibold">
                      {card.label}
                    </p>
                    <p className={`text-2xl font-bold text-slate-900 tabular-nums ${card.tone}`}>
                      {card.value}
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

        <div className="grid gap-6 lg:grid-cols-3">
          {/* Model info card */}
          <Card className="lg:col-span-2 border-slate-200 shadow-sm">
            <CardHeader>
              <CardTitle className="text-sm">Model details</CardTitle>
            </CardHeader>
            <CardContent className="p-5 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1">
                  <p className="text-[10px] font-semibold text-slate-500 uppercase">
                    Provider
                  </p>
                  <p className="text-sm text-slate-900 font-medium">
                    {model.provider}
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="text-[10px] font-semibold text-slate-500 uppercase">
                    Version
                  </p>
                  <p className="text-sm text-slate-900 font-medium font-mono">
                    {model.version}
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="text-[10px] font-semibold text-slate-500 uppercase">
                    Type
                  </p>
                  <p className="text-sm text-slate-900 font-medium">
                    {model.type}
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="text-[10px] font-semibold text-slate-500 uppercase">
                    Environment
                  </p>
                  <span className={cn("inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border", model.environment === "Production" ? "bg-emerald-50 text-emerald-700 border-emerald-100" : "bg-slate-50 text-slate-700 border-slate-200")}>
                    {model.environment}
                  </span>
                </div>
                <div className="space-y-1">
                  <p className="text-[10px] font-semibold text-slate-500 uppercase">
                    Owner
                  </p>
                  <div className="flex items-center gap-2">
                    <Users className="h-3.5 w-3.5 text-slate-400" />
                    <span className="text-sm text-slate-900 font-medium">
                      {model.owner}
                    </span>
                  </div>
                </div>
                <div className="space-y-1">
                  <p className="text-[10px] font-semibold text-slate-500 uppercase">
                    Last evaluation
                  </p>
                  <p className="text-sm text-slate-900 font-medium">
                    {model.lastEval}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Policy card */}
          <Card className="border-slate-200 shadow-sm">
            <CardHeader>
              <CardTitle className="text-sm">Policy &amp; compliance</CardTitle>
            </CardHeader>
            <CardContent className="p-5 space-y-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-slate-400" />
                    <span className="text-sm text-slate-900">Active policy</span>
                  </div>
                  <span className={cn("inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border", model.policyStatus === "Compliant" ? "bg-emerald-50 text-emerald-700 border-emerald-100" : "bg-rose-50 text-rose-700 border-rose-100")}>
                    {model.policyStatus}
                  </span>
                </div>
                <div className="h-1 w-full rounded-full bg-slate-200 overflow-hidden">
                  <div className="h-full bg-emerald-600 w-[100%]" />
                </div>
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>Policy evaluations passed</span>
                  <span className="font-medium text-slate-900">
                    {model.evalsPassed}/{model.evalsTotal}
                  </span>
                </div>
                <div className="h-1 w-full rounded-full bg-slate-200 overflow-hidden">
                  <div className="h-full bg-emerald-600 w-[93%]" />
                </div>
              </div>
              <div className="pt-4 border-t border-slate-200">
                <p className="text-xs text-slate-500">
                  No open policy violations for this model.
                </p>
              </div>
            </CardContent>
          </Card>

          {/* Actions card */}
          <Card className="border-slate-200 shadow-sm">
            <CardHeader>
              <CardTitle className="text-sm">Actions</CardTitle>
            </CardHeader>
            <CardContent className="p-5 space-y-3">
              <Button
                asChild
                className="w-full py-2.5 text-left"
                variant="outline"
              >
                <Link to="/deployments">View deployments <ChevronRight className="ml-auto h-4 w-4" /></Link>
              </Button>
              <Button
                asChild
                className="w-full py-2.5 text-left"
                variant="outline"
              >
                <Link to="/ai-observability">Run evaluation <Play className="ml-auto h-4 w-4" /></Link>
              </Button>
              <Button
                asChild
                className="w-full py-2.5 text-left"
                variant="outline"
              >
                <Link to="/policies">Manage policies <ChevronRight className="ml-auto h-4 w-4" /></Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

export default ModelDetail;
