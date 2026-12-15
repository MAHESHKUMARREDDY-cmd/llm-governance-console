import { useEffect, useState } from "react";
import { CheckCircle2, X } from "lucide-react";
import { KIND_LABEL, fmtGB } from "./data";
import type { StackRowData } from "./StackPanel";
import type { StackTotals } from "./data";

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EC4899] focus-visible:ring-offset-2 focus-visible:ring-offset-[#141826]";

type PolicyFormat = "json" | "yaml";

interface PolicyService {
  name: string;
  type: string;
  port?: number;
  replicas: number;
  policy: string;
  vramGB: number;
  ramGB: number;
}

interface GovernancePolicy {
  apiVersion: string;
  kind: string;
  metadata: { name: string; deployedAt: string };
  spec: {
    telemetry: { external: string; airGapped: boolean };
    totals: { vramGB: number; ramGB: number; loadPercent: number; compliance: string };
    services: PolicyService[];
  };
}

function buildPolicy(entries: StackRowData[], totals: StackTotals): GovernancePolicy {
  return {
    apiVersion: "governance.local/v1",
    kind: "GovernancePolicy",
    metadata: {
      name: "active-governance-stack",
      deployedAt: new Date().toISOString(),
    },
    spec: {
      telemetry: { external: "blocked", airGapped: true },
      totals: {
        vramGB: totals.vramGB,
        ramGB: totals.ramGB,
        loadPercent: totals.loadPercent,
        compliance: totals.compliance,
      },
      services: entries.map(({ item, replicas, policy }) => ({
        name: item.name,
        type: KIND_LABEL[item.tab],
        ...(item.port ? { port: item.port } : {}),
        replicas,
        policy,
        vramGB: item.vramGB,
        ramGB: item.ramGB,
      })),
    },
  };
}

function toYaml(policy: GovernancePolicy): string {
  const lines: string[] = [
    `apiVersion: ${policy.apiVersion}`,
    `kind: ${policy.kind}`,
    "metadata:",
    `  name: ${policy.metadata.name}`,
    `  deployedAt: "${policy.metadata.deployedAt}"`,
    "spec:",
    "  telemetry:",
    `    external: ${policy.spec.telemetry.external}`,
    `    airGapped: ${policy.spec.telemetry.airGapped}`,
    "  totals:",
    `    vramGB: ${policy.spec.totals.vramGB}`,
    `    ramGB: ${policy.spec.totals.ramGB}`,
    `    loadPercent: ${policy.spec.totals.loadPercent}`,
    `    compliance: ${policy.spec.totals.compliance}`,
    "  services:",
  ];
  for (const svc of policy.spec.services) {
    lines.push(`    - name: ${svc.name}`);
    lines.push(`      type: ${svc.type}`);
    if (svc.port) lines.push(`      port: ${svc.port}`);
    lines.push(`      replicas: ${svc.replicas}`);
    lines.push(`      policy: ${svc.policy}`);
    lines.push(`      vramGB: ${svc.vramGB}`);
    lines.push(`      ramGB: ${svc.ramGB}`);
  }
  return lines.join("\n");
}

interface DeployModalProps {
  open: boolean;
  entries: StackRowData[];
  totals: StackTotals;
  onClose: () => void;
}

export function DeployModal({ open, entries, totals, onClose }: DeployModalProps) {
  const [format, setFormat] = useState<PolicyFormat>("json");
  const [confirmed, setConfirmed] = useState(false);

  useEffect(() => {
    if (open) {
      setConfirmed(false);
      setFormat("json");
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const policy = buildPolicy(entries, totals);
  const preview = format === "json" ? JSON.stringify(policy, null, 2) : toYaml(policy);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close deploy dialog"
        tabIndex={-1}
        onClick={onClose}
        className="absolute inset-0 cursor-default bg-black/70 backdrop-blur-sm"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="deploy-title"
        className="relative flex max-h-[88vh] w-full max-w-2xl animate-slide-up flex-col rounded-3xl border border-white/10 shadow-[inset_0_1px_0_rgba(255,255,255,0.10),0_32px_90px_rgba(0,0,0,0.65)]"
        style={{
          background:
            "linear-gradient(180deg, rgba(29,34,50,0.97) 0%, rgba(17,20,31,0.97) 100%)",
          backdropFilter: "blur(24px)",
        }}
      >
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4">
          <h2 id="deploy-title" className="text-base font-semibold text-[#F8FAFC]">
            Deploy Governance Policy
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            autoFocus
            className={`flex h-8 w-8 items-center justify-center rounded-lg text-[#94A3B8] transition-colors hover:bg-white/10 hover:text-white ${FOCUS_RING}`}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {confirmed ? (
          <div className="px-5 py-10 text-center">
            <CheckCircle2 className="mx-auto h-12 w-12 text-[#10B981]" aria-hidden="true" />
            <p className="mt-4 text-lg font-semibold text-[#F8FAFC]">Governance policy deployed</p>
            <p className="mx-auto mt-1 max-w-sm text-sm text-[#94A3B8]">
              {entries.length} service{entries.length === 1 ? "" : "s"} enforced with external
              telemetry blocked (air-gapped).
            </p>
            <p className="mt-4 font-mono text-xs text-[#CBD5E1]">
              VRAM {fmtGB(totals.vramGB)} · RAM {fmtGB(totals.ramGB)} ·{" "}
              {totals.loadPercent.toFixed(1)}% Load • {totals.compliance}
            </p>
          </div>
        ) : (
          <>
            <div className="px-5 pt-4">
              <div className="inline-flex rounded-full border border-white/10 bg-white/5 p-1" role="tablist" aria-label="Policy format">
                {(["json", "yaml"] as PolicyFormat[]).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    role="tab"
                    aria-selected={format === fmt}
                    onClick={() => setFormat(fmt)}
                    className={`rounded-full px-4 py-1.5 font-mono text-xs font-bold uppercase tracking-wide transition-colors ${
                      format === fmt
                        ? "bg-[#EC4899] text-white"
                        : "text-[#94A3B8] hover:text-white"
                    } ${FOCUS_RING}`}
                  >
                    {fmt}
                  </button>
                ))}
              </div>
            </div>
            <div className="overflow-y-auto px-5 py-4">
              <pre
                aria-label={`${format.toUpperCase()} policy preview`}
                className="overflow-auto rounded-xl border border-white/10 bg-black/40 p-4 font-mono text-xs leading-relaxed text-[#CBD5E1]"
              >
                {preview}
              </pre>
              <p className="mt-3 font-mono text-xs text-[#94A3B8]">
                VRAM {fmtGB(totals.vramGB)} · RAM {fmtGB(totals.ramGB)} ·{" "}
                {totals.loadPercent.toFixed(1)}% Load • {totals.compliance}
              </p>
            </div>
          </>
        )}

        <div className="flex items-center justify-end gap-2 border-t border-white/[0.08] px-5 py-4">
          {confirmed ? (
            <button
              type="button"
              onClick={onClose}
              className={`rounded-full bg-white/[0.07] px-5 py-2.5 text-sm font-semibold text-[#F8FAFC] ring-1 ring-inset ring-white/15 transition-colors hover:bg-white/[0.12] ${FOCUS_RING}`}
            >
              Close
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onClose}
                className={`rounded-full px-5 py-2.5 text-sm font-semibold text-[#94A3B8] transition-colors hover:bg-white/[0.06] hover:text-white ${FOCUS_RING}`}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => setConfirmed(true)}
                className={`rounded-full bg-gradient-to-r from-[#EC4899] to-[#F43F5E] px-5 py-2.5 text-sm font-bold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35),inset_0_-3px_0_rgba(0,0,0,0.22),0_8px_26px_rgba(236,72,153,0.4)] transition-all hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.35),inset_0_-3px_0_rgba(0,0,0,0.22),0_10px_32px_rgba(236,72,153,0.55)] active:translate-y-0.5 active:shadow-[inset_0_1px_0_rgba(255,255,255,0.35),inset_0_-1px_0_rgba(0,0,0,0.22),0_5px_16px_rgba(236,72,153,0.4)] motion-reduce:active:translate-y-0 ${FOCUS_RING}`}
              >
                Confirm deploy
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
