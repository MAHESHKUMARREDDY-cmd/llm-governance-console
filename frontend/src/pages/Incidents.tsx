import React from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  Clock,
  Bell,
  CheckCircle,
  ShieldAlert,
  RefreshCw,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

const INCIDENTS = [
  {
    id: "INC-1042",
    title: "Model inference latency spike",
    severity: "High",
    status: "Investigating",
    service: "llama-3.1-8b-prod",
    created: "2 hours ago",
    owner: "SRE Team",
  },
  {
    id: "INC-1041",
    title: "Policy violation: restricted model access",
    severity: "Medium",
    status: "Open",
    service: "gpt-4-turbo preview",
    created: "5 hours ago",
    owner: "Security Team",
  },
  {
    id: "INC-1040",
    title: "Ollama node offline",
    severity: "High",
    status: "Resolved",
    service: "ollama-prod-03",
    created: "1 day ago",
    owner: "Platform Team",
  },
];

const severityColor = (severity: string) => {
  switch (severity) {
    case "High": return "bg-rose-50 text-rose-700 border-rose-100";
    case "Medium": return "bg-amber-50 text-amber-700 border-amber-100";
    case "Low": return "bg-slate-50 text-slate-600 border-slate-200";
    default: return "bg-slate-50 text-slate-600 border-slate-200";
  }
};

const statusColor = (status: string) => {
  switch (status) {
    case "Investigating": return "bg-rose-50 text-rose-700 border-rose-100";
    case "Open": return "bg-amber-50 text-amber-700 border-amber-100";
    case "Resolved": return "bg-emerald-50 text-emerald-700 border-emerald-100";
    default: return "bg-slate-50 text-slate-600 border-slate-200";
  }
};

export function Incidents() {
  return (
    <div className="min-h-screen bg-slate-50">
      <div className="border-b border-slate-200 bg-white">
        <div className="container-main px-3 py-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-slate-900">Incidents</h1>
              <p className="text-sm text-slate-500">
                Track, investigate, and resolve AI service incidents and alerts.
              </p>
            </div>
            <div className="flex items-center gap-3">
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
            { label: "Open incidents", value: "2", icon: AlertTriangle },
            { label: "Investigating", value: "1", icon: ShieldAlert },
            { label: "Resolved (7d)", value: "3", icon: CheckCircle },
            { label: "MTTR", value: "42m", icon: Clock },
          ].map((card) => {
            const Icon: React.ElementType = card.icon;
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
          <CardHeader className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <CardTitle className="text-sm">Active incidents</CardTitle>
            <Link to="/" className="text-xs font-semibold text-sky-700 hover:underline">
              View history
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200">
                    {["ID", "Title", "Severity", "Status", "Service", "Owner", "Created"].map((h) => (
                      <th key={h} className="px-4 py-3 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {INCIDENTS.map((i) => (
                    <tr key={i.id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">{i.id}</td>
                      <td className="px-4 py-3 font-medium text-slate-900">{i.title}</td>
                      <td className="px-4 py-3">
                        <span className={cn("inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border", severityColor(i.severity))}>
                          {i.severity}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className={cn("inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border", statusColor(i.status))}>
                          {i.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">{i.service}</td>
                      <td className="px-4 py-3 text-slate-600">{i.owner}</td>
                      <td className="px-4 py-3 text-slate-600">{i.created}</td>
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

export default Incidents;

const ShieldAlert = ({ className }: { className: string }) => (
  <svg className={className} xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h1a2 2 0 012 2v10a2 2 0 01-2 2H7a2 2 0 01-2-2V7a2 2 0 002-2" />
  </svg>
);
