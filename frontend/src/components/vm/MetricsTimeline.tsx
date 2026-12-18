import { AlertCircle, History, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { TimelinePoint } from "./vmTypes";

interface MetricsTimelineProps {
  points: TimelinePoint[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

const GLASS =
  "rounded-2xl border border-slate-200/70 bg-white/60 shadow-[0_8px_32px_-16px_rgba(15,23,42,0.22)] backdrop-blur-[14px] transition-colors dark:border-white/10 dark:bg-slate-900/60";

export function MetricsTimeline({
  points,
  selectedId,
  onSelect,
  loading,
  error,
  onRetry,
}: MetricsTimelineProps) {
  const selectedIndex = points.findIndex((point) => point.id === selectedId);
  const selected = selectedIndex >= 0 ? points[selectedIndex] : null;
  const isLatest = selected != null && selectedIndex === points.length - 1;

  const move = (delta: number) => {
    if (points.length === 0) return;
    const nextIndex = Math.min(points.length - 1, Math.max(0, selectedIndex + delta));
    onSelect(points[nextIndex].id);
  };

  return (
    <Card className={GLASS}>
      <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-4">
        <div className="min-w-0">
          <CardTitle className="flex items-center gap-2 text-base text-slate-900 dark:text-white">
            <History className="h-4 w-4 text-indigo-500 dark:text-indigo-400" aria-hidden="true" />
            Historical timeline
          </CardTitle>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Select a metric snapshot to inspect historical readings. Live counters are not changed.
          </p>
        </div>
        <span
          className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
            loading
              ? "border-slate-200 bg-slate-100 text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-300"
              : points.length > 0
                ? "border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-300"
                : "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300"
          }`}
        >
          {loading ? "Loading" : points.length > 0 ? `${points.length} snapshot${points.length === 1 ? "" : "s"}` : "No history"}
        </span>
      </CardHeader>

      <CardContent className="space-y-4">
        {loading ? (
          <div className="flex items-center gap-3 rounded-xl border border-slate-200/70 bg-slate-50/60 p-4 text-sm text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-300">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            Loading metric history…
          </div>
        ) : error ? (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
            <p className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Unable to load metric history: {error}</span>
            </p>
            <Button variant="outline" size="sm" className="mt-3" onClick={onRetry}>
              Retry
            </Button>
          </div>
        ) : points.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/50 p-5 text-center dark:border-white/15 dark:bg-white/5">
            <History className="mx-auto mb-3 h-8 w-8 text-slate-400 dark:text-slate-500" aria-hidden="true" />
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">No metric history available</p>
            <p className="mx-auto mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
              This deployment has not recorded any metric snapshots yet. Historical dashboard counters require a
              dashboard history endpoint, which this backend does not expose. No sample values are shown.
            </p>
          </div>
        ) : selected ? (
          <>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">{selected.label}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Snapshot {selectedIndex + 1} of {points.length} · {selected.readings.length} reading
                  {selected.readings.length === 1 ? "" : "s"}
                  {isLatest ? " · latest" : ""}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => move(-1)}
                  disabled={selectedIndex <= 0}
                  aria-label="Previous metric snapshot"
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => move(1)}
                  disabled={selectedIndex >= points.length - 1}
                  aria-label="Next metric snapshot"
                >
                  Next
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onSelect(points[points.length - 1].id)}
                  disabled={isLatest}
                >
                  Latest
                </Button>
              </div>
            </div>

            <div className="relative">
              <input
                type="range"
                min={0}
                max={points.length - 1}
                step={1}
                value={selectedIndex}
                onChange={(event) => onSelect(points[Number(event.target.value)].id)}
                aria-label="Select a historical metric snapshot"
                aria-valuetext={selected.label}
                className="h-2 w-full cursor-pointer appearance-none rounded-full bg-slate-200/80 accent-indigo-600 dark:bg-white/10 dark:accent-indigo-400"
              />
              <div
                className="pointer-events-none absolute inset-x-0 top-1/2 flex -translate-y-1/2 items-center"
                aria-hidden="true"
              >
                {points.length > 1 &&
                points.map((point, index) => (
                  <span
                    key={point.id}
                    className={cn(
                      "absolute h-1.5 w-1.5 -translate-x-1/2 rounded-full",
                      index === selectedIndex
                        ? "bg-indigo-600 ring-2 ring-indigo-300 dark:bg-indigo-400 dark:ring-indigo-500/50"
                        : "bg-slate-400/70 dark:bg-slate-500"
                    )}
                    style={{ left: `${(index / (points.length - 1)) * 100}%` }}
                  />
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50/70 px-3 py-2 text-xs text-slate-600 dark:bg-white/5 dark:text-slate-300">
              <span className="font-medium text-slate-800 dark:text-slate-100">Selected snapshot</span>
              <span role="status" aria-live="polite">
                {selected.label} — {selected.readings.length} reading{selected.readings.length === 1 ? "" : "s"}
              </span>
            </div>
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}