import { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowUpDown,
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  FileText,
  LayoutDashboard,
  Loader2,
  LogOut,
  Maximize,
  Minimize,
  Menu,
  Pause,
  Pencil,
  Play,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  RotateCw,
  ScanLine,
  Search,
  Settings as SettingsIcon,
  Share2,
  Trash2,
  Users,
  UserPlus,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { signOut } from "@/lib/demoApi";

// 4D ultrasound workstation. All patient/scan data is fictional demo data
// held only in memory: nothing is sent to a server, logged, or put in the URL.

type View = "dashboard" | "patients" | "viewer" | "report" | "settings";
type LoadStatus = "loading" | "ready" | "error";
type PatientStatus = "Active" | "Pending" | "Archived";
type Tone = "success" | "warning" | "danger" | "neutral" | "accent";

interface DemoScan {
  id: string;
  date: string;
  type: string;
  duration: string;
  status: "Complete" | "Processing";
  ga: string;
}

interface DemoPatient {
  id: string;
  mrn: string;
  name: string;
  dob: string;
  status: PatientStatus;
  operator: string;
  scans: DemoScan[];
}

interface CapturedFrame {
  id: string;
  time: Date;
  image: string;
  angle: number;
  zoom: number;
}

interface Measurement {
  key: string;
  label: string;
  value: string;
  unit: string;
  status: "Normal" | "Below range" | "Above range";
}

type PendingDelete =
  | { kind: "scan"; patientId: string; scanId: string; label: string }
  | { kind: "frame"; scanId: string; frameId: string; label: string };

const DEMO_PATIENTS: DemoPatient[] = [
  {
    id: "p-amina", mrn: "DEMO-0042", name: "Amina Yusuf", dob: "14 Mar 1998", status: "Active", operator: "L. Chen, RDMS",
    scans: [
      { id: "scan-1", date: "12 Nov 2025, 09:41", type: "3D", duration: "18:24", status: "Complete", ga: "24 weeks 3 days" },
      { id: "scan-2", date: "12 Nov 2025, 09:12", type: "3D", duration: "32:07", status: "Complete", ga: "24 weeks 3 days" },
      { id: "scan-3", date: "28 Oct 2025, 14:03", type: "3D", duration: "21:45", status: "Complete", ga: "22 weeks 2 days" },
      { id: "scan-4", date: "28 Oct 2025, 13:31", type: "3D", duration: "09:58", status: "Processing", ga: "22 weeks 2 days" },
      { id: "scan-5", date: "14 Oct 2025, 10:20", type: "3D", duration: "29:12", status: "Complete", ga: "20 weeks 2 days" },
    ],
  },
  {
    id: "p-sofia", mrn: "DEMO-0037", name: "Sofia Bennett", dob: "02 Jul 2000", status: "Active", operator: "L. Chen, RDMS",
    scans: [
      { id: "sofia-1", date: "08 Nov 2025, 11:05", type: "3D", duration: "15:40", status: "Complete", ga: "22 weeks 1 day" },
      { id: "sofia-2", date: "11 Oct 2025, 10:18", type: "3D", duration: "20:02", status: "Complete", ga: "18 weeks 1 day" },
    ],
  },
  {
    id: "p-priya", mrn: "DEMO-0051", name: "Priya Nair", dob: "19 Jan 1997", status: "Pending", operator: "M. Okafor, RDMS",
    scans: [
      { id: "priya-1", date: "10 Nov 2025, 13:26", type: "3D", duration: "12:31", status: "Processing", ga: "26 weeks 0 days" },
    ],
  },
  {
    id: "p-grace", mrn: "DEMO-0028", name: "Grace Mbeki", dob: "30 Sep 1995", status: "Active", operator: "L. Chen, RDMS",
    scans: [
      { id: "grace-1", date: "05 Nov 2025, 08:47", type: "3D", duration: "24:19", status: "Complete", ga: "31 weeks 2 days" },
      { id: "grace-2", date: "08 Oct 2025, 15:52", type: "3D", duration: "19:44", status: "Complete", ga: "27 weeks 2 days" },
    ],
  },
  {
    id: "p-elena", mrn: "DEMO-0063", name: "Elena Petrova", dob: "11 May 1999", status: "Active", operator: "M. Okafor, RDMS",
    scans: [
      { id: "elena-1", date: "12 Nov 2025, 10:15", type: "3D", duration: "17:08", status: "Complete", ga: "19 weeks 5 days" },
    ],
  },
  {
    id: "p-hannah", mrn: "DEMO-0019", name: "Hannah Kim", dob: "23 Dec 2001", status: "Archived", operator: "L. Chen, RDMS",
    scans: [
      { id: "hannah-1", date: "02 Sep 2025, 09:30", type: "3D", duration: "14:57", status: "Complete", ga: "16 weeks 0 days" },
    ],
  },
  {
    id: "p-fatima", mrn: "DEMO-0070", name: "Fatima Al-Sayed", dob: "07 Feb 1996", status: "Active", operator: "L. Chen, RDMS",
    scans: [
      { id: "fatima-1", date: "11 Nov 2025, 14:44", type: "3D", duration: "22:36", status: "Complete", ga: "28 weeks 3 days" },
      { id: "fatima-2", date: "14 Oct 2025, 11:29", type: "3D", duration: "18:20", status: "Complete", ga: "24 weeks 3 days" },
    ],
  },
  {
    id: "p-lucy", mrn: "DEMO-0045", name: "Lucy Thompson", dob: "15 Aug 1998", status: "Pending", operator: "M. Okafor, RDMS",
    scans: [
      { id: "lucy-1", date: "09 Nov 2025, 16:02", type: "3D", duration: "11:48", status: "Processing", ga: "20 weeks 6 days" },
    ],
  },
  {
    id: "p-mei", mrn: "DEMO-0022", name: "Mei Chen", dob: "03 Apr 2000", status: "Active", operator: "L. Chen, RDMS",
    scans: [
      { id: "mei-1", date: "06 Nov 2025, 09:12", type: "3D", duration: "26:05", status: "Complete", ga: "33 weeks 1 day" },
      { id: "mei-2", date: "09 Oct 2025, 13:37", type: "3D", duration: "21:14", status: "Complete", ga: "29 weeks 1 day" },
    ],
  },
  {
    id: "p-ingrid", mrn: "DEMO-0058", name: "Ingrid Larsen", dob: "27 Jun 1994", status: "Active", operator: "M. Okafor, RDMS",
    scans: [
      { id: "ingrid-1", date: "04 Nov 2025, 10:41", type: "3D", duration: "16:29", status: "Complete", ga: "25 weeks 4 days" },
    ],
  },
  {
    id: "p-rosa", mrn: "DEMO-0033", name: "Rosa Delgado", dob: "09 Oct 1997", status: "Active", operator: "L. Chen, RDMS",
    scans: [
      { id: "rosa-1", date: "01 Nov 2025, 12:20", type: "3D", duration: "20:51", status: "Complete", ga: "29 weeks 0 days" },
      { id: "rosa-2", date: "04 Oct 2025, 09:08", type: "3D", duration: "17:33", status: "Complete", ga: "25 weeks 0 days" },
    ],
  },
  {
    id: "p-aisha", mrn: "DEMO-0067", name: "Aisha Bello", dob: "21 Nov 2002", status: "Pending", operator: "L. Chen, RDMS",
    scans: [
      { id: "aisha-1", date: "12 Nov 2025, 15:19", type: "3D", duration: "09:17", status: "Processing", ga: "17 weeks 2 days" },
    ],
  },
  {
    id: "p-marta", mrn: "DEMO-0014", name: "Marta Kowalska", dob: "05 Jan 1993", status: "Archived", operator: "M. Okafor, RDMS",
    scans: [
      { id: "marta-1", date: "19 Aug 2025, 11:54", type: "3D", duration: "19:26", status: "Complete", ga: "21 weeks 0 days" },
    ],
  },
  {
    id: "p-yuki", mrn: "DEMO-0074", name: "Yuki Tanaka", dob: "17 Mar 2001", status: "Active", operator: "L. Chen, RDMS",
    scans: [
      { id: "yuki-1", date: "10 Nov 2025, 09:58", type: "3D", duration: "23:42", status: "Complete", ga: "24 weeks 6 days" },
    ],
  },
];

const BASE_MEASUREMENTS: Array<{ key: string; label: string; value: number; unit: string; decimals: boolean }> = [
  { key: "bpd", label: "Biparietal diameter", value: 58.2, unit: "mm", decimals: true },
  { key: "fl", label: "Femur length", value: 42.8, unit: "mm", decimals: true },
  { key: "ac", label: "Abdominal circumference", value: 198, unit: "mm", decimals: false },
  { key: "hc", label: "Head circumference", value: 214, unit: "mm", decimals: false },
  { key: "efw", label: "Estimated fetal weight", value: 742, unit: "g", decimals: false },
];

const FINDINGS_DEFAULT =
  "The fetal anatomy was assessed using a three-dimensional volume acquisition. Biometry measurements are within the expected range for gestational age. No structural abnormalities were identified on this limited 3D volume study. Follow-up imaging is recommended as clinically indicated.";

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2";

const CARD =
  "rounded-xl border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.06),0_1px_3px_rgba(15,23,42,0.10)]";

const BTN_BASE =
  `inline-flex h-11 lg:h-10 items-center justify-center gap-2 rounded-lg px-4 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${FOCUS_RING}`;

const BTN_SECONDARY =
  `${BTN_BASE} border border-[#CBD5E1] bg-white text-[#0F172A] shadow-sm hover:bg-[#F5F7FA]`;

const BTN_PRIMARY =
  `${BTN_BASE} bg-[#2563EB] font-medium text-white shadow-sm hover:bg-[#1D4ED8]`;

const BTN_DANGER_SOLID =
  `${BTN_BASE} bg-[#DC2626] text-white shadow-sm hover:bg-[#B91C1C]`;

const INPUT_CLS =
  `h-11 lg:h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] placeholder:text-[#64748B] ${FOCUS_RING}`;

const LABEL_CLS = "text-xs font-medium text-[#475569]";
const META_CLS = "text-xs leading-4 text-[#64748B]";

const TONE_CLS: Record<Tone, string> = {
  success: "border-[#86EFAC] bg-[#DCFCE7] text-[#166534]",
  warning: "border-[#FCD34D] bg-[#FEF3C7] text-[#92400E]",
  danger: "border-[#FCA5A5] bg-[#FEE2E2] text-[#991B1B]",
  neutral: "border-[#CBD5E1] bg-[#F1F5F9] text-[#475569]",
  accent: "border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]",
};

function Badge({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold leading-4 ${TONE_CLS[tone]}`}
    >
      {children}
    </span>
  );
}

function patientStatusTone(status: PatientStatus): Tone {
  if (status === "Active") return "success";
  if (status === "Pending") return "warning";
  return "neutral";
}

function ScanThumb({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`shrink-0 overflow-hidden rounded-lg bg-[#0B1220] ${className ?? "h-12 w-16"}`}
      style={{
        backgroundImage:
          "radial-gradient(ellipse 55% 65% at 50% 55%, rgba(238,205,170,0.95) 0%, rgba(146,64,14,0.55) 55%, rgba(13,22,38,0) 78%), radial-gradient(ellipse 30% 35% at 38% 38%, rgba(250,226,196,0.9) 0%, rgba(120,53,15,0.35) 70%, rgba(13,22,38,0) 100%)",
      }}
    />
  );
}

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

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function scanTime(scan: DemoScan): number {
  const t = Date.parse(scan.date.replace(",", ""));
  return Number.isNaN(t) ? 0 : t;
}

function latestScan(patient: DemoPatient): DemoScan | undefined {
  if (patient.scans.length === 0) return undefined;
  return [...patient.scans].sort((a, b) => scanTime(b) - scanTime(a))[0];
}

function measurementsFor(scan: DemoScan): Measurement[] {
  const hash = [...scan.id].reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  return BASE_MEASUREMENTS.map((base, index) => {
    const factor = scan.id === "scan-1" ? 0 : (((hash + index * 97) % 21) - 10) / 100;
    const raw = base.value * (1 + factor);
    const status: Measurement["status"] =
      factor < -0.08 ? "Below range" : factor > 0.08 ? "Above range" : "Normal";
    return {
      key: base.key,
      label: base.label,
      value: base.decimals ? raw.toFixed(1) : String(Math.round(raw)),
      unit: base.unit,
      status,
    };
  });
}

function clonePatients(): DemoPatient[] {
  return JSON.parse(JSON.stringify(DEMO_PATIENTS)) as DemoPatient[];
}

export function RuntimeConsole() {
  const [view, setView] = useState<View>("dashboard");
  const [patientsData, setPatientsData] = useState<DemoPatient[]>(() => clonePatients());
  const [selectedPatientId, setSelectedPatientId] = useState<string>("p-amina");
  const [selectedScanId, setSelectedScanId] = useState<string>("scan-1");

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [scanDrawerOpen, setScanDrawerOpen] = useState(false);
  const [topQuery, setTopQuery] = useState("");
  const [topSearchOpen, setTopSearchOpen] = useState(false);

  const [viewStatus, setViewStatus] = useState<LoadStatus>("loading");
  const [detailsStatus, setDetailsStatus] = useState<LoadStatus>("loading");
  const [playing, setPlaying] = useState(true);
  const [angle, setAngle] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [sliceN, setSliceN] = useState(42);
  const [interacted, setInteracted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [measurementsOpen, setMeasurementsOpen] = useState(false);
  const [capturedByScan, setCapturedByScan] = useState<Record<string, CapturedFrame[]>>({});
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(null);
  const [failNext, setFailNext] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [toast, setToast] = useState<{ id: number; message: string } | null>(null);
  const [scanListQuery, setScanListQuery] = useState("");

  const [dashStatus, setDashStatus] = useState<Record<"scans" | "alerts" | "reports", LoadStatus>>({
    scans: "loading",
    alerts: "loading",
    reports: "loading",
  });
  const [listStatus, setListStatus] = useState<LoadStatus>("loading");
  const [reportStatus, setReportStatus] = useState<LoadStatus>("loading");
  const [listQuery, setListQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"All" | PatientStatus>("All");
  const [dateFilter, setDateFilter] = useState<"all" | "7" | "30" | "older">("all");
  const [reportsOnly, setReportsOnly] = useState(false);
  const [sortKey, setSortKey] = useState<"name" | "id" | "date" | "ga">("date");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const [openViewMenuId, setOpenViewMenuId] = useState<string | null>(null);

  const [findingsByScan, setFindingsByScan] = useState<Record<string, string>>({});
  const [reportsCreated, setReportsCreated] = useState<string[]>([]);
  const [editingFindings, setEditingFindings] = useState(false);
  const [draftFindings, setDraftFindings] = useState("");

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewportWrapRef = useRef<HTMLDivElement | null>(null);
  const sizeRef = useRef({ w: 960, h: 600, dpr: 1 });
  const frameRef = useRef(0);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pointersRef = useRef(new Map<number, { x: number; y: number }>());
  const dragRef = useRef<{ x: number; y: number; angle: number } | null>(null);
  const pinchRef = useRef<{ dist: number; zoom: number } | null>(null);
  const newPatientCounterRef = useRef(75);

  const email = typeof window !== "undefined" ? window.localStorage.getItem("auth_email") || "" : "";
  const initials = email ? email.charAt(0).toUpperCase() : "L";

  const showToast = (message: string) => {
    setToast({ id: Date.now(), message });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 3000);
  };

  const schedule = (fn: () => void, delay: number) => {
    const timer = setTimeout(fn, delay);
    timersRef.current.push(timer);
  };

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach(clearTimeout);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const consumeFail = (): boolean => {
    if (!failNext) return false;
    setFailNext(false);
    return true;
  };

  const loadViewer = (forceFail?: boolean) => {
    const fail = forceFail ?? consumeFail();
    setViewStatus("loading");
    setDetailsStatus("loading");
    schedule(() => {
      setViewStatus(fail ? "error" : "ready");
      setDetailsStatus(fail ? "error" : "ready");
    }, 900);
  };

  const retryDetails = () => {
    setDetailsStatus("loading");
    schedule(() => setDetailsStatus("ready"), 600);
  };

  const loadDashboard = () => {
    const fail = consumeFail();
    setDashStatus({ scans: "loading", alerts: "loading", reports: "loading" });
    schedule(() => {
      const s: LoadStatus = fail ? "error" : "ready";
      setDashStatus({ scans: s, alerts: s, reports: s });
    }, 700);
  };

  const retryPanel = (key: "scans" | "alerts" | "reports") => {
    setDashStatus((prev) => ({ ...prev, [key]: "loading" }));
    schedule(() => setDashStatus((prev) => ({ ...prev, [key]: "ready" })), 600);
  };

  const loadPatients = () => {
    const fail = consumeFail();
    setListStatus("loading");
    schedule(() => setListStatus(fail ? "error" : "ready"), 700);
  };

  const loadReport = () => {
    const fail = consumeFail();
    setReportStatus("loading");
    schedule(() => setReportStatus(fail ? "error" : "ready"), 700);
  };

  useEffect(() => {
    if (view === "dashboard") loadDashboard();
    else if (view === "patients") loadPatients();
    else if (view === "report") loadReport();
    else if (view === "viewer") loadViewer();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);

  useEffect(() => {
    if (view === "viewer") loadViewer();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedScanId]);

  useEffect(() => {
    if (!pendingDelete) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPendingDelete(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [pendingDelete]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setScanDrawerOpen(false);
      setSidebarOpen(false);
      setOpenViewMenuId(null);
      setTopSearchOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    const onChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const selectedPatient = useMemo(
    () => patientsData.find((p) => p.id === selectedPatientId) ?? patientsData[0],
    [patientsData, selectedPatientId],
  );
  const selectedScan = useMemo(
    () => selectedPatient?.scans.find((s) => s.id === selectedScanId),
    [selectedPatient, selectedScanId],
  );
  const measurements = useMemo(
    () => (selectedScan ? measurementsFor(selectedScan) : []),
    [selectedScan],
  );
  const bpdLabel = useMemo(() => {
    const bpd = measurements.find((m) => m.key === "bpd");
    return bpd ? `BPD ${bpd.value} ${bpd.unit}` : "BPD";
  }, [measurements]);
  const currentFrames = selectedScan ? capturedByScan[selectedScan.id] ?? [] : [];

  const flatScans = useMemo(
    () =>
      patientsData
        .flatMap((patient) => patient.scans.map((scan) => ({ patient, scan })))
        .sort((a, b) => scanTime(b.scan) - scanTime(a.scan)),
    [patientsData],
  );

  const anchorTime = useMemo(
    () => flatScans.reduce((max, item) => Math.max(max, scanTime(item.scan)), 0),
    [flatScans],
  );

  const selectScan = (patientId: string, scanId: string) => {
    setSelectedPatientId(patientId);
    setSelectedScanId(scanId);
    setAngle(0);
    setZoom(1);
    setSliceN(42);
    setInteracted(false);
    setMeasurementsOpen(false);
  };

  const openScan = (patient: DemoPatient, scan?: DemoScan) => {
    const target = scan ?? latestScan(patient);
    if (target) selectScan(patient.id, target.id);
    else {
      setSelectedPatientId(patient.id);
      setSelectedScanId("");
    }
    setView("viewer");
    setScanDrawerOpen(false);
  };

  const openReportFor = (patient: DemoPatient, scan?: DemoScan) => {
    const target = scan ?? latestScan(patient);
    if (target) selectScan(patient.id, target.id);
    else {
      setSelectedPatientId(patient.id);
      setSelectedScanId("");
    }
    setEditingFindings(false);
    setView("report");
    setScanDrawerOpen(false);
  };

  const goScans = () => {
    const last = flatScans[0];
    if (last) selectScan(last.patient.id, last.scan.id);
    setView("viewer");
    setSidebarOpen(false);
  };

  const createNewPatient = () => {
    const n = newPatientCounterRef.current;
    newPatientCounterRef.current += 1;
    const patient: DemoPatient = {
      id: `p-new-${n}`,
      mrn: `DEMO-${String(n).padStart(4, "0")}`,
      name: `New Demo Patient ${n - 74}`,
      dob: "—",
      status: "Pending",
      operator: "L. Chen, RDMS",
      scans: [],
    };
    setPatientsData((prev) => [patient, ...prev]);
    setSelectedPatientId(patient.id);
    setSelectedScanId("");
    setListQuery("");
    setStatusFilter("All");
    setDateFilter("all");
    setReportsOnly(false);
    setPage(1);
    setView("patients");
    showToast("Patient created");
  };

  const captureFrame = () => {
    const canvas = canvasRef.current;
    if (!canvas || !selectedScan) return;
    const frame: CapturedFrame = {
      id: `frame-${Date.now()}`,
      time: new Date(),
      image: canvas.toDataURL("image/png"),
      angle,
      zoom,
    };
    setCapturedByScan((prev) => ({
      ...prev,
      [selectedScan.id]: [...(prev[selectedScan.id] ?? []), frame],
    }));
    showToast("Image saved");
  };

  const resetViewBoth = () => {
    setAngle(0);
    setZoom(1);
  };

  const confirmDelete = () => {
    if (!pendingDelete) return;
    if (pendingDelete.kind === "scan") {
      setPatientsData((prev) =>
        prev.map((patient) =>
          patient.id === pendingDelete.patientId
            ? { ...patient, scans: patient.scans.filter((s) => s.id !== pendingDelete.scanId) }
            : patient,
        ),
      );
      if (pendingDelete.scanId === selectedScanId) {
        const patient = patientsData.find((p) => p.id === pendingDelete.patientId);
        const remaining = (patient?.scans ?? []).filter((s) => s.id !== pendingDelete.scanId);
        const next = [...remaining].sort((a, b) => scanTime(b) - scanTime(a))[0];
        setSelectedScanId(next?.id ?? "");
        setAngle(0);
        setZoom(1);
      }
      showToast("Scan deleted");
    } else {
      setCapturedByScan((prev) => ({
        ...prev,
        [pendingDelete.scanId]: (prev[pendingDelete.scanId] ?? []).filter(
          (f) => f.id !== pendingDelete.frameId,
        ),
      }));
      showToast("Frame removed");
    }
    setPendingDelete(null);
  };

  const restoreDemo = () => {
    const fresh = clonePatients();
    setPatientsData(fresh);
    setCapturedByScan({});
    setReportsCreated([]);
    setFindingsByScan({});
    setEditingFindings(false);
    selectScan("p-amina", "scan-1");
    showToast("Demo data restored");
  };

  const toggleFullscreen = () => {
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => undefined);
    } else {
      void viewportWrapRef.current?.requestFullscreen?.().catch(() => undefined);
    }
  };

  useEffect(() => {
    if (viewStatus !== "ready") return;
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
  }, [viewStatus]);

  useEffect(() => {
    if (viewStatus !== "ready") return;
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
      const sliceOff = (sliceN - 60) * 0.35;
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
      blob(cx, h * 0.54 + sliceOff, w * 0.22, h * 0.3, "rgba(238,205,170,0.95)", "rgba(120,53,15,0.55)");
      blob(cx - w * 0.105, h * 0.4 + sliceOff, w * 0.088, h * 0.13, "rgba(250,226,196,0.98)", "rgba(146,64,14,0.5)");
      blob(cx + w * 0.13, h * 0.66 + sliceOff, w * 0.07, h * 0.1, "rgba(222,184,146,0.9)", "rgba(120,53,15,0.45)");
      blob(cx - w * 0.02, h * 0.72 + sliceOff, w * 0.05, h * 0.07, "rgba(230,199,165,0.85)", "rgba(120,53,15,0.4)");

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

      if (playing && !reduceMotion) {
        const sweepY = ((time / 14) % (h + 160)) - 80;
        const sweep = ctx.createLinearGradient(0, sweepY - 40, 0, sweepY + 40);
        sweep.addColorStop(0, "rgba(125,211,252,0)");
        sweep.addColorStop(0.5, "rgba(125,211,252,0.10)");
        sweep.addColorStop(1, "rgba(125,211,252,0)");
        ctx.fillStyle = sweep;
        ctx.fillRect(0, sweepY - 40, w, 80);
      }

      const capY = h * 0.4 + sliceOff;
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
      ctx.font = "600 13px Inter, sans-serif";
      ctx.fillText(bpdLabel, cx - capHalf, capY - 14);
      ctx.restore();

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
  }, [viewStatus, playing, angle, zoom, sliceN, reduceMotion, bpdLabel]);

  const pointerDist = () => {
    const pts = [...pointersRef.current.values()];
    if (pts.length < 2) return 0;
    return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
  };

  const onViewportPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    setInteracted(true);
    const pts = pointersRef.current;
    if (pts.size === 1) {
      dragRef.current = { x: event.clientX, y: event.clientY, angle };
      pinchRef.current = null;
    } else if (pts.size === 2) {
      dragRef.current = null;
      pinchRef.current = { dist: pointerDist(), zoom };
    }
  };

  const onViewportPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(event.pointerId)) return;
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pinchRef.current && pointersRef.current.size === 2) {
      const dist = pointerDist();
      if (dist > 0 && pinchRef.current.dist > 0) {
        setZoom(clamp(+(pinchRef.current.zoom * (dist / pinchRef.current.dist)).toFixed(2), 0.5, 3));
      }
    } else if (dragRef.current && pointersRef.current.size === 1) {
      const dx = event.clientX - dragRef.current.x;
      setAngle(clamp(Math.round(dragRef.current.angle + dx * 0.25), -180, 180));
    }
  };

  const onViewportPointerEnd = (event: React.PointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(event.pointerId);
    if (pointersRef.current.size < 2) pinchRef.current = null;
    if (pointersRef.current.size === 0) dragRef.current = null;
  };

  const onViewportKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      setInteracted(true);
      setAngle((prev) => clamp(prev - 15, -180, 180));
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      setInteracted(true);
      setAngle((prev) => clamp(prev + 15, -180, 180));
    } else if (event.key === "+" || event.key === "=") {
      event.preventDefault();
      setInteracted(true);
      setZoom((prev) => clamp(+(prev + 0.25).toFixed(2), 0.5, 3));
    } else if (event.key === "-") {
      event.preventDefault();
      setInteracted(true);
      setZoom((prev) => clamp(+(prev - 0.25).toFixed(2), 0.5, 3));
    }
  };

  const topResults = useMemo(() => {
    const q = topQuery.trim().toLowerCase();
    if (!q) return [];
    return patientsData
      .filter((p) => p.name.toLowerCase().includes(q) || p.mrn.toLowerCase().includes(q))
      .slice(0, 6);
  }, [topQuery, patientsData]);

  const depthCm = ((sliceN / 120) * 12).toFixed(1);
  const viewIsReset = angle === 0 && zoom === 1;

  const measurementsTable = () => (
    <div className="overflow-x-auto rounded-lg border border-[#E2E8F0]">
      <table className="w-full min-w-[340px] text-left text-sm">
        <caption className="sr-only">Fetal biometry measurements for the current scan</caption>
        <thead>
          <tr className="border-b border-[#E2E8F0] bg-[#F5F7FA]">
            <th scope="col" className={`${LABEL_CLS} px-4 py-3 font-semibold uppercase tracking-wide text-[#64748B]`}>Measurement</th>
            <th scope="col" className={`${LABEL_CLS} px-4 py-3 text-right font-semibold uppercase tracking-wide text-[#64748B]`}>Value</th>
            <th scope="col" className={`${LABEL_CLS} px-4 py-3 font-semibold uppercase tracking-wide text-[#64748B]`}>Unit</th>
            <th scope="col" className={`${LABEL_CLS} px-4 py-3 font-semibold uppercase tracking-wide text-[#64748B]`}>Status</th>
          </tr>
        </thead>
        <tbody>
          {measurements.map((row) => (
            <tr key={row.key} className="h-14 border-b border-[#E2E8F0] last:border-0 lg:h-12">
              <td className="px-4 py-3 font-medium text-[#0F172A]">{row.label}</td>
              <td className="px-4 py-3 text-right font-mono font-semibold text-[#0F172A]">{row.value}</td>
              <td className="px-4 py-3 text-[#475569]">{row.unit}</td>
              <td className="px-4 py-3">
                <Badge tone={row.status === "Normal" ? "success" : "warning"}>{row.status}</Badge>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  const panelError = (onRetry: () => void) => (
    <div role="alert" className="flex flex-col items-center rounded-lg border border-[#FCA5A5] bg-[#FEE2E2] px-4 py-6 text-center">
      <AlertTriangle className="h-5 w-5 text-[#991B1B]" aria-hidden="true" />
      <p className="mt-2 text-sm font-medium text-[#991B1B]">This panel could not be loaded.</p>
      <button type="button" onClick={onRetry} className={`${BTN_SECONDARY} mt-4`}>
        <RefreshCw className="h-4 w-4" aria-hidden="true" /> Retry
      </button>
    </div>
  );

  const scanListBlock = (inDrawer: boolean) => {
    if (!selectedPatient) return null;
    const showSearch = selectedPatient.scans.length > 20;
    const needle = scanListQuery.trim().toLowerCase();
    const visible = needle
      ? selectedPatient.scans.filter((s) => `${s.date} ${s.type} ${s.ga}`.toLowerCase().includes(needle))
      : selectedPatient.scans;
    const sorted = [...visible].sort((a, b) => scanTime(b) - scanTime(a));

    return (
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between gap-2 px-4 pb-2 pt-4">
          <h2 className="text-base font-semibold leading-6 text-[#0F172A]">Scans</h2>
          {inDrawer ? (
            <button
              type="button"
              onClick={() => setScanDrawerOpen(false)}
              aria-label="Close scans list"
              className={`inline-flex h-10 items-center gap-2 rounded-lg px-3 text-sm font-medium text-[#475569] hover:bg-[#F5F7FA] hover:text-[#0F172A] ${FOCUS_RING}`}
            >
              <X className="h-4 w-4" aria-hidden="true" /> Close
            </button>
          ) : (
            <span className="font-mono text-xs text-[#64748B]">{selectedPatient.scans.length} scans</span>
          )}
        </div>
        {showSearch ? (
          <div className="relative px-4 pb-3">
            <Search className="pointer-events-none absolute left-7 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" aria-hidden="true" />
            <label htmlFor={inDrawer ? "scan-search-drawer" : "scan-search"} className="sr-only">
              Search scans by date or gestational age
            </label>
            <input
              id={inDrawer ? "scan-search-drawer" : "scan-search"}
              type="search"
              value={scanListQuery}
              onChange={(event) => setScanListQuery(event.target.value)}
              placeholder="Search scans…"
              className={`${INPUT_CLS} pl-10`}
            />
          </div>
        ) : null}
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
          {selectedPatient.scans.length === 0 ? (
            <div className="flex flex-col items-center rounded-lg border border-dashed border-[#CBD5E1] bg-[#F5F7FA] px-4 py-8 text-center">
              <ScanLine className="h-5 w-5 text-[#64748B]" aria-hidden="true" />
              <p className="mt-2 text-sm font-medium text-[#0F172A]">No scans for this patient</p>
              <button type="button" onClick={() => setView("patients")} className={`${BTN_SECONDARY} mt-4`}>
                <Users className="h-4 w-4" aria-hidden="true" /> Change Patient
              </button>
            </div>
          ) : sorted.length === 0 ? (
            <div className="flex flex-col items-center rounded-lg border border-dashed border-[#CBD5E1] bg-[#F5F7FA] px-4 py-8 text-center">
              <Search className="h-5 w-5 text-[#64748B]" aria-hidden="true" />
              <p className="mt-2 text-sm font-medium text-[#0F172A]">No scans match your search</p>
              <button type="button" onClick={() => setScanListQuery("")} className={`${BTN_SECONDARY} mt-4`}>
                <X className="h-4 w-4" aria-hidden="true" /> Clear search
              </button>
            </div>
          ) : (
            <ul className="flex flex-col gap-2">
              {sorted.map((scan) => {
                const selected = scan.id === selectedScanId;
                return (
                  <li
                    key={scan.id}
                    className={`rounded-lg border-2 p-2 transition-colors ${
                      selected
                        ? "border-[#2563EB] bg-[#EFF6FF]"
                        : "border-[#E2E8F0] bg-white hover:border-[#CBD5E1] hover:bg-[#F5F7FA]"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        selectScan(selectedPatient.id, scan.id);
                        if (inDrawer) setScanDrawerOpen(false);
                      }}
                      aria-current={selected ? "true" : undefined}
                      aria-label={`Open scan from ${scan.date}, type ${scan.type}, gestational age ${scan.ga}`}
                      className={`flex w-full items-center gap-3 rounded-md p-1 text-left ${FOCUS_RING}`}
                    >
                      <ScanThumb className="h-10 w-14 rounded-md" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-[#0F172A]">{scan.date}</span>
                        <span className={`${META_CLS} block`}>
                          {scan.type} · {scan.ga} · {scan.duration}
                        </span>
                      </span>
                    </button>
                    <div className="flex items-center justify-between px-1 pb-1 pt-1">
                      {scan.status === "Complete" ? (
                        <Badge tone="success">Complete</Badge>
                      ) : (
                        <Badge tone="warning">Processing</Badge>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setPendingDelete({
                            kind: "scan",
                            patientId: selectedPatient.id,
                            scanId: scan.id,
                            label: `the scan from ${scan.date}`,
                          })
                        }
                        aria-label={`Delete scan from ${scan.date}`}
                        className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-[#991B1B] hover:bg-[#FEE2E2] ${FOCUS_RING}`}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" /> Delete
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    );
  };

  const viewerView = () => {
    const patient = selectedPatient;
    if (!patient) return null;
    const loading = viewStatus === "loading";

    return (
      <div>
        <button
          type="button"
          onClick={() => setView("patients")}
          className={`inline-flex h-10 items-center gap-1 rounded-lg px-2 text-sm font-medium text-[#2563EB] hover:bg-[#EFF6FF] ${FOCUS_RING}`}
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to Patients
        </button>

        <div className="mt-2 flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold leading-8 text-[#0F172A]">{patient.name}</h1>
            {loading ? (
              <div className="mt-2 h-4 w-64 animate-pulse rounded bg-[#E2E8F0]" aria-hidden="true" />
            ) : (
              <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-[#475569]">
                <span>
                  Patient ID: <span className="font-mono font-medium text-[#0F172A]">{patient.mrn}</span>
                </span>
                <span aria-hidden="true" className="text-[#CBD5E1]">|</span>
                <span>Date of birth: {patient.dob}</span>
                <Badge tone={patientStatusTone(patient.status)}>{patient.status}</Badge>
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => openReportFor(patient, selectedScan)} className={BTN_SECONDARY}>
              <FileText className="h-4 w-4" aria-hidden="true" /> View Report
            </button>
            <button type="button" onClick={() => openReportFor(patient, selectedScan)} className={BTN_PRIMARY}>
              <Download className="h-4 w-4" aria-hidden="true" /> Export Report
            </button>
          </div>
        </div>

        <div className="mt-4 flex lg:hidden">
          <button
            type="button"
            onClick={() => setScanDrawerOpen(true)}
            className={BTN_SECONDARY}
            aria-haspopup="dialog"
          >
            <ScanLine className="h-4 w-4" aria-hidden="true" /> Scans
            <span className="font-mono text-xs text-[#64748B]">({patient.scans.length})</span>
          </button>
        </div>

        <div className="mt-6 grid items-start gap-4 lg:grid-cols-[220px_minmax(0,1fr)_280px] lg:gap-6">
          <section aria-label="Scans for this patient" className={`${CARD} hidden max-h-[640px] lg:block`}>
            {loading ? (
              <div className="space-y-3 p-4" aria-hidden="true">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="h-20 animate-pulse rounded-lg bg-[#E2E8F0]" />
                ))}
              </div>
            ) : (
              scanListBlock(false)
            )}
          </section>

          <section aria-label="3D scan viewer" className={`${CARD} min-w-0 overflow-hidden`}>
            <div ref={viewportWrapRef} className="relative bg-[#0B1220]">
              {loading ? (
                <div className="flex aspect-[4/3] min-h-[320px] flex-col items-center justify-center gap-3 lg:min-h-[420px]" role="status">
                  <Loader2 className="h-8 w-8 animate-spin text-[#93C5FD]" aria-hidden="true" />
                  <p className="text-sm font-medium text-[#E2E8F0]">Loading scan...</p>
                </div>
              ) : viewStatus === "error" ? (
                <div className="flex aspect-[4/3] min-h-[320px] flex-col items-center justify-center gap-3 px-6 text-center lg:min-h-[420px]" role="alert">
                  <AlertTriangle className="h-8 w-8 text-[#FCA5A5]" aria-hidden="true" />
                  <p className="text-base font-semibold text-white">This scan could not be loaded.</p>
                  <button type="button" onClick={() => loadViewer(false)} className={`${BTN_SECONDARY} mt-2`}>
                    <RefreshCw className="h-4 w-4" aria-hidden="true" /> Retry
                  </button>
                </div>
              ) : !selectedScan ? (
                <div className="flex aspect-[4/3] min-h-[320px] flex-col items-center justify-center gap-3 px-6 text-center lg:min-h-[420px]">
                  <ScanLine className="h-8 w-8 text-[#64748B]" aria-hidden="true" />
                  <p className="text-base font-semibold text-white">No scan selected</p>
                  <p className="max-w-sm text-sm text-[#CBD5E1]">Pick a scan from the list or open a patient.</p>
                  <button type="button" onClick={() => setView("patients")} className={`${BTN_PRIMARY} mt-2`}>
                    <Users className="h-4 w-4" aria-hidden="true" /> Open Patients
                  </button>
                </div>
              ) : (
                <>
                  <div
                    ref={containerRef}
                    tabIndex={0}
                    role="application"
                    aria-label="3D scan viewport. Drag to rotate, pinch to zoom. Arrow keys rotate, plus and minus zoom, double-click resets rotation."
                    onPointerDown={onViewportPointerDown}
                    onPointerMove={onViewportPointerMove}
                    onPointerUp={onViewportPointerEnd}
                    onPointerCancel={onViewportPointerEnd}
                    onDoubleClick={() => setAngle(0)}
                    onKeyDown={onViewportKeyDown}
                    className={`relative aspect-[4/3] min-h-[320px] w-full cursor-grab touch-none select-none active:cursor-grabbing lg:min-h-[420px] ${FOCUS_RING}`}
                  >
                    <canvas
                      ref={canvasRef}
                      role="img"
                      aria-label="Simulated 3D ultrasound volume rendering of the fetus (demo visualization)"
                      className="absolute inset-0 h-full w-full"
                    />
                  </div>
                  <div className="pointer-events-none absolute left-3 top-3 flex items-center gap-2">
                    <span className="rounded-full border border-[#334155] bg-[#1E293B]/90 px-3 py-1 text-xs font-semibold text-[#E2E8F0]">
                      Slice {sliceN} of 120
                    </span>
                    <span className="rounded-full border border-[#334155] bg-[#1E293B]/90 px-3 py-1 text-xs font-semibold text-[#E2E8F0]">
                      3D
                    </span>
                  </div>
                  <div className="absolute right-3 top-3 flex gap-2">
                    <button
                      type="button"
                      onClick={toggleFullscreen}
                      className={`inline-flex h-11 items-center gap-2 rounded-lg border border-[#334155] bg-[#1E293B] px-3 text-sm font-medium text-[#E2E8F0] hover:bg-[#334155] lg:h-10 ${FOCUS_RING}`}
                    >
                      {isFullscreen ? (
                        <>
                          <Minimize className="h-4 w-4" aria-hidden="true" /> Exit Full Screen
                        </>
                      ) : (
                        <>
                          <Maximize className="h-4 w-4" aria-hidden="true" /> Full Screen
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={resetViewBoth}
                      disabled={viewIsReset}
                      className={`inline-flex h-11 items-center gap-2 rounded-lg border border-[#334155] bg-[#1E293B] px-3 text-sm font-medium text-[#E2E8F0] hover:bg-[#334155] disabled:cursor-not-allowed disabled:opacity-40 lg:h-10 ${FOCUS_RING}`}
                    >
                      <RotateCcw className="h-4 w-4" aria-hidden="true" /> Reset View
                    </button>
                  </div>
                  {!interacted ? (
                    <p className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap text-xs text-[#CBD5E1]">
                      Drag to rotate, pinch to zoom
                    </p>
                  ) : null}
                  <p className="pointer-events-none absolute bottom-3 left-3 hidden font-mono text-xs text-[#CBD5E1] sm:block">
                    MI 1.2 · TIs 0.4 · Gn 52
                  </p>
                  <p className="pointer-events-none absolute bottom-3 right-3 rounded-md bg-black/50 px-2 py-1 font-mono text-xs text-[#E2E8F0]">
                    ROT {angle}° · ZOOM {Math.round(zoom * 100)}%
                  </p>
                </>
              )}
            </div>

            <div className="border-t border-[#E2E8F0]">
              <div className="flex flex-wrap items-center gap-2 px-4 py-3 max-lg:sticky max-lg:bottom-0 max-lg:z-10 max-lg:bg-white">
                <button
                  type="button"
                  onClick={() => setPlaying((prev) => !prev)}
                  aria-pressed={playing}
                  className={BTN_SECONDARY}
                >
                  {playing ? (
                    <>
                      <Pause className="h-4 w-4" aria-hidden="true" /> Pause
                    </>
                  ) : (
                    <>
                      <Play className="h-4 w-4" aria-hidden="true" /> Play
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => { setInteracted(true); setAngle((prev) => clamp(prev - 15, -180, 180)); }}
                  disabled={angle <= -180}
                  className={BTN_SECONDARY}
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" /> Rotate Left
                </button>
                <span className="w-14 text-center font-mono text-sm font-medium text-[#0F172A]" aria-live="polite">
                  {angle}°
                </span>
                <button
                  type="button"
                  onClick={() => { setInteracted(true); setAngle((prev) => clamp(prev + 15, -180, 180)); }}
                  disabled={angle >= 180}
                  className={BTN_SECONDARY}
                >
                  <RotateCw className="h-4 w-4" aria-hidden="true" /> Rotate Right
                </button>
                <button
                  type="button"
                  onClick={() => setZoom((prev) => clamp(+(prev - 0.25).toFixed(2), 0.5, 3))}
                  disabled={zoom <= 0.5}
                  className={BTN_SECONDARY}
                >
                  <ZoomOut className="h-4 w-4" aria-hidden="true" /> Zoom Out
                </button>
                <span className="w-16 text-center font-mono text-sm font-medium text-[#0F172A]" aria-live="polite">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoom((prev) => clamp(+(prev + 0.25).toFixed(2), 0.5, 3))}
                  disabled={zoom >= 3}
                  className={BTN_SECONDARY}
                >
                  <ZoomIn className="h-4 w-4" aria-hidden="true" /> Zoom In
                </button>
                <button type="button" onClick={resetViewBoth} disabled={viewIsReset} className={BTN_SECONDARY}>
                  <RefreshCw className="h-4 w-4" aria-hidden="true" /> Reset View
                </button>
                <button type="button" onClick={captureFrame} disabled={!selectedScan || viewStatus !== "ready"} className={`${BTN_PRIMARY} ml-auto`}>
                  <Camera className="h-4 w-4" aria-hidden="true" /> Capture Frame
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-3 border-t border-[#E2E8F0] px-4 py-3">
                <label htmlFor="slice-slider" className="sr-only">
                  Slice position, 1 to 120
                </label>
                <input
                  id="slice-slider"
                  type="range"
                  min={1}
                  max={120}
                  value={sliceN}
                  onChange={(event) => setSliceN(Number(event.target.value))}
                  className={`h-8 min-w-40 flex-1 cursor-pointer accent-[#2563EB] ${FOCUS_RING}`}
                />
                <span className="text-sm font-medium text-[#0F172A]">Slice {sliceN} of 120</span>
                <span className="font-mono text-sm text-[#475569]">{depthCm} cm</span>
              </div>

              <div className="border-t border-[#E2E8F0] px-4 py-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-semibold leading-6 text-[#0F172A]">Captured frames</h3>
                  <span className="font-mono text-xs text-[#64748B]">{currentFrames.length} saved</span>
                </div>
                {currentFrames.length === 0 ? (
                  <div className="mt-3 flex flex-col items-center rounded-lg border border-dashed border-[#CBD5E1] bg-[#F5F7FA] px-4 py-6 text-center">
                    <Camera className="h-5 w-5 text-[#64748B]" aria-hidden="true" />
                    <p className="mt-2 text-sm font-medium text-[#0F172A]">No frames captured yet</p>
                    <p className={`${META_CLS} mt-1 max-w-sm`}>
                      Capture Frame saves a still image of the current view to this filmstrip.
                    </p>
                  </div>
                ) : (
                  <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 2xl:grid-cols-4">
                    {currentFrames.map((frame, index) => (
                      <li key={frame.id} className="rounded-lg border border-[#E2E8F0] bg-white p-2">
                        <img
                          src={frame.image}
                          alt={`Captured frame ${index + 1} at ${frame.angle} degrees rotation, ${Math.round(frame.zoom * 100)} percent zoom`}
                          className="h-24 w-full rounded-md object-cover"
                        />
                        <p className="mt-2 font-mono text-xs text-[#475569]">
                          {frame.time.toLocaleTimeString("en-GB")} · {frame.angle}° · {Math.round(frame.zoom * 100)}%
                        </p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          <a
                            href={frame.image}
                            download={`ultrasound-frame-${index + 1}.png`}
                            aria-label={`Download captured frame ${index + 1}`}
                            className={`inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm font-medium text-[#0F172A] hover:bg-[#F5F7FA] ${FOCUS_RING}`}
                          >
                            <Download className="h-4 w-4" aria-hidden="true" /> Download
                          </a>
                          <button
                            type="button"
                            onClick={() =>
                              setPendingDelete({
                                kind: "frame",
                                scanId: selectedScan?.id ?? "",
                                frameId: frame.id,
                                label: `the frame captured at ${frame.time.toLocaleTimeString("en-GB")}`,
                              })
                            }
                            aria-label={`Remove captured frame ${index + 1}`}
                            className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-[#991B1B] hover:bg-[#FEE2E2] ${FOCUS_RING}`}
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" /> Remove
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </section>

          <aside aria-label="Scan details and measurements" className={`${CARD} min-w-0 p-4 lg:p-6`}>
            <h2 className="text-base font-semibold leading-6 text-[#0F172A]">Scan Details</h2>
            {detailsStatus === "loading" ? (
              <div className="mt-4 space-y-3" aria-hidden="true">
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <div key={i}>
                    <div className="h-3 w-20 animate-pulse rounded bg-[#E2E8F0]" />
                    <div className="mt-1 h-4 w-36 animate-pulse rounded bg-[#E2E8F0]" />
                  </div>
                ))}
              </div>
            ) : detailsStatus === "error" ? (
              <div className="mt-4">{panelError(retryDetails)}</div>
            ) : !selectedScan ? (
              <p className="mt-4 text-sm text-[#475569]">No scan selected. Pick a scan to see its details.</p>
            ) : (
              <>
                <div className="mt-4 grid grid-cols-3 gap-4 lg:hidden">
                  <div>
                    <p className={LABEL_CLS}>Patient</p>
                    <p className="mt-1 truncate text-sm font-medium text-[#0F172A]">{patient.name}</p>
                  </div>
                  <div>
                    <p className={LABEL_CLS}>Scan date</p>
                    <p className="mt-1 text-sm text-[#0F172A]">{selectedScan.date}</p>
                  </div>
                  <div>
                    <p className={LABEL_CLS}>Gestational age</p>
                    <p className="mt-1 text-sm text-[#0F172A]">{selectedScan.ga}</p>
                  </div>
                </div>

                <dl className="mt-4 hidden space-y-3 lg:block">
                  {[
                    ["Patient name", patient.name],
                    ["Patient ID", patient.mrn],
                    ["Date of birth", patient.dob],
                    ["Scan date", selectedScan.date],
                    ["Gestational age", selectedScan.ga],
                    ["Scan type", selectedScan.type],
                    ["Operator", patient.operator],
                  ].map(([label, value]) => (
                    <div key={label}>
                      <dt className={LABEL_CLS}>{label}</dt>
                      <dd className="mt-1 text-sm text-[#0F172A]">{value}</dd>
                    </div>
                  ))}
                </dl>

                <div className="mt-6 flex items-center justify-between gap-2">
                  <h3 className="text-base font-semibold leading-6 text-[#0F172A]">Measurements</h3>
                  <button
                    type="button"
                    onClick={() => setMeasurementsOpen((prev) => !prev)}
                    aria-expanded={measurementsOpen}
                    className={`inline-flex h-10 items-center gap-2 rounded-lg px-3 text-sm font-medium text-[#2563EB] hover:bg-[#EFF6FF] lg:hidden ${FOCUS_RING}`}
                  >
                    {measurementsOpen ? (
                      <>
                        <ChevronUp className="h-4 w-4" aria-hidden="true" /> Hide measurements
                      </>
                    ) : (
                      <>
                        <ChevronDown className="h-4 w-4" aria-hidden="true" /> Show measurements
                      </>
                    )}
                  </button>
                </div>
                <div className={`${measurementsOpen ? "block" : "hidden"} mt-3 lg:block`}>
                  {measurementsTable()}
                  <p className={`${META_CLS} mt-2`}>Values are for reference only.</p>
                </div>
              </>
            )}
          </aside>
        </div>
      </div>
    );
  };

  const dashboardView = () => {
    const latestDay = flatScans[0] ? flatScans[0].scan.date.split(",")[0] : "";
    const scansToday = flatScans.filter((item) => item.scan.date.startsWith(latestDay)).length;
    const activeCount = patientsData.filter((p) => p.status === "Active").length;
    const pendingScans = flatScans.filter((item) => item.scan.status === "Processing");
    const systemWarning = pendingScans.length > 0;
    const recentScans = flatScans.slice(0, 5);
    const recentReports = flatScans.filter((item) => item.scan.status === "Complete").slice(0, 5);

    const panelShell = (
      title: string,
      linkLabel: string,
      onLink: () => void,
      status: LoadStatus,
      onRetry: () => void,
      body: React.ReactNode,
      className?: string,
    ) => (
      <section className={`${CARD} p-4 lg:p-6 ${className ?? ""}`}>
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold leading-6 text-[#0F172A]">{title}</h2>
          <button
            type="button"
            onClick={onLink}
            className={`inline-flex h-10 items-center gap-1 rounded-lg px-2 text-sm font-medium text-[#2563EB] hover:bg-[#EFF6FF] ${FOCUS_RING}`}
          >
            {linkLabel} <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <div className="mt-4">
          {status === "loading" ? (
            <div className="h-44 animate-pulse rounded-lg bg-[#E2E8F0]" aria-hidden="true" />
          ) : status === "error" ? (
            panelError(onRetry)
          ) : (
            body
          )}
        </div>
      </section>
    );

    const recentScansBody =
      recentScans.length === 0 ? (
        <div className="flex flex-col items-center rounded-lg border border-dashed border-[#CBD5E1] bg-[#F5F7FA] px-4 py-8 text-center">
          <ScanLine className="h-5 w-5 text-[#64748B]" aria-hidden="true" />
          <p className="mt-2 text-sm font-medium text-[#0F172A]">No scans yet</p>
          <button type="button" onClick={createNewPatient} className={`${BTN_PRIMARY} mt-4`}>
            <Plus className="h-4 w-4" aria-hidden="true" /> New Patient
          </button>
        </div>
      ) : (
        <ul className="flex flex-col divide-y divide-[#E2E8F0]">
          {recentScans.map(({ patient, scan }) => (
            <li key={scan.id}>
              <button
                type="button"
                onClick={() => openScan(patient, scan)}
                aria-label={`Open scan for ${patient.name} from ${scan.date} in the 3D viewer`}
                className={`flex min-h-11 w-full items-center gap-4 rounded-lg p-2 text-left hover:bg-[#F5F7FA] ${FOCUS_RING}`}
              >
                <ScanThumb className="h-12 w-16" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-[#0F172A]">{patient.name}</span>
                  <span className={`${META_CLS} block`}>
                    {scan.date} · {scan.ga}
                  </span>
                </span>
                {scan.status === "Complete" ? (
                  <Badge tone="success">Normal</Badge>
                ) : (
                  <Badge tone="warning">Needs Review</Badge>
                )}
              </button>
            </li>
          ))}
        </ul>
      );

    const alertsBody =
      pendingScans.length === 0 ? (
        <p className="flex items-center gap-2 text-sm font-medium text-[#166534]">
          <Check className="h-5 w-5" aria-hidden="true" /> No open alerts
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-[#E2E8F0]">
          {pendingScans.slice(0, 4).map(({ patient, scan }) => (
            <li key={scan.id} className="flex min-h-11 items-center gap-3 py-2">
              <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#D97706]" />
              <p className="min-w-0 flex-1 text-sm text-[#0F172A]">
                Scan processing — {patient.name}, {scan.date}
              </p>
              <span className={`${META_CLS} shrink-0`}>{scan.date.split(",")[0]}</span>
            </li>
          ))}
        </ul>
      );

    const reportsBody =
      recentReports.length === 0 ? (
        <div className="flex flex-col items-center rounded-lg border border-dashed border-[#CBD5E1] bg-[#F5F7FA] px-4 py-8 text-center">
          <FileText className="h-5 w-5 text-[#64748B]" aria-hidden="true" />
          <p className="mt-2 text-sm font-medium text-[#0F172A]">No reports yet</p>
          <button
            type="button"
            onClick={() => selectedPatient && openReportFor(selectedPatient, selectedScan)}
            className={`${BTN_PRIMARY} mt-4`}
          >
            <FileText className="h-4 w-4" aria-hidden="true" /> Create Report
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-[#E2E8F0]">
          <table className="w-full min-w-[560px] text-left text-sm">
            <caption className="sr-only">Recent ultrasound reports</caption>
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F5F7FA]">
                <th scope="col" className={`${LABEL_CLS} px-4 py-3 font-semibold uppercase tracking-wide text-[#64748B]`}>Report</th>
                <th scope="col" className={`${LABEL_CLS} px-4 py-3 font-semibold uppercase tracking-wide text-[#64748B]`}>Patient</th>
                <th scope="col" className={`${LABEL_CLS} px-4 py-3 font-semibold uppercase tracking-wide text-[#64748B]`}>Date</th>
                <th scope="col" className={`${LABEL_CLS} px-4 py-3 font-semibold uppercase tracking-wide text-[#64748B]`}>Status</th>
                <th scope="col" className={`${LABEL_CLS} px-4 py-3 text-right font-semibold uppercase tracking-wide text-[#64748B]`}>Action</th>
              </tr>
            </thead>
            <tbody>
              {recentReports.map(({ patient, scan }, index) => {
                const reportId = `R-${2405 - index}`;
                return (
                  <tr
                    key={scan.id}
                    onClick={() => openReportFor(patient, scan)}
                    className="h-14 cursor-pointer border-b border-[#E2E8F0] last:border-0 hover:bg-[#F5F7FA] lg:h-12"
                  >
                    <td className="px-4 py-3 font-mono font-medium text-[#0F172A]">{reportId}</td>
                    <td className="px-4 py-3 font-medium text-[#0F172A]">{patient.name}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-[#475569]">{scan.date}</td>
                    <td className="px-4 py-3">
                      <Badge tone="success">Complete</Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          openReportFor(patient, scan);
                        }}
                        aria-label={`View report ${reportId} for ${patient.name}`}
                        className={`${BTN_SECONDARY} h-10 px-3 lg:h-10`}
                      >
                        <FileText className="h-4 w-4" aria-hidden="true" /> View Report
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      );

    const tileCls = `${CARD} flex min-h-11 flex-col gap-2 p-4 text-left lg:p-6`;
    const iconTile = (tone: "accent" | "warning" | "success", Icon: typeof ScanLine) => (
      <span
        aria-hidden="true"
        className={`grid h-10 w-10 place-items-center rounded-lg ${
          tone === "accent"
            ? "bg-[#EFF6FF] text-[#2563EB]"
            : tone === "warning"
              ? "bg-[#FEF3C7] text-[#92400E]"
              : "bg-[#DCFCE7] text-[#166534]"
        }`}
      >
        <Icon className="h-5 w-5" />
      </span>
    );

    return (
      <div>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold leading-8 text-[#0F172A]">Dashboard</h1>
            <p className="mt-1 text-sm text-[#475569]">Today&apos;s overview</p>
          </div>
          <button type="button" onClick={createNewPatient} className={BTN_PRIMARY}>
            <Plus className="h-4 w-4" aria-hidden="true" /> New Patient
          </button>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:gap-6 xl:grid-cols-4">
          <div className={tileCls} title="Summary only" aria-label={`Scans today: ${scansToday}. Summary only.`}>
            {iconTile("accent", ScanLine)}
            <p className="text-sm font-medium text-[#475569]">Scans Today</p>
            <p className="text-2xl font-semibold leading-8 text-[#0F172A]">{scansToday}</p>
            <p className={`${META_CLS} hidden lg:block`}>Across {patientsData.length} patients</p>
          </div>

          <button
            type="button"
            onClick={() => {
              setPage(1);
              setView("patients");
            }}
            aria-label={`Patients: ${patientsData.length}. Open patient list.`}
            className={`${tileCls} transition-colors hover:border-[#CBD5E1] hover:bg-[#F5F7FA] ${FOCUS_RING}`}
          >
            {iconTile("accent", Users)}
            <span className="text-sm font-medium text-[#475569]">Patients</span>
            <span className="text-2xl font-semibold leading-8 text-[#0F172A]">{patientsData.length}</span>
            <span className={`${META_CLS} hidden lg:block`}>{activeCount} active</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setStatusFilter("Pending");
              setPage(1);
              setView("patients");
            }}
            aria-label={`Reports pending: ${pendingScans.length}. Open patient list with pending filter.`}
            className={`${tileCls} transition-colors hover:border-[#CBD5E1] hover:bg-[#F5F7FA] ${FOCUS_RING}`}
          >
            {iconTile("warning", FileText)}
            <span className="text-sm font-medium text-[#475569]">Reports Pending</span>
            <span className={`text-2xl font-semibold leading-8 ${pendingScans.length > 0 ? "text-[#92400E]" : "text-[#0F172A]"}`}>
              {pendingScans.length}
            </span>
            <span className={`${META_CLS} hidden lg:block`}>
              {pendingScans.length > 0 ? "Scans processing" : "Nothing pending"}
            </span>
          </button>

          <div
            className={tileCls}
            title="Summary only"
            aria-label={`System status: ${systemWarning ? "Warning" : "Normal"}. Summary only.`}
          >
            <span className="flex items-center gap-2">
              {iconTile(systemWarning ? "warning" : "success", Activity)}
              <span
                aria-hidden="true"
                className={`h-2.5 w-2.5 rounded-full ${systemWarning ? "bg-[#D97706]" : "bg-[#16A34A]"}`}
              />
            </span>
            <p className="text-sm font-medium text-[#475569]">System Status</p>
            <p className={`text-2xl font-semibold leading-8 ${systemWarning ? "text-[#92400E]" : "text-[#166534]"}`}>
              {systemWarning ? "Warning" : "Normal"}
            </p>
            <p className={`${META_CLS} hidden lg:block`}>
              {systemWarning ? "Scans processing" : "All systems normal"}
            </p>
          </div>
        </div>

        <div className="mt-6 grid gap-6 lg:mt-8 xl:grid-cols-3">
          {panelShell(
            "Recent Scans",
            "View all scans",
            () => setView("patients"),
            dashStatus.scans,
            () => retryPanel("scans"),
            recentScansBody,
            "xl:col-span-2",
          )}
          {panelShell(
            "Active Alerts",
            "View reports",
            () => selectedPatient && openReportFor(selectedPatient, selectedScan),
            dashStatus.alerts,
            () => retryPanel("alerts"),
            alertsBody,
          )}
        </div>

        <div className="mt-6 lg:mt-8">
          {panelShell(
            "Recent Reports",
            "View all reports",
            () => {
              setReportsOnly(true);
              setPage(1);
              setView("patients");
            },
            dashStatus.reports,
            () => retryPanel("reports"),
            reportsBody,
          )}
        </div>
      </div>
    );
  };

  const patientsView = () => {
    const DAY = 24 * 60 * 60 * 1000;
    const gaDays = (ga: string): number => {
      const match = ga.match(/(\d+)\s*weeks?(?:\s*(\d+)\s*days?)?/);
      if (!match) return -1;
      return Number(match[1]) * 7 + Number(match[2] ?? 0);
    };

    const filtered = patientsData.filter((patient) => {
      const q = listQuery.trim().toLowerCase();
      if (q && !patient.name.toLowerCase().includes(q) && !patient.mrn.toLowerCase().includes(q)) return false;
      if (statusFilter !== "All" && patient.status !== statusFilter) return false;
      if (reportsOnly && !patient.scans.some((s) => s.status === "Complete")) return false;
      if (dateFilter !== "all") {
        const latest = latestScan(patient);
        if (!latest) return false;
        const t = scanTime(latest);
        if (dateFilter === "7" && t < anchorTime - 7 * DAY) return false;
        if (dateFilter === "30" && t < anchorTime - 30 * DAY) return false;
        if (dateFilter === "older" && t >= anchorTime - 30 * DAY) return false;
      }
      return true;
    });

    const sorted = [...filtered].sort((a, b) => {
      const dir = sortDir === "asc" ? 1 : -1;
      if (sortKey === "name") return dir * a.name.localeCompare(b.name);
      if (sortKey === "id") return dir * a.mrn.localeCompare(b.mrn);
      if (sortKey === "date") {
        const ta = latestScan(a) ? scanTime(latestScan(a) as DemoScan) : -1;
        const tb = latestScan(b) ? scanTime(latestScan(b) as DemoScan) : -1;
        return dir * (ta - tb);
      }
      const gaA = latestScan(a) ? gaDays(latestScan(a)!.ga) : -1;
      const gaB = latestScan(b) ? gaDays(latestScan(b)!.ga) : -1;
      if (gaA === -1 && gaB === -1) return 0;
      if (gaA === -1) return 1;
      if (gaB === -1) return -1;
      return dir * (gaA - gaB);
    });

    const pageSize = 8;
    const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
    const safePage = clamp(page, 1, totalPages);
    const paged = sorted.slice((safePage - 1) * pageSize, safePage * pageSize);
    const showingFrom = sorted.length === 0 ? 0 : (safePage - 1) * pageSize + 1;
    const showingTo = (safePage - 1) * pageSize + paged.length;

    const clearFilters = () => {
      setListQuery("");
      setStatusFilter("All");
      setDateFilter("all");
      setReportsOnly(false);
      setPage(1);
    };

    const toggleSort = (key: "name" | "id" | "date" | "ga") => {
      if (sortKey === key) {
        setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
      } else {
        setSortKey(key);
        setSortDir(key === "name" || key === "id" ? "asc" : "desc");
      }
    };

    const thBtn = (key: "name" | "id" | "date" | "ga", label: string, hideBelowLg = false) => (
      <th
        scope="col"
        aria-sort={sortKey === key ? (sortDir === "asc" ? "ascending" : "descending") : "none"}
        className={`${LABEL_CLS} px-4 py-3 font-semibold uppercase tracking-wide text-[#64748B] ${hideBelowLg ? "hidden lg:table-cell" : ""}`}
      >
        <button
          type="button"
          onClick={() => toggleSort(key)}
          aria-label={`Sort by ${label.toLowerCase()}`}
          className={`inline-flex h-10 items-center gap-1 rounded-md px-1 font-semibold uppercase tracking-wide text-[#64748B] hover:text-[#0F172A] ${FOCUS_RING}`}
        >
          {label}
          {sortKey === key ? (
            sortDir === "asc" ? (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            )
          ) : (
            <ArrowUpDown className="h-4 w-4 opacity-60" aria-hidden="true" />
          )}
        </button>
      </th>
    );

    const viewMenu = (patient: DemoPatient) => (
      <div className="relative flex justify-end lg:hidden">
        <button
          type="button"
          aria-haspopup="menu"
          aria-expanded={openViewMenuId === patient.id}
          aria-label={`View actions for ${patient.name}`}
          onClick={(event) => {
            event.stopPropagation();
            setOpenViewMenuId((prev) => (prev === patient.id ? null : patient.id));
          }}
          className={`${BTN_SECONDARY} px-3`}
        >
          <ChevronDown className="h-4 w-4" aria-hidden="true" /> View
        </button>
        {openViewMenuId === patient.id ? (
          <div
            role="menu"
            className="absolute right-0 top-full z-30 mt-1 flex w-52 flex-col rounded-lg border border-[#E2E8F0] bg-white p-1 shadow-lg"
          >
            <button
              type="button"
              role="menuitem"
              onClick={(event) => {
                event.stopPropagation();
                setOpenViewMenuId(null);
                openScan(patient);
              }}
              className={`flex h-11 items-center gap-2 rounded-md px-3 text-left text-sm font-medium text-[#0F172A] hover:bg-[#F5F7FA] ${FOCUS_RING}`}
            >
              <ScanLine className="h-4 w-4" aria-hidden="true" /> Open Scan
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={(event) => {
                event.stopPropagation();
                setOpenViewMenuId(null);
                openReportFor(patient);
              }}
              className={`flex h-11 items-center gap-2 rounded-md px-3 text-left text-sm font-medium text-[#0F172A] hover:bg-[#F5F7FA] ${FOCUS_RING}`}
            >
              <FileText className="h-4 w-4" aria-hidden="true" /> View Report
            </button>
          </div>
        ) : null}
      </div>
    );

    return (
      <div>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold leading-8 text-[#0F172A]">Patients</h1>
            <p className="mt-1 text-sm text-[#475569]">All patients in the workspace</p>
          </div>
          <button type="button" onClick={createNewPatient} className={BTN_PRIMARY}>
            <Plus className="h-4 w-4" aria-hidden="true" /> New Patient
          </button>
        </div>

        <div className="mt-6 flex flex-col gap-4 lg:flex-row lg:items-end">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute bottom-3 left-3 h-4 w-4 text-[#64748B]" aria-hidden="true" />
            <label htmlFor="patient-list-search" className="sr-only">
              Search patients by name or patient ID
            </label>
            <input
              id="patient-list-search"
              type="search"
              value={listQuery}
              onChange={(event) => {
                setListQuery(event.target.value);
                setPage(1);
              }}
              placeholder="Search by name or patient ID…"
              className={`${INPUT_CLS} pl-10`}
            />
          </div>
          <div className="grid grid-cols-2 gap-4 lg:flex lg:gap-4">
            <div className="flex flex-col gap-1">
              <label htmlFor="status-filter" className={LABEL_CLS}>
                Status
              </label>
              <select
                id="status-filter"
                value={statusFilter}
                onChange={(event) => {
                  setStatusFilter(event.target.value as "All" | PatientStatus);
                  setPage(1);
                }}
                className={`${INPUT_CLS} lg:w-44`}
              >
                <option value="All">All</option>
                <option value="Active">Active</option>
                <option value="Pending">Pending</option>
                <option value="Archived">Archived</option>
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="date-filter" className={LABEL_CLS}>
                Last scan date
              </label>
              <select
                id="date-filter"
                value={dateFilter}
                onChange={(event) => {
                  setDateFilter(event.target.value as "all" | "7" | "30" | "older");
                  setPage(1);
                }}
                className={`${INPUT_CLS} lg:w-48`}
              >
                <option value="all">All dates</option>
                <option value="7">Last 7 days</option>
                <option value="30">Last 30 days</option>
                <option value="older">Older than 30 days</option>
              </select>
            </div>
          </div>
        </div>

        {reportsOnly ? (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Badge tone="accent">Showing patients with reports</Badge>
            <button
              type="button"
              onClick={() => {
                setReportsOnly(false);
                setPage(1);
              }}
              className={`inline-flex h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-[#2563EB] hover:bg-[#EFF6FF] ${FOCUS_RING}`}
            >
              <X className="h-4 w-4" aria-hidden="true" /> Clear reports filter
            </button>
          </div>
        ) : null}

        <div className={`${CARD} mt-6 overflow-hidden`}>
          {listStatus === "loading" ? (
            <div className="space-y-3 p-4 lg:p-6" role="status" aria-label="Loading patients">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="h-14 animate-pulse rounded-lg bg-[#E2E8F0]" aria-hidden="true" />
              ))}
            </div>
          ) : listStatus === "error" ? (
            <div className="p-4 lg:p-6">{panelError(loadPatients)}</div>
          ) : sorted.length === 0 ? (
            <div className="flex flex-col items-center px-4 py-12 text-center">
              <Users className="h-5 w-5 text-[#64748B]" aria-hidden="true" />
              <p className="mt-2 text-base font-semibold text-[#0F172A]">No patients found</p>
              <p className={`${META_CLS} mt-1 max-w-sm`}>
                No patients match the current search and filters. Clear the filters to see everyone.
              </p>
              <button type="button" onClick={clearFilters} className={`${BTN_SECONDARY} mt-4`}>
                <X className="h-4 w-4" aria-hidden="true" /> Clear filters
              </button>
            </div>
          ) : (
            <>
              <div className="hidden overflow-x-auto min-[820px]:block">
                <table className="w-full text-left text-sm">
                  <caption className="sr-only">Patients with last scan date, gestational age and status</caption>
                  <thead>
                    <tr className="border-b border-[#E2E8F0] bg-[#F5F7FA]">
                      {thBtn("name", "Patient")}
                      {thBtn("id", "ID", true)}
                      {thBtn("date", "Last Scan Date")}
                      {thBtn("ga", "Gestational Age", true)}
                      <th scope="col" className={`${LABEL_CLS} px-4 py-3 font-semibold uppercase tracking-wide text-[#64748B]`}>
                        Status
                      </th>
                      <th scope="col" className={`${LABEL_CLS} px-4 py-3 text-right font-semibold uppercase tracking-wide text-[#64748B]`}>
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {paged.map((patient) => {
                      const latest = latestScan(patient);
                      return (
                        <tr
                          key={patient.id}
                          onClick={() => openScan(patient)}
                          className="h-14 cursor-pointer border-b border-[#E2E8F0] last:border-0 hover:bg-[#F5F7FA] lg:h-12"
                        >
                          <td className="px-4 py-3">
                            <span className="block font-medium text-[#0F172A]">{patient.name}</span>
                            <span className={`${META_CLS} block font-mono lg:hidden`}>{patient.mrn}</span>
                          </td>
                          <td className="hidden px-4 py-3 font-mono text-[#475569] lg:table-cell">{patient.mrn}</td>
                          <td className="whitespace-nowrap px-4 py-3 text-[#475569]">{latest ? latest.date : "—"}</td>
                          <td className="hidden px-4 py-3 text-[#475569] lg:table-cell">{latest ? latest.ga : "—"}</td>
                          <td className="px-4 py-3">
                            <Badge tone={patientStatusTone(patient.status)}>{patient.status}</Badge>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center justify-end gap-2">
                              <span className="hidden gap-2 lg:inline-flex">
                                <button
                                  type="button"
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    openScan(patient);
                                  }}
                                  aria-label={`Open scan for ${patient.name}`}
                                  className={`${BTN_SECONDARY} h-10 px-3`}
                                >
                                  <ScanLine className="h-4 w-4" aria-hidden="true" /> Open Scan
                                </button>
                                <button
                                  type="button"
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    openReportFor(patient);
                                  }}
                                  aria-label={`View report for ${patient.name}`}
                                  className={`${BTN_SECONDARY} h-10 px-3`}
                                >
                                  <FileText className="h-4 w-4" aria-hidden="true" /> View Report
                                </button>
                              </span>
                              {viewMenu(patient)}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <ul className="grid gap-4 p-4 min-[820px]:hidden sm:grid-cols-2">
                {paged.map((patient) => {
                  const latest = latestScan(patient);
                  const expanded = openViewMenuId === patient.id;
                  return (
                    <li key={patient.id} className={`${CARD} p-4`}>
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-base font-semibold leading-6 text-[#0F172A]">{patient.name}</p>
                          <p className={`${META_CLS} font-mono`}>{patient.mrn}</p>
                        </div>
                        <Badge tone={patientStatusTone(patient.status)}>{patient.status}</Badge>
                      </div>
                      <dl className="mt-3 space-y-2 text-sm">
                        <div className="flex justify-between gap-3">
                          <dt className={LABEL_CLS}>Last scan</dt>
                          <dd className="text-[#0F172A]">{latest ? latest.date : "—"}</dd>
                        </div>
                        <div className="flex justify-between gap-3">
                          <dt className={LABEL_CLS}>Gestational age</dt>
                          <dd className="text-[#0F172A]">{latest ? latest.ga : "—"}</dd>
                        </div>
                      </dl>
                      <button
                        type="button"
                        aria-expanded={expanded}
                        aria-label={`View actions for ${patient.name}`}
                        onClick={() => setOpenViewMenuId((prev) => (prev === patient.id ? null : patient.id))}
                        className={`${BTN_SECONDARY} mt-4 w-full`}
                      >
                        <ChevronDown className="h-4 w-4" aria-hidden="true" /> View
                      </button>
                      {expanded ? (
                        <div className="mt-2 flex flex-col gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setOpenViewMenuId(null);
                              openScan(patient);
                            }}
                            className={`${BTN_SECONDARY} w-full`}
                          >
                            <ScanLine className="h-4 w-4" aria-hidden="true" /> Open Scan
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setOpenViewMenuId(null);
                              openReportFor(patient);
                            }}
                            className={`${BTN_SECONDARY} w-full`}
                          >
                            <FileText className="h-4 w-4" aria-hidden="true" /> View Report
                          </button>
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </div>

        {listStatus === "ready" && sorted.length > 0 ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-[#475569]">
              Showing {showingFrom}–{showingTo} of {sorted.length}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((prev) => clamp(prev - 1, 1, totalPages))}
                className={BTN_SECONDARY}
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" /> Previous
              </button>
              <span className="hidden flex-wrap gap-1 lg:inline-flex" aria-label="Pagination pages">
                {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => (
                  <button
                    key={pageNum}
                    type="button"
                    onClick={() => setPage(pageNum)}
                    aria-current={pageNum === safePage ? "page" : undefined}
                    aria-label={`Go to page ${pageNum}`}
                    className={`h-10 w-10 rounded-lg border text-sm font-medium ${FOCUS_RING} ${
                      pageNum === safePage
                        ? "border-[#2563EB] bg-[#2563EB] text-white"
                        : "border-[#CBD5E1] bg-white text-[#0F172A] hover:bg-[#F5F7FA]"
                    }`}
                  >
                    {pageNum}
                  </button>
                ))}
              </span>
              <span className="text-sm font-medium text-[#475569] lg:hidden">
                Page {safePage} of {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((prev) => clamp(prev + 1, 1, totalPages))}
                className={BTN_SECONDARY}
              >
                Next <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        ) : null}
      </div>
    );
  };

  const reportView = () => {
    const patient = selectedPatient;
    const scan = selectedScan;
    const savedFindings = scan ? findingsByScan[scan.id] ?? FINDINGS_DEFAULT : FINDINGS_DEFAULT;
    const hasReport = scan ? scan.status === "Complete" || reportsCreated.includes(scan.id) : false;
    const unsaved = editingFindings && draftFindings !== savedFindings;

    const startEdit = () => {
      setDraftFindings(savedFindings);
      setEditingFindings(true);
    };

    const saveFindings = () => {
      if (!scan) return;
      setFindingsByScan((prev) => ({ ...prev, [scan.id]: draftFindings }));
      setEditingFindings(false);
      showToast("Report saved");
    };

    const createReport = () => {
      if (!scan) return;
      setReportsCreated((prev) => (prev.includes(scan.id) ? prev : [...prev, scan.id]));
      showToast("Report created");
    };

    const shareReport = () => {
      try {
        void navigator.clipboard?.writeText(window.location.href);
      } catch {
        // Clipboard unavailable; the link contains no patient data either way.
      }
      showToast("Link copied");
    };

    const detailRow = (label: string, value: string, mono = false) => (
      <div>
        <dt className={LABEL_CLS}>{label}</dt>
        <dd className={`mt-1 text-sm text-[#0F172A] ${mono ? "font-mono" : ""}`}>{value}</dd>
      </div>
    );

    const section = (title: string, children: React.ReactNode) => (
      <section className="mt-8 first:mt-0">
        <h2 className="text-base font-semibold leading-6 text-[#0F172A]">{title}</h2>
        <div className="mt-3">{children}</div>
      </section>
    );

    return (
      <div>
        <div className="us-no-print sticky top-0 z-20 -mx-4 flex h-14 items-center gap-2 overflow-x-auto border-b border-[#E2E8F0] bg-white px-4 lg:-mx-8 lg:px-8">
          <button
            type="button"
            onClick={() => (scan ? setView("viewer") : setView("patients"))}
            className={`inline-flex h-11 shrink-0 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-[#2563EB] hover:bg-[#EFF6FF] lg:h-10 ${FOCUS_RING}`}
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to Patient
          </button>
          {unsaved ? (
            <span className="hidden shrink-0 sm:inline-flex">
              <Badge tone="warning">Unsaved changes</Badge>
            </span>
          ) : null}
          <div className="ml-auto flex shrink-0 items-center gap-2">
            {editingFindings ? (
              <>
                <button type="button" onClick={saveFindings} className={`${BTN_PRIMARY} px-3`}>
                  <Check className="h-4 w-4" aria-hidden="true" /> Save
                </button>
                <button type="button" onClick={() => setEditingFindings(false)} className={`${BTN_SECONDARY} px-3`}>
                  <X className="h-4 w-4" aria-hidden="true" /> Cancel
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={startEdit}
                disabled={!hasReport}
                aria-label="Edit findings"
                className={`${BTN_SECONDARY} px-3`}
              >
                <Pencil className="h-4 w-4" aria-hidden="true" /> Edit
              </button>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              aria-label="Print report"
              className={`${BTN_SECONDARY} px-3`}
            >
              <Printer className="h-4 w-4" aria-hidden="true" /> <span className="hidden md:inline">Print</span>
            </button>
            <button
              type="button"
              onClick={shareReport}
              aria-label="Share report link"
              className={`${BTN_SECONDARY} hidden px-3 sm:inline-flex`}
            >
              <Share2 className="h-4 w-4" aria-hidden="true" /> <span className="hidden lg:inline">Share</span>
            </button>
            <button type="button" onClick={() => window.print()} className={`${BTN_PRIMARY} px-3`}>
              <Download className="h-4 w-4" aria-hidden="true" /> Download PDF
            </button>
          </div>
        </div>

        <div className="mx-auto w-full max-w-[800px] pb-8 pt-6">
          {reportStatus === "loading" ? (
            <div className={`${CARD} space-y-4 p-4 lg:p-8`} role="status" aria-label="Loading report">
              <div className="h-8 w-56 animate-pulse rounded bg-[#E2E8F0]" aria-hidden="true" />
              <div className="h-px bg-[#E2E8F0]" aria-hidden="true" />
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-24 animate-pulse rounded-lg bg-[#E2E8F0]" aria-hidden="true" />
              ))}
              <p className="text-sm font-medium text-[#475569]">Loading report…</p>
            </div>
          ) : reportStatus === "error" ? (
            <div className={`${CARD} p-4 lg:p-8`}>
              <h2 className="text-base font-semibold leading-6 text-[#0F172A]">Report</h2>
              <div className="mt-4">{panelError(loadReport)}</div>
            </div>
          ) : !scan || !hasReport ? (
            <div className={`${CARD} flex flex-col items-center px-4 py-12 text-center lg:p-8`}>
              <FileText className="h-5 w-5 text-[#64748B]" aria-hidden="true" />
              <h2 className="mt-2 text-base font-semibold leading-6 text-[#0F172A]">No report yet</h2>
              <p className="mt-1 max-w-sm text-sm text-[#475569]">
                {scan
                  ? `This 3D scan from ${scan.date} is still processing. Create a report when the scan is ready.`
                  : "Open a patient and pick a scan to see its report."}
              </p>
              {scan ? (
                <button type="button" onClick={createReport} className={`${BTN_PRIMARY} mt-4`}>
                  <Plus className="h-4 w-4" aria-hidden="true" /> Create Report
                </button>
              ) : (
                <button type="button" onClick={() => setView("patients")} className={`${BTN_PRIMARY} mt-4`}>
                  <Users className="h-4 w-4" aria-hidden="true" /> Open Patients
                </button>
              )}
            </div>
          ) : patient ? (
            <article className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.06),0_1px_3px_rgba(15,23,42,0.10)] print:border-0 print:p-0 print:shadow-none sm:p-6 lg:p-8">
              <header className="flex items-center gap-3">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-lg bg-[#2563EB] text-white" aria-hidden="true">
                  <ScanLine className="h-6 w-6" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-lg font-semibold leading-6 text-[#0F172A]">Northgate Medical Imaging</p>
                  <p className={META_CLS}>3D Ultrasound Report · Exam room 2</p>
                </div>
              </header>

              <hr className="my-6 border-[#E2E8F0]" />

              {section(
                "Patient Details",
                <dl className="grid gap-3 sm:grid-cols-2">
                  {detailRow("Patient name", patient.name)}
                  {detailRow("Patient ID", patient.mrn, true)}
                  {detailRow("Date of birth", patient.dob)}
                  {detailRow("Gestational age", scan.ga)}
                </dl>,
              )}

              {section(
                "Scan Details",
                <dl className="grid gap-3 sm:grid-cols-2">
                  {detailRow("Scan date", scan.date)}
                  {detailRow("Gestational age", scan.ga)}
                  {detailRow("Scan type", scan.type)}
                  {detailRow("Operator", patient.operator)}
                </dl>,
              )}

              {section(
                "Findings",
                editingFindings ? (
                  <div>
                    <label htmlFor="findings-editor" className="sr-only">
                      Findings text
                    </label>
                    <textarea
                      id="findings-editor"
                      rows={6}
                      value={draftFindings}
                      onChange={(event) => setDraftFindings(event.target.value)}
                      className={`${INPUT_CLS} h-auto py-3 leading-5`}
                    />
                    {unsaved ? (
                      <p className="mt-2">
                        <Badge tone="warning">Unsaved changes</Badge>
                      </p>
                    ) : null}
                    <div className="us-no-print mt-3 flex gap-2">
                      <button type="button" onClick={saveFindings} className={BTN_PRIMARY}>
                        <Check className="h-4 w-4" aria-hidden="true" /> Save
                      </button>
                      <button type="button" onClick={() => setEditingFindings(false)} className={BTN_SECONDARY}>
                        <X className="h-4 w-4" aria-hidden="true" /> Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="whitespace-pre-line text-sm leading-6 text-[#0F172A]">{savedFindings}</p>
                ),
              )}

              {section(
                "Measurements",
                <>
                  {measurementsTable()}
                  <p className={`${META_CLS} mt-2`}>Values are for reference only.</p>
                </>,
              )}

              {section(
                "3D Scan Image",
                currentFrames[0] ? (
                  <img
                    src={currentFrames[0].image}
                    alt={`Captured 3D scan image for ${patient.name} from ${scan.date}`}
                    className="w-full rounded-lg border border-[#E2E8F0]"
                  />
                ) : (
                  <ScanThumb className="h-64 w-full rounded-lg" />
                ),
              )}

              <section className="mt-8 border-t border-[#E2E8F0] pt-6">
                <p className={LABEL_CLS}>Signed by</p>
                <p className="mt-1 text-sm font-medium text-[#0F172A]">Dr. Sarah Whitmore</p>
                <p className={`${META_CLS} mt-1`}>
                  Consultant Obstetrician · {scan.date.split(",")[0]}
                </p>
              </section>
            </article>
          ) : null}
        </div>

        {editingFindings ? (
          <div className="us-no-print sticky bottom-0 z-20 -mx-4 flex gap-2 border-t border-[#E2E8F0] bg-white p-4 lg:hidden">
            <button type="button" onClick={saveFindings} className={`${BTN_PRIMARY} flex-1`}>
              <Check className="h-4 w-4" aria-hidden="true" /> Save
            </button>
            <button type="button" onClick={() => setEditingFindings(false)} className={`${BTN_SECONDARY} flex-1`}>
              <X className="h-4 w-4" aria-hidden="true" /> Cancel
            </button>
          </div>
        ) : null}
      </div>
    );
  };

  const settingsView = () => (
    <div>
      <h1 className="text-2xl font-semibold leading-8 text-[#0F172A]">Settings</h1>
      <p className="mt-1 text-sm text-[#475569]">Workspace preferences</p>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-2">
        <section className={`${CARD} p-4 lg:p-6`} aria-label="Demo controls">
          <h2 className="text-base font-semibold leading-6 text-[#0F172A]">Demo controls</h2>
          <p className="mt-1 text-sm leading-5 text-[#475569]">
            These controls exercise the loading and error states. They only affect this demo page —
            patient data is fictional and stays in memory.
          </p>

          <div className="mt-4 space-y-4">
            <label htmlFor="fail-next-toggle" className="flex cursor-pointer items-start gap-3">
              <input
                id="fail-next-toggle"
                type="checkbox"
                checked={failNext}
                onChange={(event) => setFailNext(event.target.checked)}
                className={`mt-0.5 h-5 w-5 shrink-0 rounded border-[#CBD5E1] accent-[#2563EB] ${FOCUS_RING}`}
              />
              <span>
                <span className="block text-sm font-medium text-[#0F172A]">Simulate next load failure</span>
                <span className={`${META_CLS} mt-1 block`}>
                  The next screen you open shows its error state instead of loading.
                </span>
              </span>
            </label>

            <label htmlFor="reduce-motion-toggle" className="flex cursor-pointer items-start gap-3">
              <input
                id="reduce-motion-toggle"
                type="checkbox"
                checked={reduceMotion}
                onChange={(event) => setReduceMotion(event.target.checked)}
                className={`mt-0.5 h-5 w-5 shrink-0 rounded border-[#CBD5E1] accent-[#2563EB] ${FOCUS_RING}`}
              />
              <span>
                <span className="block text-sm font-medium text-[#0F172A]">Reduce motion</span>
                <span className={`${META_CLS} mt-1 block`}>
                  Stops the sweep animation in the 3D viewport.
                </span>
              </span>
            </label>
          </div>

          <div className="mt-6 flex flex-wrap gap-2">
            <button type="button" onClick={restoreDemo} className={BTN_SECONDARY}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" /> Restore demo scans
            </button>
          </div>
        </section>

        <section className={`${CARD} p-4 lg:p-6`} aria-label="Gestures and keyboard">
          <h2 className="text-base font-semibold leading-6 text-[#0F172A]">Gestures and keyboard</h2>
          <ul className="mt-3 space-y-2 text-sm leading-5 text-[#475569]">
            <li className="flex gap-2">
              <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB]" aria-hidden="true" />
              Drag in the viewport to rotate; pinch to zoom.
            </li>
            <li className="flex gap-2">
              <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB]" aria-hidden="true" />
              Double-click or double-tap resets rotation to 0° without changing zoom.
            </li>
            <li className="flex gap-2">
              <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB]" aria-hidden="true" />
              Keyboard: arrow keys rotate by 15°, + and − change zoom by 25%.
            </li>
            <li className="flex gap-2">
              <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB]" aria-hidden="true" />
              Buttons: rotate steps 15° (range −180° to 180°), zoom steps 25% (range 50% to 300%).
            </li>
          </ul>
        </section>
      </div>
    </div>
  );

  const navItem = (id: View, label: string, Icon: typeof LayoutDashboard, onClick?: () => void) => {
    const active = view === id;
    return (
      <li key={id}>
        <button
          type="button"
          onClick={() => {
            if (onClick) onClick();
            else setView(id);
            setSidebarOpen(false);
          }}
          aria-current={active ? "page" : undefined}
          className={`relative flex h-11 w-full items-center gap-3 rounded-lg px-3 text-sm transition-colors ${FOCUS_RING} ${
            active
              ? "bg-[#EFF6FF] font-semibold text-[#2563EB]"
              : "font-medium text-[#475569] hover:bg-[#F5F7FA] hover:text-[#0F172A]"
          }`}
        >
          {active ? (
            <span aria-hidden="true" className="absolute left-0 top-1/2 h-6 w-[3px] -translate-y-1/2 rounded-r bg-[#2563EB]" />
          ) : null}
          <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span className="truncate">{label}</span>
        </button>
      </li>
    );
  };

  return (
    <div className="us-root flex h-screen bg-[#F5F7FA] font-sans text-[#0F172A]">
      {sidebarOpen ? (
        <button
          type="button"
          aria-label="Close navigation menu"
          onClick={() => setSidebarOpen(false)}
          className="us-no-print fixed inset-0 z-30 bg-[#0F172A]/50 lg:hidden"
        />
      ) : null}

      {scanDrawerOpen ? (
        <div className="us-no-print fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Scans for this patient">
          <button
            type="button"
            aria-label="Close scans list"
            onClick={() => setScanDrawerOpen(false)}
            className="absolute inset-0 bg-[#0F172A]/50"
          />
          <div className="absolute inset-y-0 left-0 w-72 max-w-[85vw] border-r border-[#E2E8F0] bg-white shadow-xl">
            {selectedPatient ? scanListBlock(true) : null}
          </div>
        </div>
      ) : null}

      <aside
        aria-label="Primary"
        className={`us-no-print fixed inset-y-0 left-0 z-40 flex w-60 shrink-0 flex-col border-r border-[#E2E8F0] bg-white transition-transform lg:static lg:z-auto lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center gap-3 border-b border-[#E2E8F0] px-4 py-4">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-[#2563EB] text-white" aria-hidden="true">
            <ScanLine className="h-5 w-5" />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold text-[#0F172A]">Ultrasound Workspace</span>
            <span className={`${META_CLS} block`}>Exam room 2 · US-03</span>
          </span>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label="Workspace">
          <p className="px-3 text-xs font-semibold uppercase tracking-wide text-[#64748B]">Overview</p>
          <ul className="mt-2 flex flex-col gap-1">
            {navItem("dashboard", "Dashboard", LayoutDashboard)}
            {navItem("patients", "Patients", Users)}
            {navItem("viewer", "Scans", ScanLine, goScans)}
            {navItem("report", "Reports", FileText)}
          </ul>
          <p className="mt-6 px-3 text-xs font-semibold uppercase tracking-wide text-[#64748B]">System</p>
          <ul className="mt-2 flex flex-col gap-1">{navItem("settings", "Settings", SettingsIcon)}</ul>
        </nav>

        <div className="border-t border-[#E2E8F0] px-4 py-4">
          <p className={`${META_CLS}`}>Demo data stays on this device page only.</p>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="us-no-print flex h-14 shrink-0 items-center gap-3 border-b border-[#E2E8F0] bg-white px-4 lg:px-6">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open navigation menu"
            className={`inline-flex h-11 items-center gap-2 rounded-lg px-3 text-sm font-medium text-[#475569] hover:bg-[#F5F7FA] hover:text-[#0F172A] lg:hidden ${FOCUS_RING}`}
          >
            <Menu className="h-5 w-5" aria-hidden="true" /> Menu
          </button>

          <div className="relative w-full max-w-md flex-1 sm:flex-none sm:basis-80">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" aria-hidden="true" />
            <label htmlFor="patient-search" className="sr-only">
              Search patients by name or patient ID
            </label>
            <input
              id="patient-search"
              type="search"
              value={topQuery}
              onChange={(event) => {
                setTopQuery(event.target.value);
                setTopSearchOpen(true);
              }}
              onFocus={() => setTopSearchOpen(true)}
              onBlur={() => setTopSearchOpen(false)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && topResults.length > 0) {
                  openScan(topResults[0]);
                  setTopQuery("");
                  setTopSearchOpen(false);
                }
              }}
              placeholder="Search patients…"
              className={`${INPUT_CLS} pl-10`}
            />
            {topSearchOpen && topQuery.trim() ? (
              <div className="absolute left-0 right-0 top-full z-30 mt-2 overflow-hidden rounded-lg border border-[#E2E8F0] bg-white shadow-lg">
                {topResults.length === 0 ? (
                  <p className="px-4 py-3 text-sm text-[#475569]">No patients match “{topQuery.trim()}”</p>
                ) : (
                  <ul>
                    {topResults.map((patient) => (
                      <li key={patient.id}>
                        <button
                          type="button"
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => {
                            openScan(patient);
                            setTopQuery("");
                            setTopSearchOpen(false);
                          }}
                          aria-label={`Open scan for ${patient.name}, patient ID ${patient.mrn}`}
                          className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-[#F5F7FA] ${FOCUS_RING}`}
                        >
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-medium text-[#0F172A]">{patient.name}</span>
                            <span className={`${META_CLS} block font-mono`}>{patient.mrn}</span>
                          </span>
                          <ChevronRight className="h-4 w-4 shrink-0 text-[#64748B]" aria-hidden="true" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ) : null}
          </div>

          <div className="ml-auto flex items-center gap-3">
            <span
              aria-hidden="true"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#2563EB] text-xs font-semibold text-white"
            >
              {initials}
            </span>
            <span className="hidden min-w-0 md:block">
              <span className="block max-w-44 truncate text-sm font-medium leading-5 text-[#0F172A]" title={email || undefined}>
                {email || "Signed in"}
              </span>
              <span className={`${META_CLS} block`}>Authenticated session</span>
            </span>
            <button
              type="button"
              onClick={signOut}
              aria-label="Sign out"
              className={`${BTN_SECONDARY} px-3`}
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </header>

        <main className="us-main flex-1 overflow-y-auto">
          <div className="w-full p-4 lg:p-8">
            {view === "dashboard" ? dashboardView() : null}
            {view === "patients" ? patientsView() : null}
            {view === "viewer" ? viewerView() : null}
            {view === "report" ? reportView() : null}
            {view === "settings" ? settingsView() : null}
          </div>
        </main>
      </div>

      {toast ? (
        <div
          key={toast.id}
          role="status"
          aria-live="polite"
          className="us-no-print fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-lg border border-[#86EFAC] bg-[#DCFCE7] px-4 py-3 text-sm font-medium text-[#166534] shadow-lg"
        >
          <Check className="h-4 w-4" aria-hidden="true" /> {toast.message}
        </div>
      ) : null}

      {pendingDelete ? (
        <div className="us-no-print fixed inset-0 z-50 grid place-items-center bg-[#0F172A]/50 p-4">
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-title"
            aria-describedby="delete-desc"
            className="w-full max-w-md rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-xl"
          >
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#FEE2E2] text-[#991B1B]" aria-hidden="true">
                <Trash2 className="h-5 w-5" />
              </span>
              <div>
                <h2 id="delete-title" className="text-base font-semibold leading-6 text-[#0F172A]">
                  Delete {pendingDelete.label}?
                </h2>
                <p id="delete-desc" className="mt-1 text-sm leading-5 text-[#475569]">
                  This permanently removes {pendingDelete.label} from this demo session. This action cannot be undone.
                </p>
              </div>
            </div>
            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <button type="button" onClick={() => setPendingDelete(null)} className={BTN_SECONDARY}>
                <X className="h-4 w-4" aria-hidden="true" /> Cancel
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                aria-label={`Confirm delete ${pendingDelete.label}`}
                className={BTN_DANGER_SOLID}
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
