import { BarChart, Bar, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatProvider } from "./vmTypes";

interface ProviderDistributionProps {
  providers: Record<string, number>;
  isDark: boolean;
}

const CHART_COLORS = ["#6366f1", "#0ea5e9", "#10b981", "#f59e0b", "#ec4899", "#8b5cf6", "#14b8a6", "#f97316"];

export function ProviderDistribution({ providers, isDark }: ProviderDistributionProps) {
  const data = Object.entries(providers)
    .map(([provider, hosts]) => ({ provider: formatProvider(provider), hosts }))
    .sort((a, b) => b.hosts - a.hosts);
  const total = data.reduce((sum, row) => sum + row.hosts, 0);

  const tooltipStyle = {
    backgroundColor: isDark ? "#0f172a" : "#ffffff",
    border: "1px solid rgba(100,116,139,0.25)",
    borderRadius: "0.75rem",
    color: isDark ? "#e2e8f0" : "#0f172a",
    fontSize: 12,
  };

  return (
    <Card className="rounded-2xl border border-slate-200/70 bg-white/60 shadow-[0_8px_32px_-16px_rgba(15,23,42,0.22)] backdrop-blur-[14px] transition-colors dark:border-white/10 dark:bg-slate-900/60">
      <CardHeader className="pb-4">
        <CardTitle className="text-base text-slate-900 dark:text-white">Provider Distribution</CardTitle>
        <p className="text-xs text-slate-500 dark:text-slate-400">Active hypervisor hosts grouped by provider.</p>
      </CardHeader>
      <CardContent>
        {data.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
            No provider data. Add a VM host to see its provider distribution.
          </p>
        ) : (
          <div className="grid gap-6 lg:grid-cols-5">
            <div className="h-[260px] lg:col-span-3">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data} layout="vertical" margin={{ top: 8, right: 16, bottom: 8, left: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" className="opacity-40" />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                  <YAxis type="category" dataKey="provider" width={110} tick={{ fontSize: 11 }} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Bar dataKey="hosts" radius={[0, 4, 4, 0]} maxBarSize={24}>
                    {data.map((_, index) => (
                      <Cell key={data[index].provider} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            <table className="w-full border-collapse text-left lg:col-span-2">
              <caption className="sr-only">Active hosts per provider</caption>
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500 dark:border-white/10 dark:text-slate-400">
                  <th scope="col" className="py-2 pr-3 font-medium">Provider</th>
                  <th scope="col" className="py-2 pr-3 text-right font-medium">Hosts</th>
                  <th scope="col" className="py-2 text-right font-medium">Share</th>
                </tr>
              </thead>
              <tbody>
                {data.map((row) => (
                  <tr
                    key={row.provider}
                    className="border-b border-slate-100 last:border-0 dark:border-white/5"
                  >
                    <td className="py-2 pr-3 text-sm font-medium text-slate-800 dark:text-slate-100">{row.provider}</td>
                    <td className="py-2 pr-3 text-right text-sm text-slate-700 dark:text-slate-300">{row.hosts}</td>
                    <td className="py-2 text-right text-sm text-slate-500 dark:text-slate-400">
                      {total > 0 ? `${Math.round((row.hosts / total) * 100)}%` : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}