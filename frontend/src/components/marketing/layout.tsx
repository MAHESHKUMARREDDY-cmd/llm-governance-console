import { Link, useLocation } from "react-router-dom";
import { useState } from "react";
import type { ElementType, ReactNode } from "react";
import {
  LayoutDashboard,
  ServerCog,
  ShieldCheck,
  BarChart3,
  Layers,
  CreditCard,
  Zap,
  Users,
  Settings,
  Menu,
  X,
  ArrowRight,
  Lock,
  DollarSign,
  Globe,
  Cloud,
} from "lucide-react";
import { cn } from "@/lib/utils";

const NAV_LINKS = [
  { label: "Platform", href: "#platform", icon: LayoutDashboard },
  { label: "Solutions", href: "#solutions", icon: ServerCog },
  { label: "Security", href: "#security", icon: ShieldCheck },
  { label: "Integrations", href: "#integrations", icon: Zap },
  { label: "Resources", href: "#resources", icon: Layers },
  { label: "Pricing", href: "#pricing", icon: DollarSign },
];

const ICONS: Record<string, ElementType> = {
  LayoutDashboard,
  ServerCog,
  ShieldCheck,
  BarChart3,
  Layers,
  CreditCard,
  Zap,
  Users,
  Settings,
  Menu,
  X,
  ArrowRight,
  Lock,
  DollarSign,
  Globe,
  Cloud,
};

interface NavProps {}

