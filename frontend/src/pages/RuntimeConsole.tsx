import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Camera,
  Download,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  RotateCw,
  ScanLine,
  Search,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";

// ---------------------------------------------------------------------------
// 4D ultrasound scan viewer (replaces the former LLM runtime console page).
// All patient/scan data below is fictional demo data held only in memory:
// nothing is sent to a server, written to logs, or placed in the URL.
// ---------------------------------------------------------------------------

interface ScanItem {
  id: string;
  date: string;
  type: string;
  duration: string;
  status: "Complete" | "Processing";
}

interface CapturedFrame {
  id: string;
  time: Date;
  image: string;
  angle: number;
  zoom: number;
}

type PendingDelete =
  | { kind: "scan"; id: string; label: string }
  | { kind: "frame"; id: string; label: string };

const PATIENT = {
  name: "Amina Yusuf",
  mrn: "DEMO-0042",
  examDate: "12 Nov 2025",
  gestationalAge: "24 weeks + 3 days",
  dueDate: "28 Mar 2026",
  examType: "Obstetric 4D volume",
  operator: "L. Chen, RDMS",
};

const MEASUREMENTS: Array<{ label: string; value: string }> = [
  { label: "Biparietal diameter (BPD)", value: "58.2 mm" },
  { label: "Head circumference (HC)", value: "214 mm" },
  { label: "Abdominal circumference (AC)", value: "198 mm" },
  { label: "Femur length (FL)", value: "42.8 mm" },
  { label: "Estimated fetal weight", value: "742 g ± 10%" },
];

const SEED_SCANS: ScanItem[] = [
  { id: "scan-1", date: "12 Nov 2025, 09:41", type: "4D face volume", duration: "18:24", status: "Complete" },
  { id: "scan-2", date: "12 Nov 2025, 09:12", type: "Anatomy survey", duration: "32:07", status: "Complete" },
  { id: "scan-3", date: "28 Oct 2025, 14:03", type: "Growth scan", duration: "21:45", status: "Complete" },
  { id: "scan-4", date: "28 Oct 2025, 13:31", type: "4D volume", duration: "09:58", status: "Processing" },
  { id: "scan-5", date: "14 Oct 2025, 10:20", type: "Anatomy survey", duration: "29:12", status: "Complete" },
];

type LoadStatus = "loading" | "ready" | "error";

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600/60 focus-visible:ring-offset-2";

const CONTROL_BTN =
  `inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-50 hover:text-slate-900 ${FOCUS_RING}`;

const PRIMARY_BTN =
  `inline-flex h-10 items-center gap-2 rounded-lg bg-sky-700 px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-sky-800 ${FOCUS_RING}`;

