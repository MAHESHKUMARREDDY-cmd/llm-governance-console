export type TabId = "models" | "vms" | "mcp" | "audit";
export type PolicyMode = "read-only" | "sandboxed";
export type ResourceStatus = "Running" | "Standby";

export interface ResourceItem {
  id: string;
  tab: TabId;
  name: string;
  detail: string;
  status: ResourceStatus;
  vramGB: number;
  ramGB: number;
  /** e.g. "42.5 GB VRAM" — derived at seed time via fmt helpers below. */
  footprintLabel: string;
  port?: number;
  defaultPolicy: PolicyMode;
}

export interface StackEntry {
  itemId: string;
  replicas: number;
}

/** Strict 1-decimal math guard: 19.8 + 0.4 must read 20.2, never 20.200000000000003. */
export const round1 = (value: number): number => Number(value.toFixed(1));

export const fmtGB = (value: number): string => `${round1(value).toFixed(1)} GB`;

export const VRAM_CAPACITY_GB = 96;
export const RAM_CAPACITY_GB = 128;
export const MAX_REPLICAS = 9;

export interface StackTotals {
  vramGB: number;
  ramGB: number;
  /** 0–100, one decimal. Mean of VRAM and RAM utilisation. */
  loadPercent: number;
  compliance: "Compliant" | "Elevated" | "Critical";
}

export function computeTotals(
  entries: Array<{ item: ResourceItem; replicas: number }>,
): StackTotals {
  const vramGB = round1(entries.reduce((sum, e) => sum + e.item.vramGB * e.replicas, 0));
  const ramGB = round1(entries.reduce((sum, e) => sum + e.item.ramGB * e.replicas, 0));
  const loadPercent = round1(
    Math.min(100, ((vramGB / VRAM_CAPACITY_GB) * 100 + (ramGB / RAM_CAPACITY_GB) * 100) / 2),
  );
  const compliance: StackTotals["compliance"] =
    loadPercent <= 75 ? "Compliant" : loadPercent <= 90 ? "Elevated" : "Critical";
  return { vramGB, ramGB, loadPercent, compliance };
}

export const KIND_LABEL: Record<TabId, string> = {
  models: "Ollama",
  vms: "VM",
  mcp: "MCP",
  audit: "Audit Stream",
};

const item = (
  rest: Omit<ResourceItem, "footprintLabel"> & { footprintLabel?: string },
): ResourceItem => ({
  ...rest,
  footprintLabel:
    rest.footprintLabel ??
    (rest.vramGB > 0 ? `${fmtGB(rest.vramGB)} VRAM` : `${fmtGB(rest.ramGB)} RAM`),
});

