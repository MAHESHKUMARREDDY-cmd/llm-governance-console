import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  CheckCircle,
  ChevronRight,
  Play,
  Server,
  Bot,
  ShieldCheck,
  CreditCard,
  Activity,
  ArrowRight,
  ExternalLink,
  LogOut,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

const STEPS = [
  { id: "org", title: "Create organization", desc: "Set up your workspace and team." },
  { id: "connect", title: "Connect environment", desc: "Link your AI infrastructure." },
  { id: "register", title: "Register model", desc: "Add a model to govern." },
  { id: "policy", title: "Apply policy", desc: "Set a governance rule." },
  { id: "review", title: "Review results", desc: "See health, risk, and cost." },
];

const ENV_OPTIONS = [
  { value: "demo", label: "Demo environment (sample data)" },
  { value: "ollama", label: "Local Ollama" },
  { value: "kubernetes", label: "Kubernetes" },
  { value: "aws", label: "AWS" },
  { value: "azure", label: "Azure" },
  { value: "gcp", label: "GCP" },
  { value: "private", label: "Private / air-gapped" },
];

const POLICY_TEMPLATES = [
  {
    title: "Require approval before production",
    desc: "New models need sign-off before deploying to production.",
    icon: ShieldCheck,
  },
  {
    title: "Block sensitive data",
    desc: "Prevent PII and restricted data from leaving approved environments.",
    icon: ShieldCheck,
  },
  {
    title: "Restrict unapproved providers",
    desc: "Only allow models from vetted providers.",
    icon: ShieldCheck,
  },
  {
    title: "Set monthly spending limit",
    desc: "Cap AI spend per model, team, or application.",
    icon: CreditCard,
  },
];

