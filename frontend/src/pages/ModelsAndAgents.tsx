import React, { useState } from "react";
import { Link } from "react-router-dom";
import {
  Search,
  Filter,
  Bot,
  Server,
  Cloud,
  Cpu,
  AlertTriangle,
  CheckCircle,
  RefreshCw,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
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
    lastEval: "2 days ago",
    cost: "$2,140",
    evalStatus: "Passed",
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
    lastEval: "5 days ago",
    cost: "$4,320",
    evalStatus: "Passed",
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
    lastEval: "In progress",
    cost: "$1,890",
    evalStatus: "In review",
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
    lastEval: "1 day ago",
    cost: "$3,110",
    evalStatus: "Failed",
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
    lastEval: "10 days ago",
    cost: "$1,020",
    evalStatus: "Passed",
  },
];

const AGENTS = [
  {
    name: "Document QA Agent",
    type: "RAG",
    model: "llama-3.1-8b",
    environment: "Production",
    owner: "Support Team",
    status: "Active",
    tasks: "1,240",
    success: "94%",
  },
  {
    name: "Code Review Agent",
    type: "Automation",
    model: "gpt-4-turbo",
    environment: "Staging",
    owner: "Engineering",
    status: "Testing",
    tasks: "86",
    success: "88%",
  },
];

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
    case "Testing": return "bg-slate-50 text-slate-600 border-slate-200";
    default: return "bg-slate-50 text-slate-600 border-slate-200";
  }
};

export function ModelsAndAgents() {
  const [query, setQuery] = useState("");
  const [envFilter, setEnvFilter] = useState("all");

  const filtered = MODELS.filter((m) => {
    const q = query.toLowerCase();
    const matchQuery =
      m.name.toLowerCase().includes(q) ||
      m.provider.toLowerCase().includes(q) ||
      m.owner.toLowerCase().includes(q);
    const matchEnv = envFilter === "all" || m.environment === envFilter;
    return matchQuery && matchEnv;
  });

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="border-b border-slate-200 bg-white">
        <div className="container-main px-3 py-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-slate-900">Models and agents</h1>
              <p className="text-sm text-slate-500">
                Register, monitor, and govern every model and agent in your AI estate.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <Button asChild className="px-4 py-2 text-sm">
                <Link to="/deployments">Register model <span className="ml-2 hidden sm:inline">→</span></Link>
              </Button>
              <Button variant="outline" className="px-4 py-2 text-sm" onClick={() => setQuery("")}>
                <RefreshCw className="ml-2 h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
      </div>

      <div className="container-main px-3 py-6 sm:px-6 lg:px-8">
        {/* Filters */}
        <div className="flex flex-wrap items-center gap-4 mb-6">
          <div className="relative w-64">
            <Search className="ml-3 h-4 w-4 text-slate-400 absolute top-1/2 left-0 -translate-y-1/2" />
            <Input
              placeholder="Search models, providers, owners…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="pl-10"
            />
          </div>
          <Select
            value={envFilter}
            onValueChange={setEnvFilter}
            className="w-48"
          >
            <SelectTrigger className="h-10">
              <SelectValue placeholder="Environment" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All environments</SelectItem>
              <SelectItem value="Production">Production</SelectItem>
              <SelectItem value="Staging">Staging</SelectItem>
              <SelectItem value="Development">Development</SelectItem>
            </SelectContent>
          </Select>
          <div className="ml-auto text-xs text-slate-500">
            {filtered.length} of {MODELS.length} models
          </div>
        </div>

        {/* Summary cards */}
        <div className="grid gap-4 mb-6 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: "Total models", value: MODELS.length.toString(), icon: Cpu },
            { label: "Active", value: MODELS.filter((m) => m.status === "Active").length.toString(), icon: CheckCircle },
            { label: "Restricted", value: MODELS.filter((m) => m.status === "Restricted").length.toString(), icon: AlertTriangle },
            { label: "Monthly cost", value: "$12,480", icon: Server },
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

        <div className="rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="border-b border-slate-200 bg-slate-50 px-5 py-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 uppercase">
              <Bot className="h-3.5 w-3.5" /> Models
              <span className="ml-auto text-[10px] text-slate-400">{filtered.length}</span>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200">
                  {[
                    "Model",
                    "Provider",
                    "Version",
                    "Type",
                    "Environment",
                    "Owner",
                    "Risk",
                    "Status",
                    "Last eval",
                    "Cost",
                  ].map((h) => (
                    <th key={h} className="px-4 py-3 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filtered.map((m) => (
                  <tr key={m.name} className="hover:bg-slate-50/50 transition-colors group">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="h-7 w-7 shrink-0 rounded-lg border border-slate-200 bg-white flex items-center justify-center">
                          <Bot className="h-3.5 w-3.5 text-slate-500" />
                        </div>
                        <Link to={`/models-agents/${m.id}`} className="font-medium text-slate-900 hover:text-sky-700">
                          {m.name}
                        </Link>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{m.provider}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">{m.version}</td>
                    <td className="px-4 py-3 text-slate-600">{m.type}</td>
                    <td className="px-4 py-3">
                      <span className={cn("inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border", m.environment === "Production" ? "bg-emerald-50 text-emerald-700 border-emerald-100" : m.environment === "Staging" ? "bg-amber-50 text-amber-700 border-amber-100" : "bg-slate-50 text-slate-700 border-slate-200")}>
                        {m.environment}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{m.owner}</td>
                    <td className="px-4 py-3">
                      <span className={cn("inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border", riskColor(m.risk))}>
                        {m.risk}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className={cn("inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border", statusColor(m.status))}>
                        {m.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{m.lastEval}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">{m.cost}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="mt-8 rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="border-b border-slate-200 bg-slate-50 px-5 py-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 uppercase">
              <Server className="h-3.5 w-3.5" /> Agents
              <span className="ml-auto text-[10px] text-slate-400">{AGENTS.length}</span>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200">
                  {["Agent", "Type", "Model", "Environment", "Owner", "Status", "Tasks", "Success"].map((h) => (
                    <th key={h} className="px-4 py-3 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {AGENTS.map((a) => (
                  <tr key={a.name} className="hover:bg-slate-50/50 transition-colors">
                    <td className="px-4 py-3 font-medium text-slate-900">{a.name}</td>
                    <td className="px-4 py-3 text-slate-600">{a.type}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">{a.model}</td>
                    <td className="px-4 py-3 text-slate-600">{a.environment}</td>
                    <td className="px-4 py-3 text-slate-600">{a.owner}</td>
                    <td className="px-4 py-3">
                      <span className={cn("inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border", statusColor(a.status))}>
                        {a.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600 tabular-nums">{a.tasks}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600 tabular-nums">{a.success}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

export default ModelsAndAgents;
