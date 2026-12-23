import React from "react";
import { Link } from "react-router-dom";
import {
  Zap,
  Cloud,
  Database,
  Terminal,
  Lock,
  Globe,
  RefreshCw,
  Settings,
  AlertTriangle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

const INTEGRATIONS = [
  { name: "Ollama", category: "Local model serving", status: "Connected", icon: Cloud },
  { name: "Kubernetes", category: "Container orchestration", status: "Connected", icon: Cloud },
  { name: "AWS", category: "Public cloud", status: "Connected", icon: Globe },
  { name: "Azure", category: "Public cloud", status: "Connected", icon: Globe },
  { name: "GCP", category: "Public cloud", status: "Pending", icon: Globe },
  { name: "OpenAI", category: "Model API", status: "Connected", icon: Zap },
  { name: "Anthropic", category: "Model API", status: "Connected", icon: Zap },
  { name: "MCP servers", category: "Model context protocol", status: "Configured", icon: Zap },
  { name: "Prometheus", category: "Metrics & monitoring", status: "Connected", icon: Database },
  { name: "Grafana", category: "Dashboards", status: "Connected", icon: Database },
  { name: "Slack", category: "Alerts & notifications", status: "Configured", icon: Terminal },
  { name: "PagerDuty", category: "Incident response", status: "Pending", icon: AlertTriangle },
  { name: "SAML / SSO", category: "Identity", status: "Connected", icon: Lock },
  { name: "SCIM", category: "User provisioning", status: "Connected", icon: Settings },
];

const statusColor = (status: string) => {
  switch (status) {
    case "Connected": return "bg-emerald-50 text-emerald-700 border-emerald-100";
    case "Configured": return "bg-emerald-50 text-emerald-700 border-emerald-100";
    case "Pending": return "bg-amber-50 text-amber-700 border-amber-100";
    default: return "bg-slate-50 text-slate-600 border-slate-200";
  }
};

export function AppIntegrations() {
  return (
    <div className="min-h-screen bg-slate-50">
      <div className="border-b border-slate-200 bg-white">
        <div className="container-main px-3 py-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-slate-900">Integrations</h1>
              <p className="text-sm text-slate-500">
                Connect your AI infrastructure and tools to the control plane.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <Button asChild className="px-4 py-2 text-sm">
                <Link to="/">Add integration <Zap className="ml-2 h-4 w-4" /></Link>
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
          <CardHeader className="px-5 py-4 border-b border-slate-200">
            <CardTitle className="text-sm">Connected integrations</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200">
                    {["Integration", "Category", "Status"].map((h) => (
                      <th key={h} className="px-4 py-3 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {INTEGRATIONS.map((i) => {
                    const Icon: React.ElementType = i.icon;
                    return (
                      <tr key={i.name} className="hover:bg-slate-50/50 transition-colors">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <div className="h-6 w-6 shrink-0 rounded-md border border-slate-200 bg-white flex items-center justify-center">
                              <Icon className="h-3 w-3 text-slate-500" />
                            </div>
                            <span className="text-sm font-medium text-slate-900">{i.name}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-slate-600">{i.category}</td>
                        <td className="px-4 py-3">
                          <span className={cn("inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border", statusColor(i.status))}>
                            {i.status}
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
      </div>
    </div>
  );
}

export default AppIntegrations;
