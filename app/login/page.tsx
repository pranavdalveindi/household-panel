"use client";

import { useState, useEffect, type FormEvent } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  Eye,
  EyeOff,
  Loader2,
  ShieldCheck,
  AlertCircle,
  Sun,
  Moon,
  MapPin,
  Fingerprint,
  Lock,
  Activity,
} from "lucide-react";
import { api } from "@/lib/api";

interface ArmeniaRegionPoint {
  id: string;
  name: string;
  code: string;
  role: string;
  summary: string;
  x: number;
  y: number;
  labelOffsetY?: number;
}

// Stylized coordinates positioned across the Armenia vector polygon (viewBox: 0 0 520 340)
const ARMENIA_REGIONS: ArmeniaRegionPoint[] = [
  {
    id: "yerevan",
    name: "Yerevan",
    code: "YVN",
    role: "Primary Telemetry Hub • Active",
    summary: "High-throughput signal aggregation and real-time watermark correlation.",
    x: 226,
    y: 162,
    labelOffsetY: 22,
  },
  {
    id: "gyumri",
    name: "Gyumri",
    code: "GYM",
    role: "North-West Relay • Nominal",
    summary: "Continuous edge signal sampling with resilient packet buffering.",
    x: 176,
    y: 96,
    labelOffsetY: -15,
  },
  {
    id: "vanadzor",
    name: "Vanadzor",
    code: "VNZ",
    role: "Northern Relay • Nominal",
    summary: "Automated node health checks and encrypted upstream synchronization.",
    x: 256,
    y: 86,
    labelOffsetY: -15,
  },
  {
    id: "hrazdan",
    name: "Hrazdan",
    code: "HRZ",
    role: "Central Highland Relay • Active",
    summary: "Low-latency telemetry relay linking regional nodes to core services.",
    x: 282,
    y: 142,
    labelOffsetY: -15,
  },
  {
    id: "kapan",
    name: "Kapan",
    code: "KPN",
    role: "Southern Relay • Online",
    summary: "Multi-channel uplink diagnostics and zero-loss payload delivery.",
    x: 368,
    y: 266,
    labelOffsetY: 22,
  },
];

const ARMENIA_POLYGON =
  "198,38 228,44 252,32 284,48 318,68 352,82 384,96 410,118 395,142 365,152 342,172 356,204 374,234 398,266 412,298 386,316 356,304 332,272 308,246 278,224 246,208 214,196 184,188 152,176 122,158 104,132 126,108 154,88 176,62";

