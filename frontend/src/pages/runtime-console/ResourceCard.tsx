import { BrainCircuit, Server, Blocks, ScrollText, Plus, Check } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { PointerEvent as ReactPointerEvent } from "react";
import type { PolicyMode, ResourceItem, TabId } from "./data";

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EC4899] focus-visible:ring-offset-2 focus-visible:ring-offset-[#141826]";

const TAB_ICON: Record<TabId, LucideIcon> = {
  models: BrainCircuit,
  vms: Server,
  mcp: Blocks,
  audit: ScrollText,
};

const TAB_ACCENT: Record<TabId, string> = {
  models: "from-[#EC4899] to-[#F43F5E]",
  vms: "from-[#6366F1] to-[#8B5CF6]",
  mcp: "from-[#06B6D4] to-[#6366F1]",
  audit: "from-[#F59E0B] to-[#EC4899]",
};

interface ResourceCardProps {
  item: ResourceItem;
  policy: PolicyMode;
  attachedReplicas: number;
  onTogglePolicy: (itemId: string) => void;
  onAttach: (itemId: string) => void;
}

export function ResourceCard({
  item,
  policy,
  attachedReplicas,
  onTogglePolicy,
  onAttach,
}: ResourceCardProps) {
  const Icon = TAB_ICON[item.tab];
  const running = item.status === "Running";
  const sandboxed = policy === "sandboxed";

  // Subtle pointer-tracked tilt (±3.5°) with a specular highlight that follows
  // the cursor via --mx/--my. Mouse-only and disabled for reduced-motion users.
  const handlePointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    if (event.pointerType !== "mouse") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const px = (event.clientX - rect.left) / rect.width;
    const py = (event.clientY - rect.top) / rect.height;
    const rotateY = ((px - 0.5) * 7).toFixed(2);
    const rotateX = ((0.5 - py) * 7).toFixed(2);
    event.currentTarget.style.transform = `perspective(900px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) translateY(-2px)`;
    event.currentTarget.style.setProperty("--mx", `${px * 100}%`);
    event.currentTarget.style.setProperty("--my", `${py * 100}%`);
  };

  const handlePointerLeave = (event: ReactPointerEvent<HTMLElement>) => {
    event.currentTarget.style.transform = "";
  };

  return (
    <article
      aria-label={`${item.name}, ${item.status}`}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      style={{ transformStyle: "preserve-3d" }}
      className={`group relative flex h-full animate-fade-in flex-col rounded-2xl border border-white/[0.08] bg-gradient-to-b from-white/[0.07] to-white/[0.02] p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.09),inset_0_-1px_0_rgba(0,0,0,0.25),0_10px_28px_-12px_rgba(0,0,0,0.55)] transition-all duration-200 hover:border-white/[0.18] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.12),inset_0_-1px_0_rgba(0,0,0,0.25),0_20px_40px_-12px_rgba(0,0,0,0.65)] motion-reduce:transition-none ${
        attachedReplicas > 0 ? "ring-1 ring-inset ring-emerald-400/25" : ""
      }`}
    >
      <div className="flex items-start justify-between gap-3" style={{ transformStyle: "preserve-3d" }}>
        <span
          aria-hidden="true"
          style={{ transform: "translateZ(26px)" }}
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${TAB_ACCENT[item.tab]} text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_8px_18px_-6px_rgba(0,0,0,0.6)]`}
        >
          <Icon className="h-5 w-5" strokeWidth={1.8} />
        </span>
        <span
          style={{ transform: "translateZ(18px)" }}
          className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold tracking-wide ${
            running
              ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-300"
              : "border-white/10 bg-white/5 text-[#CBD5E1]"
          }`}
        >
          <span
            aria-hidden="true"
            className={`h-1.5 w-1.5 rounded-full ${running ? "animate-pulse bg-emerald-400" : "bg-slate-400"}`}
          />
          {item.status.toUpperCase()}
        </span>
      </div>

      <h3 className="mt-3 truncate text-[15px] font-semibold text-[#F8FAFC]" style={{ transform: "translateZ(14px)" }} title={item.name}>
        {item.name}
      </h3>
      <p className="mt-0.5 truncate text-xs text-[#94A3B8]" style={{ transform: "translateZ(10px)" }} title={item.detail}>
        {item.detail}
      </p>
      <p className="mt-2 font-mono text-xs font-medium text-[#CBD5E1]" style={{ transform: "translateZ(10px)" }}>{item.footprintLabel}</p>

      <div className="mt-auto flex items-center justify-between gap-2 pt-4" style={{ transform: "translateZ(12px)" }}>
        <button
          type="button"
          role="switch"
          aria-checked={sandboxed}
          aria-label={`Policy for ${item.name}: ${sandboxed ? "Sandboxed" : "Read-Only"}. Activate to toggle.`}
          onClick={() => onTogglePolicy(item.id)}
          className={`group inline-flex items-center gap-2 rounded-full ${FOCUS_RING}`}
        >
          <span
            aria-hidden="true"
            className={`relative h-5 w-9 shrink-0 rounded-full shadow-[inset_0_1px_3px_rgba(0,0,0,0.35)] transition-colors ${
              sandboxed ? "bg-[#EC4899]" : "bg-white/15 group-hover:bg-white/25"
            }`}
          >
            <span
              className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${
                sandboxed ? "left-[18px]" : "left-0.5"
              }`}
            />
          </span>
          <span className="font-mono text-[10px] font-semibold tracking-wide text-[#94A3B8]">
            {sandboxed ? "SANDBOXED" : "READ-ONLY"}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onAttach(item.id)}
          aria-label={
            attachedReplicas > 0
              ? `${item.name} attached with ${attachedReplicas} replica${attachedReplicas === 1 ? "" : "s"}. Activate to add a replica.`
              : `Attach ${item.name} to session`
          }
          className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold transition-all active:translate-y-px motion-reduce:active:translate-y-0 ${FOCUS_RING} ${
            attachedReplicas > 0
              ? "bg-[#10B981]/15 text-emerald-300 ring-1 ring-inset ring-emerald-400/40 hover:bg-[#10B981]/25"
              : "bg-white/[0.07] text-[#F8FAFC] ring-1 ring-inset ring-white/10 hover:bg-[#EC4899] hover:ring-[#EC4899]"
          }`}
        >
          {attachedReplicas > 0 ? (
            <>
              <Check className="h-3.5 w-3.5" aria-hidden="true" /> Attached ×{attachedReplicas}
            </>
          ) : (
            <>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Attach to Session
            </>
          )}
        </button>
      </div>

      {/* Cursor-tracking specular highlight — light source follows the pointer. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-2xl opacity-0 transition-opacity duration-200 group-hover:opacity-100"
        style={{
          background:
            "radial-gradient(420px circle at var(--mx, 50%) var(--my, 50%), rgba(255,255,255,0.10), transparent 45%)",
        }}
      />
    </article>
  );
}
