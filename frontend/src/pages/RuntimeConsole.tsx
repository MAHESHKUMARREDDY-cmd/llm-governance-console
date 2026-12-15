import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Search, SearchX, X } from "lucide-react";
import {
  ALL_ITEMS,
  CATALOG,
  DEFAULT_PROFILE_IDS,
  ITEM_BY_ID,
  MAX_REPLICAS,
  TABS,
  computeTotals,
  type PolicyMode,
  type StackEntry,
  type TabId,
} from "./runtime-console/data";
import { ResourceCard } from "./runtime-console/ResourceCard";
import { StackPanel, type StackRowData } from "./runtime-console/StackPanel";
import { DeployModal } from "./runtime-console/DeployModal";

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EC4899] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B0D14]";

export function RuntimeConsole() {
  const [activeTab, setActiveTab] = useState<TabId>("models");
  const [query, setQuery] = useState("");
  const [policies, setPolicies] = useState<Record<string, PolicyMode>>(() =>
    Object.fromEntries(ALL_ITEMS.map((entry) => [entry.id, entry.defaultPolicy])),
  );
  const [stack, setStack] = useState<StackEntry[]>([]);
  const [deploying, setDeploying] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const deployTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (deployTimer.current) clearTimeout(deployTimer.current);
    },
    [],
  );

  const entries: StackRowData[] = useMemo(
    () =>
      stack
        .map((entry) => {
          const item = ITEM_BY_ID[entry.itemId];
          return item
            ? { item, replicas: entry.replicas, policy: policies[item.id] ?? item.defaultPolicy }
            : null;
        })
        .filter((entry): entry is StackRowData => entry !== null),
    [stack, policies],
  );

  const totals = useMemo(() => computeTotals(entries), [entries]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const items = CATALOG[activeTab];
    if (!needle) return items;
    return items.filter((item) =>
      `${item.name} ${item.detail} ${item.port ?? ""} ${item.footprintLabel}`
        .toLowerCase()
        .includes(needle),
    );
  }, [activeTab, query]);

  const replicasById = useMemo(
    () => new Map(stack.map((entry) => [entry.itemId, entry.replicas])),
    [stack],
  );

  const handleTabChange = (tab: TabId) => {
    setActiveTab(tab);
    setQuery("");
  };

  const togglePolicy = (itemId: string) => {
    setPolicies((prev) => ({
      ...prev,
      [itemId]: prev[itemId] === "sandboxed" ? "read-only" : "sandboxed",
    }));
  };

  const attach = (itemId: string) => {
    setStack((prev) => {
      const existing = prev.find((entry) => entry.itemId === itemId);
      if (existing) {
        return prev.map((entry) =>
          entry.itemId === itemId
            ? { ...entry, replicas: Math.min(MAX_REPLICAS, entry.replicas + 1) }
            : entry,
        );
      }
      return [...prev, { itemId, replicas: 1 }];
    });
  };

  const increment = (itemId: string) =>
    setStack((prev) =>
      prev.map((entry) =>
        entry.itemId === itemId
          ? { ...entry, replicas: Math.min(MAX_REPLICAS, entry.replicas + 1) }
          : entry,
      ),
    );

  const decrement = (itemId: string) =>
    setStack((prev) =>
      prev.map((entry) =>
        entry.itemId === itemId
          ? { ...entry, replicas: Math.max(1, entry.replicas - 1) }
          : entry,
      ),
    );

  const detach = (itemId: string) =>
    setStack((prev) => prev.filter((entry) => entry.itemId !== itemId));

  const loadDefault = () =>
    setStack(DEFAULT_PROFILE_IDS.map((itemId) => ({ itemId, replicas: 1 })));

  const handleDeploy = () => {
    if (entries.length === 0 || deploying) return;
    setDeploying(true);
    deployTimer.current = setTimeout(() => {
      setDeploying(false);
      setModalOpen(true);
    }, 900);
  };

  return (
    <div
      className="relative min-h-screen overflow-x-hidden font-sans text-[#F8FAFC]"
      style={{ backgroundColor: "#0B0D14" }}
    >
      {/* Ambient glow orbs — decorative, never intercept pointer events. */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -left-40 -top-40 z-0 h-[520px] w-[520px] rounded-full blur-[110px]"
        style={{
          background:
            "radial-gradient(circle, rgba(236,72,153,0.18) 0%, rgba(236,72,153,0) 70%)",
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -right-48 top-[34%] z-0 h-[560px] w-[560px] rounded-full blur-[120px]"
        style={{
          background:
            "radial-gradient(circle, rgba(99,102,241,0.20) 0%, rgba(99,102,241,0) 70%)",
        }}
      />

      {/* Spatial environment: faint perspective grid + vignette so the panel
          sits in a scene with atmospheric falloff, rather than floating. */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0"
        style={{
          backgroundImage:
            "linear-gradient(rgba(255,255,255,0.035) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.035) 1px, transparent 1px)",
          backgroundSize: "56px 56px",
          maskImage: "radial-gradient(ellipse 80% 60% at 50% 0%, black 30%, transparent 75%)",
          WebkitMaskImage: "radial-gradient(ellipse 80% 60% at 50% 0%, black 30%, transparent 75%)",
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0"
        style={{
          background:
            "radial-gradient(ellipse at center, transparent 55%, rgba(0,0,0,0.38) 100%)",
        }}
      />

      <div className="relative z-10 mx-auto w-full max-w-[1440px] px-4 py-5 sm:px-6 lg:px-10 lg:py-8">
        <div
          className="rounded-[28px] p-5 sm:p-7"
          style={{
            background:
              "linear-gradient(180deg, rgba(31,36,53,0.84) 0%, rgba(20,24,38,0.78) 100%)",
            backdropFilter: "blur(24px)",
            WebkitBackdropFilter: "blur(24px)",
            border: "1px solid rgba(255, 255, 255, 0.10)",
            boxShadow:
              "inset 0 1px 0 rgba(255,255,255,0.10), inset 0 -1px 0 rgba(0,0,0,0.35), 0 24px 80px rgba(0,0,0,0.50), 0 4px 24px rgba(0,0,0,0.35)",
          }}
        >
          {/* ── Top navigation ─────────────────────────────────────────── */}
          <header className="flex flex-wrap items-center gap-x-6 gap-y-4">
            <Link
              to="/dashboard"
              aria-label="AETHER.GOV — back to dashboard"
              className={`flex items-center gap-2.5 rounded-full ${FOCUS_RING}`}
            >
              <span className="relative flex h-2.5 w-2.5" aria-hidden="true">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#EC4899] opacity-70" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[#EC4899]" />
              </span>
              <span className="text-sm font-extrabold tracking-[0.22em] text-[#F8FAFC]">
                AETHER<span className="text-[#EC4899]">.GOV</span>
              </span>
            </Link>

            <nav
              role="tablist"
              aria-label="Resource catalog"
              className="order-3 flex w-full items-center justify-center gap-1 sm:order-none sm:w-auto sm:flex-1 lg:gap-3"
            >
              {TABS.map((tab) => {
                const active = tab.id === activeTab;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => handleTabChange(tab.id)}
                    className={`relative rounded-md px-2.5 pb-2.5 pt-1 text-sm font-medium transition-colors hover:bg-white/[0.05] lg:px-3 ${
                      active ? "text-white" : "text-[#94A3B8] hover:text-[#E2E8F0]"
                    } ${FOCUS_RING}`}
                  >
                    {tab.label}
                    <span
                      aria-hidden="true"
                      className={`absolute inset-x-2.5 bottom-0 h-0.5 rounded-full bg-gradient-to-r from-[#EC4899] to-[#F43F5E] transition-opacity lg:inset-x-3 ${
                        active ? "opacity-100" : "opacity-0"
                      }`}
                    />
                  </button>
                );
              })}
            </nav>

            <div className="relative order-2 ml-auto w-full sm:order-3 sm:w-64 lg:w-72">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]"
                aria-hidden="true"
              />
              <input
                type="text"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Filter models, VMs, or tools..."
                aria-label="Filter resources"
                className={`w-full rounded-full border border-white/10 bg-white/[0.05] py-2.5 pl-10 pr-9 text-sm text-[#F8FAFC] placeholder:text-[#64748B] transition-colors hover:border-white/20 ${FOCUS_RING}`}
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Clear search"
                  className={`absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-[#94A3B8] transition-colors hover:bg-white/10 hover:text-white ${FOCUS_RING}`}
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </header>

          {/* ── Asymmetric 12-column body ──────────────────────────────── */}
          <main className="mt-8 grid gap-6 lg:mt-10 lg:grid-cols-12">
            <section className="lg:col-span-7" aria-label="Resource catalog">
              <div>
                <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-3 py-1 font-mono text-[10px] font-bold tracking-[0.18em] text-emerald-300">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" aria-hidden="true" />
                  LOCAL-FIRST ENGINE • ONLINE
                </span>
                <h1 className="mt-4 text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-5xl">
                  Local Governance{" "}
                  <span className="bg-gradient-to-r from-[#EC4899] to-[#F43F5E] bg-clip-text text-transparent">
                    Runtime &amp; Policy Control
                  </span>
                </h1>
                <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-[#94A3B8]">
                  Zero-telemetry management of your models, virtual machines, and MCP tools.
                  Everything runs on this machine — no data leaves the perimeter.
                </p>
              </div>

              <div className="mt-7 grid content-start gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {filtered.length > 0 ? (
                  filtered.map((item) => (
                    <ResourceCard
                      key={item.id}
                      item={item}
                      policy={policies[item.id] ?? item.defaultPolicy}
                      attachedReplicas={replicasById.get(item.id) ?? 0}
                      onTogglePolicy={togglePolicy}
                      onAttach={attach}
                    />
                  ))
                ) : (
                  <div className="col-span-full flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/15 bg-white/[0.02] px-4 py-20 text-center">
                    <SearchX className="h-8 w-8 text-[#94A3B8]" aria-hidden="true" />
                    <p className="mt-3 text-sm font-medium text-[#F8FAFC]">
                      No resources match &ldquo;{query}&rdquo;
                    </p>
                    <p className="mt-1 text-xs text-[#94A3B8]">
                      Try a different filter, or clear the search to browse the full catalog.
                    </p>
                    <button
                      type="button"
                      onClick={() => setQuery("")}
                      className={`mt-4 rounded-full bg-white/[0.07] px-4 py-2 text-sm font-semibold text-[#F8FAFC] ring-1 ring-inset ring-white/15 transition-colors hover:bg-[#EC4899] ${FOCUS_RING}`}
                    >
                      Clear filter
                    </button>
                  </div>
                )}
              </div>
            </section>

            <div className="lg:col-span-5">
              <div className="lg:sticky lg:top-6">
                <StackPanel
                  entries={entries}
                  totals={totals}
                  deploying={deploying}
                  onIncrement={increment}
                  onDecrement={decrement}
                  onDetach={detach}
                  onLoadDefault={loadDefault}
                  onDeploy={handleDeploy}
                />
              </div>
            </div>
          </main>
        </div>
      </div>

      <DeployModal
        open={modalOpen}
        entries={entries}
        totals={totals}
        onClose={() => setModalOpen(false)}
      />
    </div>
  );
}
