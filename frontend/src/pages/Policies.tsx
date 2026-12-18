import React from "react";
import { Link } from "react-router-dom";
import {
  FileText,
  ShieldCheck,
  Clock,
  AlertTriangle,
  CheckCircle,
  RefreshCw,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

const POLICIES = [
  {
    name: "Data handling policy",
    description: "Governs how sensitive data is handled across model deployments.",
    scope: "All environments",
    status: "Active",
    lastReviewed: "14 days ago",
    icon: ShieldCheck,
  },
  {
    name: "Model approval policy",
    description: "Requires review and sign-off before new models reach production.",
    scope: "Production",
    status: "Active",
    lastReviewed: "30 days ago",
    icon: CheckCircle,
  },
  {
    name: "PII handling policy",
    description: "Prohibits personally identifiable information in model inputs/outputs.",
    scope: "All environments",
    status: "Draft",
    lastReviewed: "Draft",
    icon: AlertTriangle,
  },
  {
    name: "Retention policy",
    description: "Defines how long logs and evaluation artifacts are retained.",
    scope: "All environments",
    status: "Active",
    lastReviewed: "90 days ago",
    icon: FileText,
  },
];

const statusColor = (status: string) => {
  switch (status) {
    case "Active": return "bg-emerald-50 text-emerald-700 border-emerald-100";
    case "Draft": return "bg-amber-50 text-amber-700 border-amber-100";
    default: return "bg-slate-50 text-slate-600 border-slate-200";
  }
};

export function Policies() {
  return (
    <div className="min-h-screen bg-slate-50">
      <div className="border-b border-slate-200 bg-white">
        <div className="container-main px-3 py-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-slate-900">Policies</h1>
              <p className="text-sm text-slate-500">
                Create and enforce declarative AI policies across your model estate.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <Button asChild className="px-4 py-2 text-sm">
                <Link to="/">New policy <FileText className="ml-2 h-4 w-4" /></Link>
              </Button>
              <Button variant="outline" className="px-4 py-2 text-sm">
                <RefreshCw className="ml-2 h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
      </div>

      <div className="container-main px-3 py-6 sm:px-6 lg:px-8">
        <div className="rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <CardHeader className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <CardTitle className="text-sm">Policy library</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200">
                    {["Policy", "Description", "Scope", "Status", "Last reviewed"].map((h) => (
                      <th key={h} className="px-4 py-3 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {POLICIES.map((p) => {
                    const Icon: React.ElementType = p.icon;
                    return (
                      <tr key={p.name} className="hover:bg-slate-50/50 transition-colors">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <div className="h-6 w-6 shrink-0 rounded-md border border-slate-200 bg-white flex items-center justify-center">
                              <Icon className="h-3 w-3 text-slate-500" />
                            </div>
                            <span className="text-sm font-medium text-slate-900">{p.name}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-slate-600">{p.description}</td>
                        <td className="px-4 py-3 text-slate-600">{p.scope}</td>
                        <td className="px-4 py-3">
                          <span className={cn("inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border", statusColor(p.status))}>
                            {p.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-600">{p.lastReviewed}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </CardContent>
        </div>

        <div className="mt-6 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">How policies work</h3>
          <div className="grid gap-4 md:grid-cols-3">
            {[
              { title: "Declarative rules", desc: "Write policy rules that block, route, or flag requests based on content and data classification." },
              { title: "Auto-enforcement", desc: "Policies are enforced at inference time across all connected deployments." },
              { title: "Audit trail", desc: "Every policy decision is logged for compliance and review." },
            ].map((p) => (
              <div key={p.title} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="text-xs text-slate-500 uppercase font-semibold mb-2">{p.title}</div>
                <p className="text-sm text-slate-600 leading-relaxed">{p.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export default Policies;