function ProgressBar({ stepIndex }: { stepIndex: number }) {
  const pct = ((stepIndex) / (STEPS.length - 1)) * 100;
  return (
    <div className="w-full h-1 bg-slate-200 rounded-full overflow-hidden mb-2">
      <div className={`h-full bg-sky-700 transition-all duration-500`} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Onboarding() {
  const navigate = useNavigate();
  const [stepIndex, setStepIndex] = useState(0);
  const [orgName, setOrgName] = useState("");
  const [orgIndustry, setOrgIndustry] = useState("");
  const [envType, setEnvType] = useState("demo");
  const [envName, setEnvName] = useState("");
  const [modelName, setModelName] = useState("");
  const [modelOwner, setModelOwner] = useState("");
  const [policyIdx, setPolicyIdx] = useState(0);

  const step = STEPS[stepIndex];

  const isLast = stepIndex === STEPS.length - 1;

  const next = () => {
    if (step.id === "org") {
      window.localStorage.setItem("auth_org", orgName);
    }
    if (step.id === "connect") {
      window.localStorage.setItem("llm_environment", envType);
    }
    if (stepIndex < STEPS.length - 1) setStepIndex((s) => s + 1);
  };
  const prev = () => {
    if (stepIndex > 0) setStepIndex((s) => s - 1);
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <nav className="border-b border-slate-200 bg-white">
        <div className="container-main px-3 py-4 sm:px-6 lg:px-8">
          <Link to="/" className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <ArrowRight className="h-3.5 w-3.5" /> Back to home
          </Link>
        </div>
      </nav>

      <div className="container-main px-3 py-8 sm:px-6 lg:px-8">
        <div className="max-w-2xl mx-auto">
          <div className="flex items-center justify-between mb-6">
            <div>
              <div className="text-[10px] font-semibold text-sky-700 uppercase tracking-wider mb-1">
                Setup {stepIndex + 1} of {STEPS.length}
              </div>
              <h1 className="text-2xl font-bold text-slate-900">{step.title}</h1>
              <p className="text-sm text-slate-600">{step.desc}</p>
            </div>
            <Badge
              variant={
                stepIndex === STEPS.length - 1 ? "secondary" : "default"
              }
            >
              Step {stepIndex + 1}
            </Badge>
          </div>
          <ProgressBar stepIndex={stepIndex} />

          {/* Step content */}
          {step.id === "org" && (
            <Card className="border-slate-200 shadow-sm">
              <CardContent className="p-6">
                <div className="space-y-5">
                  <div className="space-y-2">
                    <label className="block text-sm font-medium text-slate-700">
                      Organization name
                    </label>
                    <Input
                      placeholder="e.g. Acme Corporation"
                      value={orgName}
                      onChange={(e) => setOrgName(e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="block text-sm font-medium text-slate-700">
                      Primary industry
                    </label>
                    <Select value={orgIndustry} onValueChange={setOrgIndustry}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select industry" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="technology">Technology</SelectItem>
                        <SelectItem value="healthcare">Healthcare</SelectItem>
                        <SelectItem value="finance">Financial Services</SelectItem>
                        <SelectItem value="government">Government</SelectItem>
                        <SelectItem value="other">Other</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <p className="text-xs text-slate-500">
                    Your organization is the top-level workspace for models,
                    policies, and billing.
                  </p>
                </div>
              </CardContent>
              <CardContent className="p-6 border-t border-slate-200">
                <div className="flex items-center justify-between">
                  <Button variant="outline" onClick={prev} disabled={stepIndex === 0}>
                    Back
                  </Button>
                  <Button
                    disabled={!orgName || !orgIndustry}
                    onClick={next}
                    className="bg-sky-700 text-white hover:bg-sky-800 shadow-sm hover:shadow-md"
                  >
                    Continue <ChevronRight className="ml-2 h-4 w-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {step.id === "connect" && (
            <Card className="border-slate-200 shadow-sm">
              <CardContent className="p-6">
                <div className="space-y-5">
                  <div className="space-y-2">
                    <label className="block text-sm font-medium text-slate-700">
                      Environment type
                    </label>
                    <Select value={envType} onValueChange={setEnvType}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select environment" />
                      </SelectTrigger>
                      <SelectContent>
                        {ENV_OPTIONS.map((e) => (
                          <SelectItem key={e.value} value={e.value}>
                            {e.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  {envType !== "demo" && (
                    <div className="space-y-2">
                      <label className="block text-sm font-medium text-slate-700">
                        Environment name
                      </label>
                      <Input
                        placeholder="e.g. Production Kubernetes"
                        value={envName}
                        onChange={(e) => setEnvName(e.target.value)}
                      />
                    </div>
                  )}
                  {envType === "demo" && (
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                      <div className="flex items-center gap-3">
                        <Server className="h-5 w-5 text-sky-600" />
                        <div>
                          <div className="text-sm font-medium text-slate-900">
                            Load sample data
                          </div>
                          <p className="text-xs text-slate-500">
                            Pre-populated with models, policies, cost, and audit
                            events so you can explore the full experience.
                          </p>
                        </div>
                      </div>
                    </div>
                  )}
                  <p className="text-xs text-slate-500">
                    Connect your AI infrastructure to begin governing models and
                    agents.
                  </p>
                </div>
              </CardContent>
              <CardContent className="p-6 border-t border-slate-200">
                <div className="flex items-center justify-between">
                  <Button variant="outline" onClick={prev}>Back</Button>
                  <Button
                    disabled={envType !== "demo" && !envName}
                    onClick={next}
                    className="bg-sky-700 text-white hover:bg-sky-800 shadow-sm hover:shadow-md"
                  >
                    Continue <ChevronRight className="ml-2 h-4 w-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {step.id === "register" && (
            <Card className="border-slate-200 shadow-sm">
              <CardContent className="p-6">
                <div className="space-y-5">
                  <div className="space-y-2">
                    <label className="block text-sm font-medium text-slate-700">
                      Model name
                    </label>
                    <Input
                      placeholder="e.g. nomic-embed-text v1.5"
                      value={modelName}
                      onChange={(e) => setModelName(e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="block text-sm font-medium text-slate-700">
                      Accountable owner
                    </label>
                    <Input
                      placeholder="e.g. Platform Team"
                      value={modelOwner}
                      onChange={(e) => setModelOwner(e.target.value)}
                    />
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white p-4">
                    <div className="flex items-start gap-3">
                      <Bot className="h-5 w-5 text-slate-400 mt-0.5" />
                      <div>
                        <div className="text-sm font-medium text-slate-900">
                          Registered model
                        </div>
                        <p className="text-xs text-slate-500">
                          The model is added to your inventory and assigned an
                          owner.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </CardContent>
              <CardContent className="p-6 border-t border-slate-200">
                <div className="flex items-center justify-between">
                  <Button variant="outline" onClick={prev}>Back</Button>
                  <Button
                    disabled={!modelName || !modelOwner}
                    onClick={next}
                    className="bg-sky-700 text-white hover:bg-sky-800 shadow-sm hover:shadow-md"
                  >
                    Continue <ChevronRight className="ml-2 h-4 w-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {step.id === "policy" && (
            <Card className="border-slate-200 shadow-sm">
              <CardContent className="p-6">
                <div className="space-y-5">
                  <div className="space-y-2">
                    <label className="block text-sm font-medium text-slate-700">
                      Choose a policy template
                    </label>
                    <p className="text-xs text-slate-500">
                      This rule will be enforced on your registered model.
                    </p>
                  </div>
                  <div className="grid gap-3">
                    {POLICY_TEMPLATES.map((p, i) => (
                      <div
                        key={i}
                        className={cn(
                          "flex items-start gap-3 rounded-lg border p-3 transition-colors hover:bg-slate-50 cursor-pointer select-none",
                          policyIdx === i
                            ? "border-sky-700 bg-sky-50"
                            : "border-slate-200 bg-white",
                        )}
                        onClick={() => setPolicyIdx(i)}
                      >
                        <div className={cn("shrink-0", policyIdx === i ? "bg-sky-700 text-white" : "bg-slate-100 text-slate-400")}>
                          <ShieldCheck className="h-4 w-4" />
                        </div>
                        <div>
                          <div className="text-sm font-medium text-slate-900 leading-tight">
                            {p.title}
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5">{p.desc}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </CardContent>
              <CardContent className="p-6 border-t border-slate-200">
                <div className="flex items-center justify-between">
                  <Button variant="outline" onClick={prev}>Back</Button>
                  <Button
                    onClick={next}
                    className="bg-sky-700 text-white hover:bg-sky-800 shadow-sm hover:shadow-md"
                  >
                    Apply policy <ChevronRight className="ml-2 h-4 w-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {step.id === "review" && (
            <Card className="border-slate-200 shadow-sm">
              <CardContent className="p-6">
                <div className="flex items-center gap-3 mb-6">
                  <CheckCircle className="h-8 w-8 text-emerald-500" />
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">
                      Setup complete
                    </h2>
                    <p className="text-sm text-slate-500">
                      Your AI estate is under governance.
                    </p>
                  </div>
                </div>
                <div className="grid gap-4 sm:grid-cols-2 mb-6">
                  {[
                    { label: "Organization", value: orgName || "—" },
                    { label: "Environment", value: envType === "demo" ? "Demo (sample data)" : envName || "—" },
                    { label: "Model", value: modelName || "—" },
                    { label: "Owner", value: modelOwner || "—" },
                    { label: "Policy", value: POLICY_TEMPLATES[policyIdx].title },
                    { label: "Status", value: "Governed" },
                  ].map((item) => (
                    <div key={item.label} className="rounded-lg border border-slate-200 bg-white p-4">
                      <div className="text-[10px] font-semibold text-slate-500 uppercase">
                        {item.label}
                      </div>
                      <div className="text-sm font-medium text-slate-900">
                        {item.value}
                      </div>
                    </div>
                  ))}
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-900 p-5 text-slate-100">
                  <div className="flex items-center justify-between mb-4">
                    <div className="text-sm font-medium">Model health</div>
                    <span className="text-xs font-medium text-emerald-400">Good</span>
                  </div>
                  <div className="h-1 w-full rounded-full bg-slate-700 overflow-hidden mb-3">
                    <div className="h-full bg-emerald-500 w-[94%]" />
                  </div>
                  <div className="flex items-center justify-between mb-4">
                    <div className="text-sm font-medium">Monthly cost</div>
                    <span className="text-xs font-medium text-amber-400">$2,140</span>
                  </div>
                  <div className="h-1 w-full rounded-full bg-slate-700 overflow-hidden mb-3">
                    <div className="h-full bg-amber-500 w-[35%]" />
                  </div>
                </div>
              </CardContent>
              <CardContent className="p-6 border-t border-slate-200">
                <div className="flex items-center justify-between gap-3">
                  <Button variant="outline" onClick={() => navigate("/dashboard")} className="flex-1">
                    Go to dashboard <ExternalLink className="ml-2 h-4 w-4" />
                  </Button>
                  <Button
                    onClick={() => navigate("/models-agents")}
                    className="flex-1 bg-sky-700 text-white hover:bg-sky-800 shadow-sm hover:shadow-md"
                  >
                    Manage models <Play className="ml-2 h-4 w-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          <p className="mt-8 text-center text-xs text-slate-400">
            You can skip setup and explore the demo at any time.
          </p>
        </div>
      </div>
    </div>
  );
}

export default Onboarding;