/** Deterministic pseudo-random generator so a paused frame is stable. */
function mulberry32(seed: number): () => number {
  let value = seed;
  return () => {
    value += 0x6d2b79f5;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

export function RuntimeConsole() {
  const [status, setStatus] = useState<LoadStatus>("loading");
  const [scans, setScans] = useState<ScanItem[]>(SEED_SCANS);
  const [captured, setCaptured] = useState<CapturedFrame[]>([]);
  const [query, setQuery] = useState("");
  const [playing, setPlaying] = useState(true);
  const [angle, setAngle] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [failNext, setFailNext] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(null);
  const [now, setNow] = useState(() => new Date());

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sizeRef = useRef({ w: 960, h: 600, dpr: 1 });
  const frameRef = useRef(0);
  const loadTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Simulated session load. `fail` exercises the error state (demo toggle).
  const loadSession = (fail: boolean) => {
    setStatus("loading");
    if (loadTimer.current) clearTimeout(loadTimer.current);
    loadTimer.current = setTimeout(() => {
      if (fail) {
        setFailNext(false);
        setStatus("error");
      } else {
        setStatus("ready");
      }
    }, 900);
  };

  useEffect(() => {
    loadSession(false);
    const clock = setInterval(() => setNow(new Date()), 1000);
    return () => {
      clearInterval(clock);
      if (loadTimer.current) clearTimeout(loadTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!pendingDelete) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPendingDelete(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [pendingDelete]);

  // Keep the canvas resolution matched to its displayed size.
  useEffect(() => {
    if (status !== "ready") return;
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const resize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.max(320, rect.width);
      const h = Math.max(280, rect.height);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      sizeRef.current = { w, h, dpr };
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(container);
    return () => observer.disconnect();
  }, [status]);

  // Simulated 4D volume rendering: sepia volume forms + speckle inside a
  // sector mask, transformed by the rotate/zoom view state.
  useEffect(() => {
    if (status !== "ready") return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let raf = 0;

    const render = (time: number) => {
      const { w, h, dpr } = sizeRef.current;
      if (playing) frameRef.current += 1;
      const rnd = mulberry32(12345 + frameRef.current);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = "#0B1220";
      ctx.fillRect(0, 0, w, h);

      ctx.save();
      ctx.translate(w / 2, h / 2);
      ctx.rotate((angle * Math.PI) / 180);
      ctx.scale(zoom, zoom);
      ctx.translate(-w / 2, -h / 2);

      const cx = w / 2;
      // Sector (fan) clip with apex at top-center.
      ctx.beginPath();
      ctx.moveTo(cx, -20);
      ctx.arc(cx, -20, h * 1.08, Math.PI / 2 - 0.62, Math.PI / 2 + 0.62);
      ctx.closePath();
      ctx.clip();

      const sectorGrad = ctx.createLinearGradient(0, 0, 0, h);
      sectorGrad.addColorStop(0, "#24344d");
      sectorGrad.addColorStop(1, "#0d1626");
      ctx.fillStyle = sectorGrad;
      ctx.fillRect(0, 0, w, h);

      // Volume forms (abstract rendered fetal volume — demo visualization).
      const blob = (
        x: number,
        y: number,
        rx: number,
        ry: number,
        inner: string,
        outer: string,
      ) => {
        const g = ctx.createRadialGradient(x, y, rx * 0.1, x, y, Math.max(rx, ry));
        g.addColorStop(0, inner);
        g.addColorStop(1, outer);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, 0.3, 0, Math.PI * 2);
        ctx.fill();
      };
      blob(cx, h * 0.54, w * 0.22, h * 0.3, "rgba(238,205,170,0.95)", "rgba(120,53,15,0.55)");
      blob(cx - w * 0.105, h * 0.4, w * 0.088, h * 0.13, "rgba(250,226,196,0.98)", "rgba(146,64,14,0.5)");
      blob(cx + w * 0.13, h * 0.66, w * 0.07, h * 0.1, "rgba(222,184,146,0.9)", "rgba(120,53,15,0.45)");
      blob(cx - w * 0.02, h * 0.72, w * 0.05, h * 0.07, "rgba(230,199,165,0.85)", "rgba(120,53,15,0.4)");

      // Speckle noise inside the sector.
      for (let i = 0; i < 2200; i += 1) {
        const x = rnd() * w;
        const y = rnd() * h;
        const dx = x - cx;
        const dy = y + 20;
        const ang = Math.atan2(dy, dx);
        if (Math.abs(ang - Math.PI / 2) > 0.62) continue;
        ctx.fillStyle = rnd() > 0.5 ? "rgba(255,255,255,0.07)" : "rgba(0,0,0,0.14)";
        ctx.fillRect(x, y, 1.6, 1.6);
      }

      // Sweep line while playing.
      if (playing) {
        const sweepY = ((time / 14) % (h + 160)) - 80;
        const sweep = ctx.createLinearGradient(0, sweepY - 40, 0, sweepY + 40);
        sweep.addColorStop(0, "rgba(125,211,252,0)");
        sweep.addColorStop(0.5, "rgba(125,211,252,0.10)");
        sweep.addColorStop(1, "rgba(125,211,252,0)");
        ctx.fillStyle = sweep;
        ctx.fillRect(0, sweepY - 40, w, 80);
      }

      // Measurement calipers (BPD) drawn into the scene so they rotate/zoom.
      const capY = h * 0.4;
      const capHalf = w * 0.088;
      ctx.strokeStyle = "#7DD3FC";
      ctx.fillStyle = "#E0F2FE";
      ctx.lineWidth = 1.6;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(cx - capHalf, capY);
      ctx.lineTo(cx + capHalf, capY);
      ctx.stroke();
      ctx.setLineDash([]);
      for (const capX of [cx - capHalf, cx + capHalf]) {
        ctx.beginPath();
        ctx.moveTo(capX - 6, capY - 6);
        ctx.lineTo(capX + 6, capY + 6);
        ctx.moveTo(capX + 6, capY - 6);
        ctx.lineTo(capX - 6, capY + 6);
        ctx.stroke();
      }
      ctx.font = "600 13px 'JetBrains Mono', monospace";
      ctx.fillText("BPD 58.2 mm", cx - capHalf, capY - 14);
      ctx.restore();

      // Sector border (untransformed screen-space frame).
      ctx.strokeStyle = "rgba(255,255,255,0.28)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx, -20);
      ctx.arc(cx, -20, h * 1.08, Math.PI / 2 - 0.62, Math.PI / 2 + 0.62);
      ctx.closePath();
      ctx.stroke();
    };

    const loop = (time: number) => {
      render(time);
      if (playing) raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [status, playing, angle, zoom]);

  const captureFrame = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setCaptured((prev) => [
      ...prev,
      {
        id: `frame-${Date.now()}`,
        time: new Date(),
        image: canvas.toDataURL("image/png"),
        angle,
        zoom,
      },
    ]);
  };

  const resetView = () => {
    setAngle(0);
    setZoom(1);
  };

  const confirmDelete = () => {
    if (!pendingDelete) return;
    if (pendingDelete.kind === "scan") {
      setScans((prev) => prev.filter((scan) => scan.id !== pendingDelete.id));
    } else {
      setCaptured((prev) => prev.filter((frame) => frame.id !== pendingDelete.id));
    }
    setPendingDelete(null);
  };

  const filteredScans = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return scans;
    return scans.filter((scan) =>
      `${scan.date} ${scan.type} ${scan.status}`.toLowerCase().includes(needle),
    );
  }, [scans, query]);

  const clockLabel = now.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 shadow-sm backdrop-blur">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3 px-4 py-3 lg:px-6">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded-xl bg-sky-700 text-white shadow-sm" aria-hidden="true">
              <ScanLine className="h-6 w-6" />
            </span>
            <div>
              <h1 className="text-xl font-semibold leading-tight tracking-tight text-slate-900">
                4D Ultrasound Scan Viewer
              </h1>
              <p className="text-sm text-slate-600">Obstetric volume imaging · Exam room 2 · Unit US-03</p>
            </div>
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-sm font-medium text-emerald-800">
              <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" />
              Unit connected
            </span>
            <button type="button" onClick={() => loadSession(failNext)} className={CONTROL_BTN}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Reload session
            </button>
          </div>
        </div>
      </header>

      <main className="w-full px-4 py-5 lg:px-6">
        {status === "loading" ? (
          <div aria-busy="true">
            <p role="status" className="mb-4 flex items-center gap-2 text-sm font-medium text-slate-700">
              <Loader2 className="h-5 w-5 animate-spin text-sky-700" aria-hidden="true" />
              Loading scan session…
            </p>
            <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_420px]">
              <div className="h-[560px] animate-pulse rounded-xl border border-slate-200 bg-slate-200" aria-hidden="true" />
              <div className="space-y-5" aria-hidden="true">
                <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-slate-200" />
                <div className="h-56 animate-pulse rounded-xl border border-slate-200 bg-slate-200" />
                <div className="h-48 animate-pulse rounded-xl border border-slate-200 bg-slate-200" />
              </div>
            </div>
          </div>
        ) : status === "error" ? (
          <div
            role="alert"
            className="mx-auto mt-16 max-w-2xl rounded-xl border border-red-200 bg-red-50 px-6 py-10 text-center shadow-sm"
          >
            <AlertTriangle className="mx-auto h-10 w-10 text-red-600" aria-hidden="true" />
            <h2 className="mt-4 text-lg font-semibold text-red-800">Scan session failed to load</h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-red-700">
              The ultrasound unit did not respond. Check the connection to Unit US-03 and try
              again — no patient data was sent anywhere.
            </p>
            <button type="button" onClick={() => loadSession(failNext)} className={`${PRIMARY_BTN} mt-6`}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Retry load
            </button>
          </div>
        ) : (
          <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_420px]">
            {/* ── Viewer ─────────────────────────────────────────────────── */}
            <section
              aria-label="4D scan viewer"
              className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
                <div className="flex items-center gap-3">
                  <h2 className="text-base font-semibold text-slate-900">Live volume</h2>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${
                      playing
                        ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                        : "border-amber-200 bg-amber-50 text-amber-800"
                    }`}
                  >
                    <span className={`h-2 w-2 rounded-full ${playing ? "animate-pulse bg-emerald-500" : "bg-amber-500"}`} aria-hidden="true" />
                    {playing ? "Playing" : "Paused"}
                  </span>
                </div>
                <span className="font-mono text-xs font-medium text-slate-600">{clockLabel}</span>
              </div>

              <div ref={containerRef} className="relative h-[440px] bg-[#0B1220] lg:h-[560px]">
                <canvas
                  ref={canvasRef}
                  role="img"
                  aria-label="Simulated 4D ultrasound volume rendering of the fetus (demo visualization)"
                  className="absolute inset-0 h-full w-full"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute bottom-12 right-3 top-12 flex flex-col justify-between text-right font-mono text-[11px] leading-none text-slate-300"
                >
                  {[16, 14, 12, 10, 8, 6, 4, 2].map((depth) => (
                    <span key={depth}>{depth} cm</span>
                  ))}
                </div>
                <p className="pointer-events-none absolute bottom-3 left-4 font-mono text-xs text-slate-300">
                  MI 1.2 · TIs 0.4 · Gn 52
                </p>
                <p className="pointer-events-none absolute bottom-3 right-4 rounded-md bg-black/50 px-2.5 py-1 font-mono text-xs text-slate-100">
                  ROT {angle}° · ZOOM {Math.round(zoom * 100)}%
                </p>
              </div>

              {/* Labeled viewer controls */}
              <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 px-4 py-3">
                <button
                  type="button"
                  onClick={() => setPlaying((prev) => !prev)}
                  aria-pressed={playing}
                  className={CONTROL_BTN}
                >
                  {playing ? (
                    <>
                      <Pause className="h-4 w-4" aria-hidden="true" /> Pause playback
                    </>
                  ) : (
                    <>
                      <Play className="h-4 w-4" aria-hidden="true" /> Play playback
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setAngle((prev) => clamp(prev - 15, -45, 45))}
                  disabled={angle <= -45}
                  className={`${CONTROL_BTN} disabled:cursor-not-allowed disabled:opacity-40`}
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" /> Rotate left
                </button>
                <button
                  type="button"
                  onClick={() => setAngle((prev) => clamp(prev + 15, -45, 45))}
                  disabled={angle >= 45}
                  className={`${CONTROL_BTN} disabled:cursor-not-allowed disabled:opacity-40`}
                >
                  <RotateCw className="h-4 w-4" aria-hidden="true" /> Rotate right
                </button>
                <span className="w-16 text-center font-mono text-sm font-medium text-slate-700" aria-live="polite">
                  {angle}°
                </span>
                <button
                  type="button"
                  onClick={() => setZoom((prev) => clamp(+(prev - 0.25).toFixed(2), 0.75, 2.5))}
                  disabled={zoom <= 0.75}
                  className={`${CONTROL_BTN} disabled:cursor-not-allowed disabled:opacity-40`}
                >
                  <ZoomOut className="h-4 w-4" aria-hidden="true" /> Zoom out
                </button>
                <span className="w-16 text-center font-mono text-sm font-medium text-slate-700" aria-live="polite">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoom((prev) => clamp(+(prev + 0.25).toFixed(2), 0.75, 2.5))}
                  disabled={zoom >= 2.5}
                  className={`${CONTROL_BTN} disabled:cursor-not-allowed disabled:opacity-40`}
                >
                  <ZoomIn className="h-4 w-4" aria-hidden="true" /> Zoom in
                </button>
                <button type="button" onClick={resetView} className={CONTROL_BTN}>
                  <RefreshCw className="h-4 w-4" aria-hidden="true" /> Reset view
                </button>
                <button type="button" onClick={captureFrame} className={`${PRIMARY_BTN} ml-auto`}>
                  <Camera className="h-4 w-4" aria-hidden="true" /> Capture frame
                </button>
              </div>

              {/* Captured frames filmstrip */}
              <div className="border-t border-slate-200 px-4 py-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-semibold text-slate-900">Captured frames</h3>
                  <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-xs font-semibold text-slate-700">
                    {captured.length} saved
                  </span>
                </div>
                {captured.length === 0 ? (
                  <div className="mt-3 flex flex-col items-center rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center">
                    <Camera className="h-8 w-8 text-slate-400" aria-hidden="true" />
                    <p className="mt-2 text-sm font-medium text-slate-800">No frames captured yet</p>
                    <p className="mt-1 max-w-sm text-sm text-slate-600">
                      Press Capture frame while viewing to save a still image to this filmstrip.
                    </p>
                  </div>
                ) : (
                  <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 2xl:grid-cols-4">
                    {captured.map((frame, index) => (
                      <li key={frame.id} className="rounded-xl border border-slate-200 bg-white p-2 shadow-sm">
                        <img
                          src={frame.image}
                          alt={`Captured frame ${index + 1} at ${frame.angle} degrees rotation, ${Math.round(frame.zoom * 100)} percent zoom`}
                          className="h-28 w-full rounded-lg object-cover"
                        />
                        <p className="mt-2 font-mono text-xs text-slate-600">
                          {frame.time.toLocaleTimeString("en-GB")} · {frame.angle}° ·{" "}
                          {Math.round(frame.zoom * 100)}%
                        </p>
                        <div className="mt-2 flex gap-2">
                          <a
                            href={frame.image}
                            download={`ultrasound-frame-${index + 1}.png`}
                            className={`inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-50 hover:text-slate-900 ${FOCUS_RING}`}
                          >
                            <Download className="h-4 w-4" aria-hidden="true" /> Download
                          </a>
                          <button
                            type="button"
                            onClick={() =>
                              setPendingDelete({
                                kind: "frame",
                                id: frame.id,
                                label: `the frame captured at ${frame.time.toLocaleTimeString("en-GB")}`,
                              })
                            }
                            className={`inline-flex h-9 items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 text-sm font-medium text-red-700 shadow-sm transition-colors hover:bg-red-50 ${FOCUS_RING}`}
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" /> Remove
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>

            {/* ── Patient, measurements, scan list ───────────────────────── */}
            <aside className="space-y-5" aria-label="Patient and scan details">
              <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-semibold text-slate-900">Patient &amp; examination</h2>
                  <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800">
                    Demo record
                  </span>
                </div>
                <dl className="mt-4 space-y-3 text-sm">
                  <div>
                    <dt className="text-xs font-semibold uppercase tracking-wide text-slate-600">Patient name</dt>
                    <dd className="mt-0.5 text-lg font-semibold text-slate-900">{PATIENT.name}</dd>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <dt className="text-xs font-semibold uppercase tracking-wide text-slate-600">Record</dt>
                      <dd className="mt-0.5 font-mono text-sm text-slate-800">{PATIENT.mrn}</dd>
                    </div>
                    <div>
                      <dt className="text-xs font-semibold uppercase tracking-wide text-slate-600">Scan date</dt>
                      <dd className="mt-0.5 text-sm text-slate-800">{PATIENT.examDate}</dd>
                    </div>
                    <div>
                      <dt className="text-xs font-semibold uppercase tracking-wide text-slate-600">Gestational age</dt>
                      <dd className="mt-0.5 text-sm font-semibold text-slate-900">{PATIENT.gestationalAge}</dd>
                    </div>
                    <div>
                      <dt className="text-xs font-semibold uppercase tracking-wide text-slate-600">Due date</dt>
                      <dd className="mt-0.5 text-sm text-slate-800">{PATIENT.dueDate}</dd>
                    </div>
                    <div>
                      <dt className="text-xs font-semibold uppercase tracking-wide text-slate-600">Exam type</dt>
                      <dd className="mt-0.5 text-sm text-slate-800">{PATIENT.examType}</dd>
                    </div>
                    <div>
                      <dt className="text-xs font-semibold uppercase tracking-wide text-slate-600">Operator</dt>
                      <dd className="mt-0.5 text-sm text-slate-800">{PATIENT.operator}</dd>
                    </div>
                  </div>
                </dl>

                <div className="mt-5 overflow-hidden rounded-lg border border-slate-200">
                  <table className="w-full text-left text-sm">
                    <caption className="sr-only">Fetal biometry measurements for the current scan</caption>
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-700">
                        <th scope="col" className="px-4 py-3">Measurement</th>
                        <th scope="col" className="px-4 py-3 text-right">Value</th>
                      </tr>
                    </thead>
                    <tbody>
                      {MEASUREMENTS.map((row) => (
                        <tr key={row.label} className="border-b border-slate-100 last:border-0">
                          <th scope="row" className="px-4 py-3 font-medium text-slate-700">{row.label}</th>
                          <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900">{row.value}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-semibold text-slate-900">Scans on this device</h2>
                  <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-xs font-semibold text-slate-700">
                    {scans.length} scans
                  </span>
                </div>

                <div className="relative mt-4">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
                  <label htmlFor="scan-search" className="sr-only">Search scans by date, type or status</label>
                  <input
                    id="scan-search"
                    type="search"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Search scans…"
                    className={`w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-500 ${FOCUS_RING}`}
                  />
                </div>

                {scans.length === 0 ? (
                  <div className="mt-4 flex flex-col items-center rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center">
                    <ScanLine className="h-8 w-8 text-slate-400" aria-hidden="true" />
                    <p className="mt-2 text-sm font-medium text-slate-800">No scans on this device</p>
                    <p className="mt-1 max-w-xs text-sm text-slate-600">
                      The scan list is empty. Restore the demo scans to continue working.
                    </p>
                    <button
                      type="button"
                      onClick={() => setScans(SEED_SCANS)}
                      className={`${CONTROL_BTN} mt-4`}
                    >
                      <RefreshCw className="h-4 w-4" aria-hidden="true" /> Restore demo scans
                    </button>
                  </div>
                ) : filteredScans.length === 0 ? (
                  <div className="mt-4 flex flex-col items-center rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center">
                    <Search className="h-8 w-8 text-slate-400" aria-hidden="true" />
                    <p className="mt-2 text-sm font-medium text-slate-800">No scans match “{query}”</p>
                    <p className="mt-1 max-w-xs text-sm text-slate-600">
                      Try a different search term, or clear the search to see all scans.
                    </p>
                    <button type="button" onClick={() => setQuery("")} className={`${CONTROL_BTN} mt-4`}>
                      <X className="h-4 w-4" aria-hidden="true" /> Clear search
                    </button>
                  </div>
                ) : (
                  <div className="mt-4 overflow-x-auto rounded-lg border border-slate-200">
                    <table className="w-full min-w-[520px] text-left text-sm">
                      <caption className="sr-only">Ultrasound scans stored on this device</caption>
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-700">
                          <th scope="col" className="px-4 py-3">Scan date</th>
                          <th scope="col" className="px-4 py-3">Type</th>
                          <th scope="col" className="px-4 py-3">Duration</th>
                          <th scope="col" className="px-4 py-3">Status</th>
                          <th scope="col" className="px-4 py-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredScans.map((scan) => (
                          <tr key={scan.id} className="border-b border-slate-100 last:border-0">
                            <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-900">{scan.date}</td>
                            <td className="px-4 py-3 text-slate-700">{scan.type}</td>
                            <td className="px-4 py-3 font-mono text-slate-700">{scan.duration}</td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${
                                  scan.status === "Complete"
                                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                                    : "border-amber-200 bg-amber-50 text-amber-800"
                                }`}
                              >
                                {scan.status}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right">
                              <button
                                type="button"
                                onClick={() =>
                                  setPendingDelete({
                                    kind: "scan",
                                    id: scan.id,
                                    label: `the ${scan.type.toLowerCase()} scan from ${scan.date}`,
                                  })
                                }
                                aria-label={`Delete ${scan.type} scan from ${scan.date}`}
                                className={`inline-flex h-9 items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 text-sm font-medium text-red-700 shadow-sm transition-colors hover:bg-red-50 ${FOCUS_RING}`}
                              >
                                <Trash2 className="h-4 w-4" aria-hidden="true" /> Delete
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </aside>
          </div>
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white px-4 py-4 lg:px-6">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <p className="flex items-center gap-2 text-sm text-slate-600">
            <ScanLine className="h-4 w-4 text-slate-500" aria-hidden="true" />
            Demo examination room — patient and scan data are fictional, held only in this page&apos;s
            memory, and are never sent to a server or placed in the URL.
          </p>
          <label htmlFor="fail-next-load" className="ml-auto inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-700">
            <input
              id="fail-next-load"
              type="checkbox"
              checked={failNext}
              onChange={(event) => setFailNext(event.target.checked)}
              className={`h-4 w-4 rounded border-slate-300 text-sky-700 ${FOCUS_RING}`}
            />
            Simulate next load failure (demo)
          </label>
        </div>
      </footer>

      {pendingDelete ? (
        <div className="fixed inset-0 z-40 grid place-items-center bg-slate-950/50 p-4">
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-title"
            aria-describedby="delete-desc"
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl"
          >
            <div className="flex items-start gap-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-red-50 text-red-600" aria-hidden="true">
                <Trash2 className="h-5 w-5" />
              </span>
              <div>
                <h2 id="delete-title" className="text-base font-semibold text-slate-900">
                  Delete {pendingDelete.label}?
                </h2>
                <p id="delete-desc" className="mt-1 text-sm leading-relaxed text-slate-600">
                  This permanently removes {pendingDelete.label} from this demo session. This
                  action cannot be undone.
                </p>
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button type="button" onClick={() => setPendingDelete(null)} className={CONTROL_BTN}>
                <X className="h-4 w-4" aria-hidden="true" /> Cancel
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                aria-label={`Confirm delete ${pendingDelete.label}`}
                className={`inline-flex h-10 items-center gap-2 rounded-lg bg-red-600 px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-red-700 ${FOCUS_RING}`}
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" /> Delete
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
