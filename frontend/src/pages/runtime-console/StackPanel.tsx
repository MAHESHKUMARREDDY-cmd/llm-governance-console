import {
  ArrowRight,
  Layers,
  Loader2,
  Minus,
  Plus,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import {
  KIND_LABEL,
  MAX_REPLICAS,
  fmtGB,
  type PolicyMode,
  type ResourceItem,
  type StackTotals,
} from "./data";

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EC4899] focus-visible:ring-offset-2 focus-visible:ring-offset-[#141826]";

export interface StackRowData {
  item: ResourceItem;
  replicas: number;
  policy: PolicyMode;
}

interface StackPanelProps {
  entries: StackRowData[];
  totals: StackTotals;
  deploying: boolean;
  onIncrement: (itemId: string) => void;
  onDecrement: (itemId: string) => void;
  onDetach: (itemId: string) => void;
  onLoadDefault: () => void;
  onDeploy: () => void;
}

function shortFootprint(item: ResourceItem): string {
  return item.vramGB > 0 ? fmtGB(item.vramGB) : fmtGB(item.ramGB);
}

export function StackPanel({
  entries,
  totals,
  deploying,
  onIncrement,
  onDecrement,
  onDetach,
  onLoadDefault,
  onDeploy,
}: StackPanelProps) {
  const totalReplicas = entries.reduce((sum, e) => sum + e.replicas, 0);
  const empty = entries.length === 0;

  return (
    <section
      aria-labelledby="stack-heading"
      className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-gradient-to-b from-white/[0.05] to-white/[0.02] p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),inset_0_-1px_0_rgba(0,0,0,0.25),0_16px_40px_-16px_rgba(0,0,0,0.55)]"
    >
      {/* Top-light accent edge — separates the panel from the page plane. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-pink-400/70 to-transparent"
      />
      <div className="flex items-center justify-between gap-3">
        <h2 id="stack-heading" className="flex items-center gap-2 text-base font-semibold text-[#F8FAFC]">
          <Layers className="h-5 w-5 text-[#EC4899]" aria-hidden="true" />
          Active Governance Stack
        </h2>
        <span
          className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 font-mono text-[11px] font-semibold text-[#CBD5E1]"
          aria-label={`${entries.length} services attached, ${totalReplicas} total replicas`}
        >
          {entries.length} attached
        </span>
      </div>

      {empty ? (
        <div className="mt-5 rounded-xl border border-dashed border-white/15 bg-white/[0.02] px-4 py-10 text-center">
          <Layers className="mx-auto h-8 w-8 text-[#94A3B8]" aria-hidden="true" />
          <p className="mt-3 text-sm font-medium text-[#F8FAFC]">No services attached yet</p>
          <p className="mx-auto mt-1 max-w-[240px] text-xs leading-relaxed text-[#94A3B8]">
            Attach models, VMs, or MCP servers from the catalog to build your governance stack.
          </p>
          <button
            type="button"
            onClick={onLoadDefault}
            className={`mt-4 inline-flex items-center gap-1.5 rounded-full bg-white/[0.07] px-4 py-2 text-sm font-semibold text-[#F8FAFC] ring-1 ring-inset ring-white/15 transition-colors hover:bg-[#EC4899] ${FOCUS_RING}`}
          >
            <Plus className="h-4 w-4" aria-hidden="true" /> Load Default Profile
          </button>
        </div>
      ) : (
        <ul className="mt-4 space-y-2.5">
          {entries.map(({ item, replicas, policy }) => (
            <li
              key={item.id}
              className="rounded-xl border border-white/[0.07] bg-gradient-to-b from-white/[0.05] to-white/[0.02] px-3.5 py-3 shadow-[inset_0_1px_2px_rgba(0,0,0,0.30),inset_0_1px_0_rgba(255,255,255,0.05)] transition-all duration-200 hover:border-white/[0.14] hover:bg-white/[0.06] motion-reduce:transition-none"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#F8FAFC]" title={item.name}>
                    {item.name}
                  </p>
                  <p className="mt-0.5 truncate font-mono text-[11px] text-[#94A3B8]">
                    {KIND_LABEL[item.tab]}: {item.name}
                    {item.port ? ` — Port ${item.port}` : ""} • {shortFootprint(item)}
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
                    policy === "sandboxed"
                      ? "bg-[#EC4899]/15 text-[#F9A8D4] ring-1 ring-inset ring-[#EC4899]/40"
                      : "bg-white/[0.06] text-[#CBD5E1] ring-1 ring-inset ring-white/10"
                  }`}
                >
                  {policy === "sandboxed" ? "SANDBOXED" : "READ-ONLY"}
                </span>
              </div>

              <div className="mt-2.5 flex items-center justify-between">
                <div className="flex items-center gap-1.5" role="group" aria-label={`Replicas for ${item.name}`}>
                  <button
                    type="button"
                    onClick={() => onDecrement(item.id)}
                    disabled={replicas <= 1}
                    aria-label={`Decrease replicas for ${item.name}`}
                    className={`flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-[#F8FAFC] shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_2px_8px_rgba(0,0,0,0.35)] transition-all hover:bg-white/10 active:translate-y-px motion-reduce:active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-35 disabled:shadow-none ${FOCUS_RING}`}
                  >
                    <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <span
                    className="w-7 text-center font-mono text-sm font-semibold text-[#F8FAFC]"
                    aria-live="polite"
                    aria-label={`${replicas} replicas`}
                  >
                    {replicas}
                  </span>
                  <button
                    type="button"
                    onClick={() => onIncrement(item.id)}
                    disabled={replicas >= MAX_REPLICAS}
                    aria-label={`Increase replicas for ${item.name}`}
                    className={`flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-[#F8FAFC] shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_2px_8px_rgba(0,0,0,0.35)] transition-all hover:bg-white/10 active:translate-y-px motion-reduce:active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-35 disabled:shadow-none ${FOCUS_RING}`}
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => onDetach(item.id)}
                  aria-label={`Detach ${item.name} from stack`}
                  className={`flex h-7 w-7 items-center justify-center rounded-lg text-rose-300 transition-colors hover:bg-rose-500/15 ${FOCUS_RING}`}
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <dl className="mt-5 space-y-2.5 border-t border-white/[0.08] pt-4 text-sm">
        <div className="flex items-baseline justify-between gap-3">
          <dt className="text-[#94A3B8]">Allocated VRAM</dt>
          <dd className="font-mono font-semibold text-[#F8FAFC]">{fmtGB(totals.vramGB)}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-3">
          <dt className="text-[#94A3B8]">Allocated RAM</dt>
          <dd className="font-mono font-semibold text-[#F8FAFC]">{fmtGB(totals.ramGB)}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-3">
          <dt className="text-[#94A3B8]">External Telemetry</dt>
          <dd className="inline-flex items-center gap-1.5 font-mono text-xs font-bold tracking-wide text-[#10B981]">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" /> BLOCKED (AIR-GAPPED)
          </dd>
        </div>
        <div className="flex items-baseline justify-between gap-3">
          <dt className="text-[#94A3B8]">Governance Risk Score / Total Load</dt>
          <dd className="font-mono text-base font-bold text-[#EC4899]">
            {totals.loadPercent.toFixed(1)}% Load • {totals.compliance}
          </dd>
        </div>
      </dl>

      <button
        type="button"
        onClick={onDeploy}
        disabled={empty || deploying}
        aria-describedby={empty ? "deploy-hint" : undefined}
        className={`mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#EC4899] to-[#F43F5E] py-3 text-sm font-bold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35),inset_0_-3px_0_rgba(0,0,0,0.22),0_10px_30px_rgba(236,72,153,0.35)] transition-all hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.35),inset_0_-3px_0_rgba(0,0,0,0.22),0_12px_36px_rgba(236,72,153,0.5)] active:translate-y-0.5 active:shadow-[inset_0_1px_0_rgba(255,255,255,0.35),inset_0_-1px_0_rgba(0,0,0,0.22),0_6px_18px_rgba(236,72,153,0.35)] motion-reduce:active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none ${FOCUS_RING}`}
      >
        {deploying ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Deploying policy…
          </>
        ) : (
          <>
            Deploy Governance Policy <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </>
        )}
      </button>
      {empty && (
        <p id="deploy-hint" className="mt-2 text-center text-xs text-[#94A3B8]">
          Attach at least one service to deploy a policy.
        </p>
      )}
    </section>
  );
}
