import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Download,
  TrendingUp,
  Calendar,
  AlertTriangle,
  DollarSign,
  Users,
  FileText,
} from "lucide-react";

const API = "";

interface LicenseReport {
  report: Array<{
    subscription_id: number;
    product: string;
    tier: string;
    seats_entitled: number;
    seats_active: number;
    utilization_percent: number;
    status: string;
    monthly_cost: number;
    renewal_date: string | null;
  }>;
  generated_at: string;
}

interface UsageReport {
  period_days: number;
  summary: {
    total_api_calls: number;
    total_tokens: number;
    avg_latency_ms: number;
    error_rate: number;
    cost_estimate: number;
  };
  generated_at: string;
}

interface RenewalReport {
  report: Array<{
    subscription_id: number;
    product: string;
    tier: string;
    renewal_date: string;
    days_until_renewal: number;
    monthly_cost: number;
    seats_entitled: number;
  }>;
  generated_at: string;
}

export function Reports() {
  const [licenseReport, setLicenseReport] = useState<LicenseReport | null>(null);
  const [usageReport, setUsageReport] = useState<UsageReport | null>(null);
  const [renewalReport, setRenewalReport] = useState<RenewalReport | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchReports = async () => {
      try {
        const [licenseRes, usageRes, renewalRes] = await Promise.all([
          fetch(`/api/reports/license-utilization`).then(r => r.json()),
          fetch(`/api/reports/usage-summary`).then(r => r.json()),
          fetch(`/api/reports/upcoming-renewals`).then(r => r.json()),
        ]);
        setLicenseReport(licenseRes);
        // Normalize the legacy per-subscription response so an older backend
        // cannot blank the page while the API is being upgraded.
        const usageSummary = Array.isArray(usageRes.summary)
          ? usageRes.summary.reduce((totals: UsageReport["summary"], item: any) => ({
              total_api_calls: totals.total_api_calls + Number(item.api_calls || 0),
              total_tokens: totals.total_tokens + Number(item.tokens || 0),
              avg_latency_ms: 0,
              error_rate: 0,
              cost_estimate: totals.cost_estimate + Number(item.cost || 0),
            }), { total_api_calls: 0, total_tokens: 0, avg_latency_ms: 0, error_rate: 0, cost_estimate: 0 })
          : {
              total_api_calls: Number(usageRes.summary?.total_api_calls || 0),
              total_tokens: Number(usageRes.summary?.total_tokens || 0),
              avg_latency_ms: Number(usageRes.summary?.avg_latency_ms || 0),
              error_rate: Number(usageRes.summary?.error_rate || 0),
              cost_estimate: Number(usageRes.summary?.cost_estimate || 0),
            };
        setUsageReport({ ...usageRes, summary: usageSummary });
        setRenewalReport(renewalRes);
      } catch (error) {
        console.error("Failed to fetch reports:", error);
      } finally {
        setLoading(false);
      }
    };
    fetchReports();
  }, []);

  const getStatusBadge = (status: string) => {
    const variants: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
      active: "default",
      expired: "destructive",
      pending_renewal: "secondary",
      cancelled: "outline",
    };
    return variants[status] || "outline";
  };

  const formatCurrency = (amount: number) => `$${amount.toLocaleString()}`;

  if (loading) {
    return (
      <div className="flex items-center justify-center h-[60vh]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Reports & Analytics</h1>
          <p className="text-muted-foreground mt-1">License utilization, usage trends, and renewal tracking</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline">
            <Download className="mr-2 h-4 w-4" />
            Export All
          </Button>
        </div>
      </div>

      <Tabs defaultValue="license" className="space-y-6">
        <TabsList>
          <TabsTrigger value="license">
            <FileText className="mr-2 h-4 w-4" />
            License Utilization
          </TabsTrigger>
          <TabsTrigger value="usage">
            <TrendingUp className="mr-2 h-4 w-4" />
            Usage Summary
          </TabsTrigger>
          <TabsTrigger value="renewals">
            <Calendar className="mr-2 h-4 w-4" />
            Upcoming Renewals
          </TabsTrigger>
        </TabsList>

        <TabsContent value="license">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>License Utilization Report</CardTitle>
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <span>Generated: {licenseReport ? new Date(licenseReport.generated_at).toLocaleString() : "—"}</span>
                <Button variant="outline" size="sm">
                  <Download className="mr-1 h-3 w-3" />
                  Export CSV
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {licenseReport?.report?.length ? (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Product</TableHead>
                        <TableHead>Tier</TableHead>
                        <TableHead>Seats Entitled</TableHead>
                        <TableHead>Seats Active</TableHead>
                        <TableHead>Utilization</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Monthly Cost</TableHead>
                        <TableHead>Renewal Date</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {licenseReport.report.map(item => (
                        <TableRow key={item.subscription_id}>
                          <TableCell className="font-medium">{item.product}</TableCell>
                          <TableCell>{item.tier}</TableCell>
                          <TableCell>{item.seats_entitled.toLocaleString()}</TableCell>
                          <TableCell>{item.seats_active.toLocaleString()}</TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <div className="flex-1 h-2 bg-muted rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-primary rounded-full transition-all"
                                  style={{ width: `${Math.min(item.utilization_percent, 100)}%` }}
                                />
                              </div>
                              <span className="text-sm font-medium w-16 text-right">
                                {item.utilization_percent.toFixed(1)}%
                              </span>
                            </div>
                          </TableCell>
                          <TableCell><Badge variant={getStatusBadge(item.status)}>{item.status}</Badge></TableCell>
                          <TableCell>{formatCurrency(item.monthly_cost)}</TableCell>
                          <TableCell>{item.renewal_date || "—"}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              ) : (
                <div className="text-center py-8">
                  <FileText className="h-12 w-12 text-muted-foreground/50 mx-auto mb-4" />
                  <p className="text-muted-foreground">No subscriptions to report</p>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="usage">
          <div className="grid gap-4 md:grid-cols-4">
            {usageReport && (
              <>
                <Card>
                  <CardContent className="p-6">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-medium text-muted-foreground">Total API Calls</p>
                      <TrendingUp className="h-6 w-6 text-blue-600" />
                    </div>
                    <p className="text-2xl font-bold mt-2">{usageReport.summary.total_api_calls.toLocaleString()}</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-6">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-medium text-muted-foreground">Total Tokens</p>
                      <TrendingUp className="h-6 w-6 text-green-600" />
                    </div>
                    <p className="text-2xl font-bold mt-2">{usageReport.summary.total_tokens.toLocaleString()}</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-6">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-medium text-muted-foreground">Avg Latency</p>
                      <TrendingUp className="h-6 w-6 text-orange-600" />
                    </div>
                    <p className="text-2xl font-bold mt-2">{usageReport.summary.avg_latency_ms.toFixed(1)} ms</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-6">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-medium text-muted-foreground">Error Rate</p>
                      <AlertTriangle className="h-6 w-6 text-red-600" />
                    </div>
                    <p className="text-2xl font-bold mt-2">{(usageReport.summary.error_rate * 100).toFixed(2)}%</p>
                  </CardContent>
                </Card>
              </>
            )}
          </div>

          {usageReport && (
            <Card className="mt-6">
              <CardHeader>
                <CardTitle>Cost Estimate</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-center py-8">
                  <DollarSign className="h-16 w-16 text-green-600 mx-auto mb-4" />
                  <p className="text-4xl font-bold">${usageReport.summary.cost_estimate.toLocaleString()}</p>
                  <p className="text-muted-foreground mt-2">Estimated cost for the last {usageReport.period_days} days</p>
                </div>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="renewals">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Upcoming Renewals</CardTitle>
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Button variant="outline" size="sm">
                  <Download className="mr-1 h-3 w-3" />
                  Export CSV
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {renewalReport?.report?.length ? (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Product</TableHead>
                        <TableHead>Tier</TableHead>
                        <TableHead>Renewal Date</TableHead>
                        <TableHead>Days Left</TableHead>
                        <TableHead>Monthly Cost</TableHead>
                        <TableHead>Seats</TableHead>
                        <TableHead>Urgency</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {renewalReport.report.map(item => {
                        let urgency: "default" | "secondary" | "destructive" | "outline" = "default";
                        let urgencyLabel = "Normal";
                        if (item.days_until_renewal <= 7) { urgency = "destructive"; urgencyLabel = "Critical"; }
                        else if (item.days_until_renewal <= 30) { urgency = "secondary"; urgencyLabel = "Soon"; }

                        return (
                          <TableRow key={item.subscription_id}>
                            <TableCell className="font-medium">{item.product}</TableCell>
                            <TableCell>{item.tier}</TableCell>
                            <TableCell>{item.renewal_date}</TableCell>
                            <TableCell>
                              <Badge variant={urgency}>{item.days_until_renewal} days</Badge>
                            </TableCell>
                            <TableCell>{formatCurrency(item.monthly_cost)}</TableCell>
                            <TableCell>{item.seats_entitled.toLocaleString()}</TableCell>
                            <TableCell><Badge variant={urgency}>{urgencyLabel}</Badge></TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              ) : (
                <div className="text-center py-8">
                  <Calendar className="h-12 w-12 text-muted-foreground/50 mx-auto mb-4" />
                  <p className="text-muted-foreground">No upcoming renewals</p>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
