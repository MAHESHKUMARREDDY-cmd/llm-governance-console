import React from "react";
import { Link } from "react-router-dom";
import {
  ShieldCheck,
  Lock,
  FileText,
  Users,
  Cloud,
  KeyRound,
  RefreshCw,
  AlertTriangle,
  Activity,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

const CONTROLS = [
  { name: "Single sign-on (SSO)", status: "Configured", icon: Lock },
  { name: "Multi-factor authentication (MFA)", status: "Enabled", icon: ShieldCheck },
  { name: "SAML 2.0", status: "Configured", icon: FileText },
  { name: "SCIM provisioning", status: "Connected", icon: Users },
  { name: "Role-based access (RBAC)", status: "Active", icon: ShieldCheck },
  { name: "Attribute-based access (ABAC)", status: "Active", icon: ShieldCheck },
  { name: "Private networking", status: "Enabled", icon: Cloud },
  { name: "Encryption at rest & in transit", status: "Enabled", icon: Lock },
  { name: "Secrets management", status: "Configured", icon: KeyRound },
  { name: "API key rotation", status: "Automatic", icon: RefreshCw },
  { name: "Tenant isolation", status: "Enabled", icon: ShieldCheck },
  { name: "Immutable audit logs", status: "Enabled", icon: FileText },
  { name: "IP allowlists", status: "Configured", icon: Activity },
  { name: "Data residency controls", status: "Configured", icon: Cloud },
];

const statusColor = (status: string) => {
  switch (status) {
    case "Configured": return "bg-emerald-50 text-emerald-700 border-emerald-100";
    case "Enabled": return "bg-emerald-50 text-emerald-700 border-emerald-100";
    case "Connected": return "bg-emerald-50 text-emerald-700 border-emerald-100";
    case "Active": return "bg-emerald-50 text-emerald-700 border-emerald-100";
    case "Automatic": return "bg-emerald-50 text-emerald-700 border-emerald-100";
    default: return "bg-slate-50 text-slate-600 border-slate-200";
  }
};

export function SecurityCenter() {
  return (
    <div className="min-h-screen bg-slate-50">
      <div className="border-b border-slate-200 bg-white">
        <div className="container-main px-3 py-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-slate-900">Security center</h1>
              <p className="text-sm text-slate-500">
                Manage identity, access, encryption, and network controls for your AI estate.
              </p>
            </div>
            <Button variant="outline" className="px-4 py-2 text-sm">
              <RefreshCw className="ml-2 h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>

      <div className="container-main px-3 py-6 sm:px-6 lg:px-8">
        <div className="grid gap-4 mb-6 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: "Controls configured", value: "14/14", icon: ShieldCheck },
            { label: "Critical findings", value: "0", icon: AlertTriangle },
            { label: "Active sessions", value: "24", icon: Activity },
            { label: "Last audit", value: "2 days ago", icon: FileText },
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
          <CardHeader className="px-5 py-4 border-b border-slate-200">
            <CardTitle className="text-sm">Security controls</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200">
                    {["Control", "Status"].map((h) => (
                      <th key={h} className="px-4 py-3 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {CONTROLS.map((c) => {
                    const Icon: React.ElementType = c.icon;
                    return (
                      <tr key={c.name} className="hover:bg-slate-50/50 transition-colors">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <div className="h-6 w-6 shrink-0 rounded-md border border-slate-200 bg-white flex items-center justify-center">
                              <Icon className="h-3 w-3 text-slate-500" />
                            </div>
                            <span className="text-sm text-slate-900">{c.name}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span className={cn("inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border", statusColor(c.status))}>
                            {c.status}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </CardContent>
        </div>

        <div className="mt-6 rounded-xl border border-slate-200 bg-amber-50 p-6 shadow-sm">
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-amber-600 mt-0.5 shrink-0" />
            <div>
              <h3 className="text-sm font-bold text-amber-900">Honest about security</h3>
              <p className="text-xs text-amber-700 mt-1 leading-relaxed">
                These controls reduce risk and support compliance programs. They do not
                constitute legal compliance or guarantee absolute security. Customers remain
                responsible for their own regulatory obligations.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default SecurityCenter;
