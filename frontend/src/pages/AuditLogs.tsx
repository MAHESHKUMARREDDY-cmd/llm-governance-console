import React from "react";
import { Link } from "react-router-dom";
import {
  FileText,
  Search,
  Clock,
  AlertTriangle,
  CheckCircle,
  Users,
  RefreshCw,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const LOGS = [
  { actor: "jane.doe@llm.local", action: "Model registered", resource: "nomic-embed-text v1.5", outcome: "Allowed", time: "14m ago", ip: "10.0.4.12" },
  { actor: "admin@llm.local", action: "Policy updated", resource: "Data handling policy", outcome: "Allowed", time: "1h ago", ip: "10.0.1.8" },
  { actor: "service-account-ml", action: "Model deployed", resource: "llama-3.1-8b-prod", outcome: "Allowed", time: "2h ago", ip: "10.0.8.33" },
  { actor: "bob.smith@llm.local", action: "Access denied", resource: "gpt-4-turbo preview", outcome: "Denied", time: "3h ago", ip: "10.0.2.19" },
  { actor: "jane.doe@llm.local", action: "Evaluation started", resource: "Prompt injection suite", outcome: "Allowed", time: "5h ago", ip: "10.0.4.12" },
  { actor: "admin@llm.local", action: "User created", resource: "alice.wong@llm.local", outcome: "Allowed", time: "6h ago", ip: "10.0.1.8" },
];

const outcomeColor = (outcome: string) => {
  switch (outcome) {
    case "Allowed": return "bg-emerald-50 text-emerald-700 border-emerald-100";
    case "Denied": return "bg-rose-50 text-rose-700 border-rose-100";
    default: return "bg-slate-50 text-slate-600 border-slate-200";
  }
};

export function AuditLogs() {
  const [query, setQuery] = useStateQuery("");

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="border-b border-slate-200 bg-white">
        <div className="container-main px-3 py-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-slate-900">Audit logs</h1>
              <p className="text-sm text-slate-500">
                Immutable activity history for compliance reviews and investigations.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <Button variant="outline" className="px-4 py-2 text-sm">
                <RefreshCw className="ml-2 h-4 w-4" />
              </Button>
              <Button asChild className="px-4 py-2 text-sm">
                <Link to="/">Export CSV <DownloadIcon className="ml-2 h-4 w-4" /></Link>
              </Button>
            </div>
          </div>
        </div>
      </div>

      <div className="container-main px-3 py-6 sm:px-6 lg:px-8">
        <div className="relative w-64 mb-6">
          <SearchIcon2 className="ml-3 h-4 w-4 text-slate-400 absolute top-1/2 left-0 -translate-y-1/2" />
          <Input
            placeholder="Search actors, actions, resources…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="pl-10"
          />
        </div>

        <div className="rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="border-b border-slate-200 bg-slate-50 px-5 py-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 uppercase">
              <FileText className="h-3.5 w-3.5" /> Activity log
              <span className="ml-auto text-[10px] text-slate-400">{LOGS.length} events</span>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200">
                  {["Time", "Actor", "Action", "Resource", "Outcome", "IP address"].map((h) => (
                    <th key={h} className="px-4 py-3 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {LOGS.map((l) => (
                  <tr key={l.action + l.time} className="hover:bg-slate-50/50 transition-colors">
                    <td className="px-4 py-3 text-slate-600">{l.time}</td>
                    <td className="px-4 py-3 font-medium text-slate-900">{l.actor}</td>
                    <td className="px-4 py-3 text-slate-600">{l.action}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">{l.resource}</td>
                    <td className="px-4 py-3">
                      <span className={cn("inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border", outcomeColor(l.outcome))}>
                        {l.outcome}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">{l.ip}</td>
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

export default AuditLogs;

function useStateQuery(initial: string) {
  const [v, setV] = React.useState(initial);
  return [v, setV] as const;
}

const SearchIcon2 = ({ className }: { className: string }) => (
  <svg className={className} xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0a7 7 0 11-9.9-9.9 7 7 0 019.9 9.9" />
  </svg>
);

const DownloadIcon = ({ className }: { className: string }) => (
  <svg className={className} xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
  </svg>
);