export function Nav() {
  const location = useLocation();
  const [open, setOpen] = useState(false);

  return (
    <nav
      className="fixed top-0 left-0 right-0 z-40 border-b border-slate-200/60 bg-white/80 backdrop-blur-md supports-[backdrop-filter]:bg-white/70"
    >
      <div className="container-main px-3 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          <Link
            to="/"
            className="flex items-center gap-2.5"
            aria-label="AI Control Plane home"
          >
            <div className="h-8 w-8 shrink-0 rounded-xl bg-slate-900 flex items-center justify-center shadow-sm">
              <span className="text-[11px] font-bold text-white tracking-tight">AI</span>
            </div>
            <span className="font-semibold text-slate-900 tracking-tight">AI Control Plane</span>
          </Link>

          <div className="hidden md:flex items-center gap-1">
            {NAV_LINKS.map((link) => {
              const Icon = ICONS[link.icon];
              const isActive = location.pathname === link.href || location.pathname.startsWith(link.href + "/");
              return (
                <Link
                  key={link.label}
                  to={link.href}
                  className={cn(
                    "flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                    isActive
                      ? "bg-slate-100 text-sky-700 shadow-sm"
                      : "text-slate-600 hover:bg-slate-50 hover:text-slate-900",
                  )}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  {link.label}
                </Link>
              );
            })}
            <div className="flex items-center gap-2">
              <Link
                to="/sign-in"
                className="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors"
              >
                Sign in
              </Link>
              <Link
                to="/start-free"
                className="rounded-lg px-4 py-2 text-sm font-medium text-slate-900 border border-slate-200 bg-sky-700 text-white shadow-sm hover:bg-sky-800 hover:shadow-md transition-all"
              >
                Start free
              </Link>
            </div>
          </div>

          <div className="md:hidden flex items-center gap-2">
            <button
              onClick={() => setOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
          </div>
        </div>
      </div>

      {open && (
        <div
          className="fixed inset-0 z-50"
          onClick={() => setOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            onClick={() => setOpen(false)}
          />
          <div className="absolute inset-y-0 left-0 w-full md:w-80 bg-white border-r border-slate-200 shadow-2xl transform transition-transform duration-300 -translate-x-full md:translate-x-0">
            <div className="p-5 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="h-7 w-7 rounded-xl bg-slate-900 flex items-center justify-center">
                  <span className="text-[10px] font-bold text-white tracking-tight">AI</span>
                </div>
                <span className="font-semibold text-slate-900 tracking-tight">AI Control Plane</span>
              </div>
              <button
                onClick={() => setOpen(false)}
                className="rounded-lg p-2 text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors"
                aria-label="Close menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-6 space-y-6">
              {NAV_LINKS.map((link) => {
                const Icon = ICONS[link.icon];
                return (
                  <Link
                    key={link.label}
                    to={link.href}
                    onClick={() => setOpen(false)}
                    className="flex items-center gap-3 rounded-lg px-4 py-3 text-sm font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors"
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    {link.label}
                  </Link>
                );
              })}
              <div className="pt-4 border-t border-slate-200 space-y-3">
                <Link
                  to="/sign-in"
                  className="flex items-center gap-3 rounded-lg px-4 py-3 text-sm font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors"
                  onClick={() => setOpen(false)}
                >
                  <Lock className="h-4 w-4" /> Sign in
                </Link>
                <Link
                  to="/start-free"
                  className="flex w-full items-center gap-3 rounded-lg px-4 py-3 text-sm font-medium text-white bg-sky-700 shadow-sm hover:bg-sky-800 transition-all"
                  onClick={() => setOpen(false)}
                >
                  <DollarSign className="h-4 w-4" /> Start free
                </Link>
                <a
                  href="https://github.com/MAHESHKUMARREDDY-cmd/llm-governance-console"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-3 rounded-lg px-4 py-3 text-sm font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors"
                  onClick={() => setOpen(false)}
                >
                  <Globe className="h-4 w-4" /> GitHub
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </nav>
  );
}

interface FooterProps {}

export function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="container-main px-3 sm:px-6 lg:px-8">
        <div className="pt-12 pb-8 md:pb-16">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8 mb-12">
            <div className="col-span-2 md:col-span-1">
              <div className="flex items-center gap-2 mb-4">
                <div className="h-6 w-6 rounded-lg bg-slate-900 flex items-center justify-center">
                  <span className="text-[10px] font-bold text-white tracking-tight">AI</span>
                </div>
                <span className="font-semibold text-slate-900 tracking-tight">AI Control Plane</span>
              </div>
              <p className="text-sm text-slate-600 max-w-xs">
                A private-first AI control plane for governing, monitoring, securing,
                and optimizing every model and agent across your organization.
              </p>
            </div>
            <div>
              <h4 className="text-sm font-semibold text-slate-900 mb-4">Platform</h4>
              <ul className="space-y-2.5 text-sm text-slate-600">
                <li><a href="#platform" className="hover:text-sky-700 transition-colors">Product overview</a></li>
                <li><a href="#capabilities" className="hover:text-sky-700 transition-colors">Platform capabilities</a></li>
                <li><a href="#governance" className="hover:text-sky-700 transition-colors">AI governance</a></li>
                <li><a href="#observability" className="hover:text-sky-700 transition-colors">AI observability</a></li>
              </ul>
            </div>
            <div>
              <h4 className="text-sm font-semibold text-slate-900 mb-4">Enterprise</h4>
              <ul className="space-y-2.5 text-sm text-slate-600">
                <li><a href="#security" className="hover:text-sky-700 transition-colors">Security &amp; compliance</a></li>
                <li><a href="#finops" className="hover:text-sky-700 transition-colors">AI FinOps</a></li>
                <li><a href="#integrations" className="hover:text-sky-700 transition-colors">Integrations</a></li>
                <li><a href="#deployment" className="hover:text-sky-700 transition-colors">Enterprise deployment</a></li>
              </ul>
            </div>
            <div>
              <h4 className="text-sm font-semibold text-slate-900 mb-4">Company</h4>
              <ul className="space-y-2.5 text-sm text-slate-600">
                <li><a href="#resources" className="hover:text-sky-700 transition-colors">Resources</a></li>
                <li><a href="#pricing" className="hover:text-sky-700 transition-colors">Pricing</a></li>
                <li><a href="/request-demo" className="hover:text-sky-700 transition-colors">Request a demo</a></li>
                <li><a href="/contact-sales" className="hover:text-sky-700 transition-colors">Contact sales</a></li>
              </ul>
            </div>
          </div>
          <div className="border-t border-slate-100 pt-8 flex flex-col md:flex-row items-center justify-between gap-4">
            <p className="text-xs text-slate-500">
              AI Control Plane. Private-first AI infrastructure governance.
            </p>
            <div className="flex items-center gap-4 text-xs text-slate-500">
              <a href="#" className="hover:text-sky-700">Privacy</a>
              <span className="text-slate-300">·</span>
              <a href="#" className="hover:text-sky-700">Terms</a>
              <span className="text-slate-300">·</span>
              <a href="#" className="hover:text-sky-700">Security</a>
              <span className="text-slate-300">·</span>
              <a href="#" className="hover:text-sky-700">Cookie policy</a>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}

export function Section({
  children,
  className,
  bg = "white",
}: {
  children: ReactNode;
  className?: string;
  bg?: "white" | "muted";
}) {
  return (
    <section className={cn(
      "relative py-16 lg:py-24 overflow-hidden",
      bg === "muted" ? "bg-slate-50" : "",
      className,
    )}>
      {children}
    </section>
  );
}

export function Container({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("mx-auto max-w-7xl px-3 sm:px-6 lg:px-8", className)}>
      {children}
    </div>
  );
}

export function SectionHeader({
  title,
  description,
  subtitle,
  className,
}: {
  title: string;
  description?: string;
  subtitle?: string;
  className?: string;
}) {
  return (
    <div className={cn("max-w-3xl mx-auto text-center mb-16 lg:mb-20", className)}>
      {subtitle && (
        <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-sky-50 px-3 py-1 text-[11px] font-semibold text-sky-700 uppercase tracking-wider">
          {subtitle}
        </span>
      )}
      <h2 className="mt-6 text-3xl sm:text-4xl font-bold tracking-tight text-slate-900">
        {title}
      </h2>
      {description && (
        <p className="mt-6 text-lg text-slate-600 leading-relaxed">
          {description}
        </p>
      )}
    </div>
  );
}
