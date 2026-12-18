import React, { useState } from "react";
import { Link } from "react-router-dom";
import {
  ServerCog,
  RouterIcon,
  Cloud,
  HardDrive,
  Lock,
  Activity,
  AlertTriangle,
  CheckCircle,
  RefreshCw,
  Play,
  StopCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const DEPLOYMENTS = [
  {
    name: "nomic-embed-text-prod",
    model: "nomic-embed-text v1.5",
    environment: "Production",
    cluster: "k8s-prod-us-east",
    replicas: 3,
    status: "Healthy",
    latency: "82 ms",
    requests: "1.2M",
    lastDeployed: "2 days ago",
  },
  {
    name: "llama-3.1-8b-prod",
    model: "llama-3.1-8b instruct",
    environment: "Production",
    cluster: "k8s-prod-us-east",
    replicas: 5,
    status: "Healthy",
    latency: "410 ms",
    requests: "890K",
    lastDeployed: "5 days ago",
  },
  {
    name: "claude-3-haiku-staging",
    model: "claude-3-haiku",
    environment: "Staging",
    cluster: "k8s-staging-eu-west",
    replicas: 2,
    status: "Degraded",
    latency: "320 ms",
    requests: "45K",
    lastDeployed: "1 day ago",
  },
  {
    name: "gpt-4-turbo-dev",
    model: "gpt-4-turbo preview",
    environment: "Development",
    cluster: "private-vm-dev",
    replicas: 1,
    status: "Stopped",
    latency: "—",
    requests: "0",
    lastDeployed: "3 days ago",
  },
];

const statusColor = (status: string) => {
  switch (status) {
    case "Healthy": return "bg-emerald-50 text-emerald-700 border-emerald-100";
    case "Degraded": return "bg-amber-50 text-amber-700 border-amber-100";
    case "Stopped": return "bg-rose-50 text-rose-700 border-rose-100";
    default: return "bg-slate-50 text-slate-600 border-slate-200";
  }
};

export function Deployments() {
  const [query, setQuery] = useState("");

  const filtered = DEPLOYMENTS.filter((d) => {
    const q = query.toLowerCase();
    return d.name.toLowerCase().includes(q) || d.model.toLowerCase().includes(q);
  });

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="border-b border-slate-200 bg-white">
        <div className="container-main px-3 py-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-slate-900">Deployments</h1>
              <p className="text-sm text-slate-500">
                Manage model rollouts across cloud, Kubernetes, private, and offline deployments.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <Button asChild className="px-4 py-2 text-sm">
                <Link to="/">New deployment <Play className="ml-2 h-4 w-4" /></Link>
              </Button>
              <Button variant="outline" className="px-4 py-2 text-sm" onClick={() => setQuery("")}>
                <RefreshCw className="ml-2 h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
      </div>

      <div className="container-main px-3 py-6 sm:px-6 lg:px-8">
        <div className="relative w-64 mb-6">
          <SearchIcon className="ml-3 h-4 w-4 text-slate-400 absolute top-1/2 left-0 -translate-y-1/2" />
          <Input
            placeholder="Search deployments, models, clusters…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="pl-10"
          />
        </div>

        <div className="grid gap-4 mb-6 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: "Deployments", value: DEPLOYMENTS.length.toString(), icon: ServerCog },
            { label: "Healthy", value: DEPLOYMENTS.filter((d) => d.status === "Healthy").length.toString(), icon: CheckCircle },
            { label: "Degraded", value: DEPLOYMENTS.filter((d) => d.status === "Degraded").length.toString(), icon: AlertTriangle },
            { label: "Total replicas", value: DEPLOYMENTS.reduce((a, d) => a + d.replicas, 0).toString(), icon: Activity },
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
              <RouterIcon className="h-3.5 w-3.5" /> Deployment rollouts
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200">
                  {["Deployment", "Model", "Environment", "Cluster", "Replicas", "Status", "Latency", "Requests", "Last deployed"].map((h) => (
                    <th key={h} className="px-4 py-3 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filtered.map((d) => (
                  <tr key={d.name} className="hover:bg-slate-50/50 transition-colors">
                    <td className="px-4 py-3 font-medium text-slate-900">{d.name}</td>
                    <td className="px-4 py-3 text-slate-600">{d.model}</td>
                    <td className="px-4 py-3">
                      <span className={cn("inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border", d.environment === "Production" ? "bg-emerald-50 text-emerald-700 border-emerald-100" : d.environment === "Staging" ? "bg-amber-50 text-amber-700 border-amber-100" : "bg-slate-50 text-slate-700 border-slate-200")}>
                        {d.environment}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{d.cluster}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600 tabular-nums">{d.replicas}</td>
                    <td className="px-4 py-3">
                      <span className={cn("inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border", statusColor(d.status))}>
                        {d.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">{d.latency}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600 tabular-nums">{d.requests}</td>
                    <td className="px-4 py-3 text-slate-600">{d.lastDeployed}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="mt-8 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Deployment controls</h3>
              <p className="text-xs text-slate-500">Canary, rollback, and capacity guardrails.</p>
            </div>
            <div className="flex items-center gap-3">
              <Button variant="outline" size="sm" className="px-3">
                <Play className="mr-2 h-3.5 w-3.5" /> Start rollout
              </Button>
              <Button variant="outline" size="sm" className="px-3">
                <StopCircle className="mr-2 h-3.5 w-3.5" /> Rollback
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Deployments;

const SearchIcon = ({ className }: { className: string }) => (
  <svg className={className} xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0a7 7 0 11-9.9-9.9 7 7 0 019.9 9.9" />
  </svg>
);