export default function LoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [currentYear, setCurrentYear] = useState<number>(2026);

  // Interactive Map State
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    setCurrentYear(new Date().getFullYear());

    const savedTheme = localStorage.getItem("indirex_theme") as "dark" | "light" | null;
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const initialTheme =
      savedTheme === "light" || savedTheme === "dark"
        ? savedTheme
        : prefersDark
        ? "dark"
        : "light";

    setTheme(initialTheme);
    document.documentElement.classList.toggle("dark", initialTheme === "dark");
    document.documentElement.style.colorScheme = initialTheme === "dark" ? "dark" : "light";

    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const reason = params.get("reason");
      const err = params.get("error");
      if (reason === "timeout") {
        setError("Your session timed out after 2 hours. Please log in again to continue.");
      } else if (err === "invalid_role") {
        setError("Access restricted. Only accounts with the developer or admin role are permitted.");
      } else if (err === "unauthorized") {
        setError("Unauthorized domain. Please use your @inditronics.com company email.");
      }
    }
  }, []);

  useEffect(() => {
    if (isPaused) return;
    const interval = setInterval(() => {
      setSelectedIdx((prev) => (prev + 1) % ARMENIA_REGIONS.length);
    }, 3200);
    return () => clearInterval(interval);
  }, [isPaused]);

  const toggleTheme = () => {
    const nextTheme = theme === "dark" ? "light" : "dark";
    setTheme(nextTheme);
    localStorage.setItem("indirex_theme", nextTheme);
    document.documentElement.classList.toggle("dark", nextTheme === "dark");
    document.documentElement.style.colorScheme = nextTheme === "dark" ? "dark" : "light";
  };

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail.endsWith("@inditronics.com")) {
      setError("Please use your authorized company email address (@inditronics.com).");
      return;
    }

    setLoading(true);
    try {
      await api.login(normalizedEmail, password);
      router.replace("/dashboard/panel");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Invalid email or password. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  const isDark = theme === "dark";
  const activeRegion = ARMENIA_REGIONS[selectedIdx];
  const coreAnchor = { x: 295, y: 185 };

  return (
    <main
      className={`relative flex min-h-screen w-full overflow-hidden transition-colors duration-300 ${
        isDark ? "bg-[#07090F] text-white" : "bg-[#F8FAFC] text-slate-900"
      }`}
    >
      {/* Theme Toggle */}
      <div className="absolute top-6 right-6 z-50">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Toggle theme"
          className={`flex items-center gap-2 rounded-full px-3.5 py-2 text-xs font-medium backdrop-blur-md transition-all shadow-sm ${
            isDark
              ? "border border-white/10 bg-white/5 text-neutral-200 hover:bg-white/10"
              : "border border-slate-200 bg-white/90 text-slate-700 hover:bg-white"
          }`}
        >
          {isDark ? (
            <>
              <Sun className="size-3.5 text-amber-400" />
              <span className="hidden sm:inline">Light</span>
            </>
          ) : (
            <>
              <Moon className="size-3.5 text-indigo-600" />
              <span className="hidden sm:inline">Dark</span>
            </>
          )}
        </button>
      </div>

      {/* ========================================================
          LEFT PANEL: AUTHENTICATION FORM
         ======================================================== */}
      <div
        className={`relative z-10 flex w-full flex-col justify-between px-6 py-8 sm:px-12 md:px-16 lg:w-[45%] xl:w-[41%] transition-colors duration-300 ${
          isDark
            ? "bg-[#08090E] border-r border-white/[0.06]"
            : "bg-white border-r border-slate-200"
        }`}
      >
        {/* Header / Brand */}
        <header className="flex items-center gap-3 animate-enter">
          <div
            className={`flex size-11 items-center justify-center rounded-xl border ${
              isDark
                ? "border-indigo-500/20 bg-indigo-500/10"
                : "border-slate-200 bg-slate-50"
            }`}
          >
            <Image
              src="/indirex-icon.svg"
              alt="Indirex Logo"
              width={28}
              height={28}
              className="object-contain"
              priority
            />
          </div>
          <div>
            <span
              className={`block text-xl font-bold tracking-tight leading-none ${
                isDark ? "text-white" : "text-slate-900"
              }`}
            >
              Indirex
            </span>
            <span
              className={`mt-1 block text-xs font-medium ${
                isDark ? "text-neutral-400" : "text-slate-500"
              }`}
            >
              Household Panel
            </span>
          </div>
        </header>

        {/* Form Section */}
        <div className="mx-auto my-auto w-full max-w-sm py-12 animate-enter">
          <div className="mb-8">
            <h1
              className={`text-2xl font-bold tracking-tight sm:text-3xl ${
                isDark ? "text-white" : "text-slate-900"
              }`}
            >
              Welcome back
            </h1>
            <p
              className={`mt-2 text-sm ${
                isDark ? "text-neutral-400" : "text-slate-600"
              }`}
            >
              Sign in with your Inditronics credentials
            </p>
          </div>

          {error && (
            <div
              className={`mb-6 flex items-start gap-2.5 rounded-xl border p-3.5 text-xs leading-relaxed ${
                isDark
                  ? "border-red-500/25 bg-red-500/10 text-red-300"
                  : "border-red-200 bg-red-50 text-red-700"
              }`}
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0 text-red-500" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-5">
            <div className="space-y-1.5">
              <label
                htmlFor="email"
                className={`block text-xs font-medium ${
                  isDark ? "text-neutral-300" : "text-slate-700"
                }`}
              >
                Work Email
              </label>
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@inditronics.com"
                required
                autoComplete="email"
                disabled={loading}
                className={`w-full rounded-lg border px-3.5 py-2.5 text-sm outline-none transition-all focus:ring-2 disabled:opacity-50 ${
                  isDark
                    ? "border-[#1F2436] bg-[#10131D] text-white placeholder-neutral-500 focus:border-indigo-500 focus:ring-indigo-500/20"
                    : "border-slate-300 bg-white text-slate-900 placeholder-slate-400 shadow-sm focus:border-indigo-600 focus:ring-indigo-500/20"
                }`}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="password"
                className={`block text-xs font-medium ${
                  isDark ? "text-neutral-300" : "text-slate-700"
                }`}
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  required
                  autoComplete="current-password"
                  disabled={loading}
                  className={`w-full rounded-lg border px-3.5 py-2.5 pr-11 text-sm outline-none transition-all focus:ring-2 disabled:opacity-50 ${
                    isDark
                      ? "border-[#1F2436] bg-[#10131D] text-white placeholder-neutral-500 focus:border-indigo-500 focus:ring-indigo-500/20"
                      : "border-slate-300 bg-white text-slate-900 placeholder-slate-400 shadow-sm focus:border-indigo-600 focus:ring-indigo-500/20"
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className={`absolute right-3.5 top-1/2 -translate-y-1/2 transition-colors ${
                    isDark
                      ? "text-neutral-400 hover:text-neutral-200"
                      : "text-slate-400 hover:text-slate-700"
                  }`}
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-indigo-600 to-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 transition-all hover:brightness-110 active:scale-[0.99] disabled:pointer-events-none disabled:opacity-60"
            >
              {loading ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  <span>Authenticating...</span>
                </>
              ) : (
                <span>Sign In</span>
              )}
            </button>
          </form>

          <div
            className={`mt-8 flex items-center justify-center gap-2 text-xs ${
              isDark ? "text-neutral-500" : "text-slate-500"
            }`}
          >
            <ShieldCheck className="size-3.5 text-indigo-500" />
            <span>Restricted to authorized @inditronics.com staff</span>
          </div>
        </div>

        {/* Footer */}
        <footer
          className={`text-center text-xs sm:text-left ${
            isDark ? "text-neutral-600" : "text-slate-500"
          }`}
        >
          © {currentYear} Inditronics Pvt Ltd. All rights reserved.
        </footer>
      </div>

      {/* ========================================================
          RIGHT PANEL: ARMENIA MAP & REGIONAL TELEMETRY MESH
         ======================================================== */}
      <div
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
        className={`relative hidden flex-1 overflow-hidden md:flex flex-col justify-center px-8 lg:px-12 xl:px-16 transition-colors duration-300 ${
          isDark
            ? "bg-[#05070E]"
            : "bg-gradient-to-br from-slate-50 via-indigo-50/50 to-sky-50/60"
        }`}
      >
        {/* Ambient Glows */}
        <div
          className={`animate-aurora pointer-events-none absolute -top-28 right-8 size-96 rounded-full blur-3xl ${
            isDark ? "bg-indigo-600/20" : "bg-indigo-300/35"
          }`}
        />
        <div
          className={`animate-aurora pointer-events-none absolute -bottom-28 left-8 size-96 rounded-full blur-3xl ${
            isDark ? "bg-emerald-500/10" : "bg-sky-300/35"
          }`}
        />

        {/* Subtle Coordinate Grid */}
        <div
          className={`pointer-events-none absolute inset-0 ${
            isDark ? "opacity-[0.06]" : "opacity-[0.1]"
          }`}
          style={{
            backgroundImage:
              "linear-gradient(to right, #6366f1 1px, transparent 1px), linear-gradient(to bottom, #6366f1 1px, transparent 1px)",
            backgroundSize: "40px 40px",
          }}
        />

        {/* Main Showcase Stack */}
        <div className="relative z-10 mx-auto w-full max-w-2xl space-y-5 animate-enter">
          {/* Header */}
          <div className="space-y-2">
            <div
              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium ${
                isDark
                  ? "border-indigo-500/30 bg-indigo-500/10 text-indigo-300"
                  : "border-indigo-200 bg-white text-indigo-700 shadow-xs"
              }`}
            >
              <MapPin className="size-3.5 text-indigo-500" />
              <span>Armenia Regional Telemetry Network</span>
            </div>

            <h2
              className={`text-2xl lg:text-3xl xl:text-4xl font-bold tracking-tight ${
                isDark ? "text-white" : "text-slate-900"
              }`}
            >
              Connected Regional Hubs
            </h2>
            <p
              className={`text-sm max-w-xl ${
                isDark ? "text-neutral-400" : "text-slate-600"
              }`}
            >
              Select Yerevan, Gyumri, Vanadzor, Hrazdan, or Kapan on the map to inspect its telemetry role.
            </p>
          </div>

          {/* Map & Region Inspector Card */}
          <div
            className={`rounded-2xl border p-5 backdrop-blur-xl shadow-2xl ${
              isDark
                ? "border-white/10 bg-[#0B0F1A]/85 shadow-black/50"
                : "border-slate-200/90 bg-white/90 shadow-indigo-100/60"
            }`}
          >
            {/* Armenia Vector Map */}
            <div className="relative w-full">
              <svg viewBox="0 0 520 340" className="w-full h-auto overflow-visible">
                <defs>
                  <linearGradient id="armeniaFillDark" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#1E293B" stopOpacity="0.88" />
                    <stop offset="100%" stopColor="#111827" stopOpacity="0.96" />
                  </linearGradient>
                  <linearGradient id="armeniaFillLight" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#EEF2FF" stopOpacity="0.96" />
                    <stop offset="100%" stopColor="#E0E7FF" stopOpacity="0.85" />
                  </linearGradient>
                </defs>

                {/* Armenia Silhouette */}
                <polygon
                  points={ARMENIA_POLYGON}
                  fill={isDark ? "url(#armeniaFillDark)" : "url(#armeniaFillLight)"}
                  stroke={isDark ? "#6366F1" : "#4F46E5"}
                  strokeWidth="1.8"
                  strokeLinejoin="round"
                />

                {/* Subtle Contour Lines */}
                <polyline
                  points="155,130 220,145 295,132 365,152"
                  fill="none"
                  stroke={isDark ? "rgba(148,163,184,0.16)" : "rgba(79,70,229,0.15)"}
                  strokeWidth="1"
                  strokeDasharray="3 4"
                />
                <polyline
                  points="210,195 275,205 335,238"
                  fill="none"
                  stroke={isDark ? "rgba(148,163,184,0.14)" : "rgba(79,70,229,0.14)"}
                  strokeWidth="1"
                  strokeDasharray="3 4"
                />

                {/* Telemetry Streams from Each Region to Core Sync */}
                {ARMENIA_REGIONS.map((region, idx) => {
                  const isSelected = idx === selectedIdx;
                  const midX = (region.x + coreAnchor.x) / 2;
                  const midY = Math.min(region.y, coreAnchor.y) - 16;
                  const d = `M ${region.x} ${region.y} Q ${midX} ${midY}, ${coreAnchor.x} ${coreAnchor.y}`;

                  return (
                    <g key={region.id}>
                      <path
                        d={d}
                        fill="none"
                        stroke={isDark ? "rgba(255,255,255,0.1)" : "rgba(79,70,229,0.2)"}
                        strokeWidth="1.5"
                      />
                      <path
                        d={d}
                        fill="none"
                        stroke={isSelected ? "#10B981" : "#6366F1"}
                        strokeWidth={isSelected ? 2.4 : 1.5}
                        strokeLinecap="round"
                        className={isSelected ? "animate-signal-active" : "animate-signal"}
                        style={{ opacity: isSelected ? 1 : 0.45 }}
                      />
                    </g>
                  );
                })}

                {/* Central Core Sync Node */}
                <g transform={`translate(${coreAnchor.x}, ${coreAnchor.y})`}>
                  <circle
                    r="14"
                    fill={isDark ? "#0F172A" : "#FFFFFF"}
                    stroke="#6366F1"
                    strokeWidth="2"
                  />
                  <circle r="4.5" fill="#6366F1" />
                  <text
                    x="20"
                    y="4"
                    fill={isDark ? "#A5B4FC" : "#3730A3"}
                    fontSize="10"
                    fontWeight="700"
                    fontFamily="monospace"
                  >
                    CORE SYNC
                  </text>
                </g>

                {/* Clickable Region Markers */}
                {ARMENIA_REGIONS.map((region, idx) => {
                  const isSelected = idx === selectedIdx;
                  const labelY = region.labelOffsetY ?? -15;

                  return (
                    <g
                      key={region.id}
                      transform={`translate(${region.x}, ${region.y})`}
                      onClick={() => setSelectedIdx(idx)}
                      className="cursor-pointer transition-transform hover:scale-105"
                    >
                      {isSelected && (
                        <circle
                          r="20"
                          fill="#10B981"
                          fillOpacity="0.2"
                          className="animate-ping"
                        />
                      )}
                      <circle
                        r="10"
                        fill={
                          isSelected
                            ? "#10B981"
                            : isDark
                            ? "#1E293B"
                            : "#FFFFFF"
                        }
                        stroke={isSelected ? "#34D399" : "#6366F1"}
                        strokeWidth="2"
                      />
                      <circle
                        r="3.2"
                        fill={isSelected ? "#FFFFFF" : "#6366F1"}
                      />
                      <text
                        y={labelY}
                        textAnchor="middle"
                        fill={
                          isSelected
                            ? isDark
                              ? "#6EE7B7"
                              : "#047857"
                            : isDark
                            ? "#E2E8F0"
                            : "#1E293B"
                        }
                        fontSize="10.5"
                        fontWeight={isSelected ? "700" : "600"}
                      >
                        {region.name}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            {/* Active Region Inspector Card */}
            <div
              className={`mt-2 rounded-xl border p-4 transition-all ${
                isDark
                  ? "border-white/[0.08] bg-[#111626]"
                  : "border-slate-200 bg-slate-50"
              }`}
            >
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-500">
                      {activeRegion.code}
                    </span>
                    <span className="text-xs font-bold">{activeRegion.name}</span>
                    <span
                      className={`font-mono text-[11px] ${
                        isDark ? "text-indigo-400" : "text-indigo-600"
                      }`}
                    >
                      • {activeRegion.role}
                    </span>
                  </div>
                  <p
                    className={`text-xs leading-relaxed ${
                      isDark ? "text-neutral-400" : "text-slate-600"
                    }`}
                  >
                    {activeRegion.summary}
                  </p>
                </div>

                {/* Equalizer Signal Bars */}
                <div className="hidden sm:flex items-end gap-1 h-7 pt-1 shrink-0">
                  {[0.1, 0.3, 0.15, 0.4, 0.2, 0.35].map((delay, i) => (
                    <span
                      key={i}
                      className="w-1 h-full rounded-full bg-gradient-to-t from-indigo-500 to-emerald-400 origin-bottom"
                      style={{
                        animation: `eqPulse 0.9s ease-in-out ${delay}s infinite`,
                      }}
                    />
                  ))}
                </div>
              </div>

              {/* Quick Region Buttons */}
              <div className="mt-3.5 flex flex-wrap gap-1.5">
                {ARMENIA_REGIONS.map((region, idx) => (
                  <button
                    key={region.id}
                    type="button"
                    onClick={() => setSelectedIdx(idx)}
                    className={`rounded-md px-2.5 py-1 font-mono text-[11px] transition-all ${
                      idx === selectedIdx
                        ? "bg-emerald-500 text-slate-950 font-semibold shadow-xs"
                        : isDark
                        ? "bg-white/[0.06] text-neutral-300 hover:bg-white/[0.12]"
                        : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    {region.name}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Bottom Security & Architecture Strip */}
          <div
            className={`flex flex-wrap items-center justify-between gap-3 text-xs ${
              isDark ? "text-neutral-400" : "text-slate-600"
            }`}
          >
            <div className="flex items-center gap-1.5">
              <Fingerprint className="size-3.5 text-indigo-500" />
              <span>Privacy-Preserving Hashing</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Lock className="size-3.5 text-emerald-500" />
              <span>Encrypted Transport</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Activity className="size-3.5 text-indigo-500" />
              <span>Automated Diagnostics</span>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}