export const CATALOG: Record<TabId, ResourceItem[]> = {
  models: [
    item({ id: "llama-3.3-70b", tab: "models", name: "Llama-3.3-70B-Q4", detail: "Q4_K_M · 70B params", status: "Running", vramGB: 42.5, ramGB: 6.5, port: 11434, defaultPolicy: "read-only" }),
    item({ id: "qwen-2.5-coder-32b", tab: "models", name: "Qwen-2.5-Coder-32B", detail: "Q4_K_M · 32B params", status: "Running", vramGB: 19.8, ramGB: 4.2, port: 11434, defaultPolicy: "sandboxed" }),
    item({ id: "deepseek-r1-14b", tab: "models", name: "DeepSeek-R1-14B", detail: "Q4_K_M · 14B reasoning", status: "Running", vramGB: 9.1, ramGB: 3.4, port: 11434, defaultPolicy: "read-only" }),
    item({ id: "codestral-22b", tab: "models", name: "Codestral-22B", detail: "Q4_K_M · 22B code", status: "Running", vramGB: 13.6, ramGB: 3.9, port: 11434, defaultPolicy: "sandboxed" }),
    item({ id: "mistral-nemo-12b", tab: "models", name: "Mistral-Nemo-12B", detail: "Q4_K_M · 12B params", status: "Standby", vramGB: 7.4, ramGB: 2.8, port: 11434, defaultPolicy: "read-only" }),
    item({ id: "phi-3.5-mini", tab: "models", name: "Phi-3.5-Mini-3.8B", detail: "Q4_K_M · 3.8B params", status: "Standby", vramGB: 2.4, ramGB: 1.1, port: 11434, defaultPolicy: "read-only" }),
  ],
  vms: [
    item({ id: "gov-worker-01", tab: "vms", name: "gov-worker-01", detail: "KVM · Ubuntu 24.04", status: "Running", vramGB: 0, ramGB: 32, footprintLabel: "8 vCPU · 32 GB RAM", defaultPolicy: "read-only" }),
    item({ id: "gov-worker-02", tab: "vms", name: "gov-worker-02", detail: "KVM · Ubuntu 24.04", status: "Running", vramGB: 0, ramGB: 32, footprintLabel: "8 vCPU · 32 GB RAM", defaultPolicy: "read-only" }),
    item({ id: "inference-gpu-01", tab: "vms", name: "inference-gpu-01", detail: "KVM · GPU passthrough", status: "Running", vramGB: 24, ramGB: 64, footprintLabel: "16 vCPU · 64 GB RAM", defaultPolicy: "sandboxed" }),
    item({ id: "sandbox-eval-01", tab: "vms", name: "sandbox-eval-01", detail: "KVM · ephemeral eval", status: "Standby", vramGB: 0, ramGB: 16, footprintLabel: "4 vCPU · 16 GB RAM", defaultPolicy: "sandboxed" }),
    item({ id: "partner-gateway-01", tab: "vms", name: "partner-gateway-01", detail: "KVM · reverse proxy", status: "Running", vramGB: 0, ramGB: 16, footprintLabel: "4 vCPU · 16 GB RAM", defaultPolicy: "read-only" }),
    item({ id: "audit-archive-01", tab: "vms", name: "audit-archive-01", detail: "KVM · cold storage", status: "Standby", vramGB: 0, ramGB: 8, footprintLabel: "2 vCPU · 8 GB RAM", defaultPolicy: "read-only" }),
  ],
  mcp: [
    item({ id: "freee-mcp", tab: "mcp", name: "freee-mcp", detail: "8 tools · finance · stdio", status: "Running", vramGB: 0, ramGB: 0.3, port: 3001, footprintLabel: "8 tools · 0.3 GB RAM", defaultPolicy: "read-only" }),
    item({ id: "github-mcp", tab: "mcp", name: "github-mcp", detail: "12 tools · repositories", status: "Running", vramGB: 0, ramGB: 0.5, port: 3002, footprintLabel: "12 tools · 0.5 GB RAM", defaultPolicy: "read-only" }),
    item({ id: "postgres-mcp", tab: "mcp", name: "postgres-mcp", detail: "9 tools · read-only DSN", status: "Running", vramGB: 0, ramGB: 0.6, port: 3003, footprintLabel: "9 tools · 0.6 GB RAM", defaultPolicy: "read-only" }),
    item({ id: "k8s-mcp", tab: "mcp", name: "k8s-mcp", detail: "14 tools · cluster ops", status: "Running", vramGB: 0, ramGB: 0.8, port: 3004, footprintLabel: "14 tools · 0.8 GB RAM", defaultPolicy: "sandboxed" }),
    item({ id: "filesystem-mcp", tab: "mcp", name: "filesystem-mcp", detail: "6 tools · scoped roots", status: "Standby", vramGB: 0, ramGB: 0.2, port: 3005, footprintLabel: "6 tools · 0.2 GB RAM", defaultPolicy: "sandboxed" }),
    item({ id: "slack-mcp", tab: "mcp", name: "slack-mcp", detail: "5 tools · notifications", status: "Standby", vramGB: 0, ramGB: 0.4, port: 3006, footprintLabel: "5 tools · 0.4 GB RAM", defaultPolicy: "read-only" }),
  ],
  audit: [
    item({ id: "auth-decisions", tab: "audit", name: "auth-decisions", detail: "12,408 events · 30d retention", status: "Running", vramGB: 0, ramGB: 0.2, footprintLabel: "1.2 GB retained", defaultPolicy: "read-only" }),
    item({ id: "policy-evaluations", tab: "audit", name: "policy-evaluations", detail: "48,210 events · 30d retention", status: "Running", vramGB: 0, ramGB: 0.3, footprintLabel: "2.8 GB retained", defaultPolicy: "read-only" }),
    item({ id: "mcp-tool-calls", tab: "audit", name: "mcp-tool-calls", detail: "8,930 events · 14d retention", status: "Running", vramGB: 0, ramGB: 0.2, footprintLabel: "0.9 GB retained", defaultPolicy: "read-only" }),
    item({ id: "vm-lifecycle", tab: "audit", name: "vm-lifecycle", detail: "3,104 events · 30d retention", status: "Running", vramGB: 0, ramGB: 0.2, footprintLabel: "0.6 GB retained", defaultPolicy: "read-only" }),
    item({ id: "rbac-grant-changes", tab: "audit", name: "rbac-grant-changes", detail: "312 events · 90d retention", status: "Standby", vramGB: 0, ramGB: 0.1, footprintLabel: "0.1 GB retained", defaultPolicy: "read-only" }),
    item({ id: "billing-approvals", tab: "audit", name: "billing-approvals", detail: "96 events · 90d retention", status: "Standby", vramGB: 0, ramGB: 0.1, footprintLabel: "0.1 GB retained", defaultPolicy: "read-only" }),
  ],
};

export const ALL_ITEMS: ResourceItem[] = Object.values(CATALOG).flat();
export const ITEM_BY_ID: Record<string, ResourceItem> = Object.fromEntries(
  ALL_ITEMS.map((entry) => [entry.id, entry]),
);

/** Ids attached by the "Load Default Profile" empty-state action. */
export const DEFAULT_PROFILE_IDS = ["qwen-2.5-coder-32b", "gov-worker-01", "freee-mcp"];

export const TABS: Array<{ id: TabId; label: string }> = [
  { id: "models", label: "Ollama Models" },
  { id: "vms", label: "VM Instances" },
  { id: "mcp", label: "MCP Servers" },
  { id: "audit", label: "Audit Logs" },
];
