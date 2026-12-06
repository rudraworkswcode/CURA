import React, { useEffect, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Download,
  HeartHandshake,
  Mail,
  Moon,
  RotateCcw,
  Stethoscope,
  Sun,
  User,
} from "lucide-react";
import { curaApi } from "../api/client";
import AboutUsShowcase from "./AboutUsShowcase";
import { CuraAnimatedWordmark, CuraLeafMark, CuraWordmark } from "./CuraLogoMark";
import GradientBlinds from "./GradientBlinds";
import HowItWorksShowcase from "./HowItWorksShowcase";

const ROLE_CARDS = [
  {
    role: "patient",
    title: "Patient",
    shortLine: "Calm, read-only daily medication & vitals view",
    description:
      "A clear daily view of your active medicines, care team, and recent home vitals.",
    icon: User,
  },
  {
    role: "caregiver",
    title: "Caregiver",
    shortLine: "Nurse booking, excipient audits & vitals logs",
    description:
      "Coordinate visiting nurses in Bengaluru, audit hidden excipients, and monitor vitals.",
    icon: HeartHandshake,
  },
  {
    role: "nurse",
    title: "Visiting Nurse",
    shortLine: "Confirm assignments, drift checks & handoffs",
    description:
      "Confirm assigned home visits, review 10-day clinical drift, and record shift handoffs.",
    icon: Stethoscope,
  },
];

const TEAM_MEMBERS = [
  {
    name: "Rishik M",
    email: "rishikm25ci@rnsit.ac.in",
    linkedin:
      "https://www.linkedin.com/in/rishik-m-678b80383?utm_source=share_via&utm_content=profile&utm_medium=member_android",
  },
  {
    name: "Rudra Chakraborty",
    email: "rudrachakraborty25ci@rnsit.ac.in",
    linkedin:
      "https://www.linkedin.com/in/rudra-chakraborty-b265a9384?utm_source=share_via&utm_content=profile&utm_medium=member_android",
  },
  {
    name: "Rohan R H",
    email: "rohanrh25ci@rnsit.ac.in",
    linkedin:
      "https://www.linkedin.com/in/rohan-r-h-611350384?utm_source=share_via&utm_content=profile&utm_medium=member_android",
  },
  {
    name: "Vyshnavi Sri Sai",
    email: "vyshnavisrisai25ci@rnsit.ac.in",
    linkedin:
      "https://www.linkedin.com/in/vyshnavi-sri-sai-098819408?utm_source=share_via&utm_content=profile&utm_medium=member_android",
  },
];

export default function LandingPage({
  onOpenAuth,
  theme,
  onToggleTheme,
}) {
  const [introStage, setIntroStage] = useState("intro"); // "intro" | "opening" | "fading" | "ready"
  const [entryMode, setEntryMode] = useState("login"); // "login" | "signup"

  useEffect(() => {
    if (introStage === "intro") {
      const timer = window.setTimeout(() => setIntroStage("opening"), 650);
      return () => window.clearTimeout(timer);
    }
    if (introStage === "opening") {
      const timer = window.setTimeout(() => setIntroStage("fading"), 3250);
      return () => window.clearTimeout(timer);
    }
    if (introStage === "fading") {
      const timer = window.setTimeout(() => {
        setIntroStage("ready");
      }, 450);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [introStage]);

  const showSplash = introStage !== "ready";
  const isOpening = introStage === "opening" || introStage === "fading";
  const isFading = introStage === "fading";

  return (
    <>
      {showSplash && (
        <div
          aria-hidden={isFading}
          data-splash-stage={introStage}
          className={`fixed inset-0 z-[60] bg-surface flex flex-col items-center justify-center overflow-hidden select-none transition-opacity duration-500 ${
            isOpening ? "cura-splash-open" : ""
          } ${isFading ? "opacity-0 pointer-events-none" : "opacity-100"}`}
        >
          <div className="cura-splash-icon">
            <CuraLeafMark
              className="cura-splash-mark text-white"
              stroke="currentColor"
            />
            <CuraAnimatedWordmark className="cura-splash-word text-white" />
          </div>
        </div>
      )}
      <div className="min-h-screen flex flex-col bg-surface text-ink relative overflow-x-clip">
      {/* Subtle Tiffany & Burnt Orange ambient light */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden z-0">
        <div
          className="absolute -top-48 right-[-10%] w-[520px] h-[520px] rounded-full blur-3xl opacity-30"
          style={{ background: "radial-gradient(circle, #81D8D0 0%, transparent 70%)" }}
        />
        <div
          className="absolute -bottom-56 left-[-10%] w-[460px] h-[460px] rounded-full blur-3xl opacity-15"
          style={{ background: "radial-gradient(circle, #BE5103 0%, transparent 70%)" }}
        />
      </div>

      {/* Minimal Header with CURA SVG Logo */}
      <header className="sticky top-0 z-30 backdrop-blur-md bg-surface/85 border-b border-border">
        <div className="max-w-[1400px] mx-auto px-6 sm:px-10 lg:px-14 h-[76px] flex items-center justify-between gap-4">
          <a href="#top" className="flex items-center shrink-0" aria-label="CURA home">
            <CuraWordmark className="h-8 sm:h-9 w-auto text-ink" />
          </a>

          <nav className="hidden md:flex items-center gap-10 text-sm sm:text-[15px] font-medium text-muted">
            <a href="#what-is-cura" className="hover:text-ink transition-colors">
              Home
            </a>
            <a href="#how-it-works" className="hover:text-ink transition-colors">
              Features
            </a>
            <a href="#about" className="hover:text-ink transition-colors">
              About
            </a>
            <a href="#access" className="hover:text-ink transition-colors">
              Roles
            </a>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              className="w-10 h-10 rounded-full border border-border bg-card flex items-center justify-center text-muted hover:text-ink hover:border-tiffany transition-colors"
            >
              {theme === "dark" ? <Sun className="w-[18px] h-[18px]" /> : <Moon className="w-[18px] h-[18px]" />}
            </button>

            <button
              type="button"
              onClick={() => onOpenAuth("login", "caregiver")}
              className="rounded-full border border-border bg-card px-5 py-2.5 text-sm font-medium text-ink hover:border-tiffany transition-colors"
            >
              Log in
            </button>

            <button
              type="button"
              onClick={() => onOpenAuth("signup", "caregiver")}
              className="rounded-full bg-burnt text-white px-5 py-2.5 text-sm font-semibold shadow-burnt hover:opacity-95 transition-opacity"
            >
              Sign up
            </button>

            <a
              href="https://github.com/rudraworkswcode/CURA/releases/download/v2.0.0/CURA-v2.0.0.apk"
              download
              target="_blank"
              rel="noreferrer"
              aria-label="Download CURA Android App"
              className="inline-flex items-center gap-1.5 rounded-full border border-primary/35 bg-primary-soft/60 px-4 py-2.5 text-sm font-semibold text-primary hover:bg-primary-soft transition-colors"
            >
              <Download className="w-4 h-4" />
              <span className="hidden sm:inline">Download App</span>
            </a>
          </div>
        </div>
      </header>

      <main id="top" className="relative z-10 flex-1 flex flex-col animate-cura-in">
        {/* 1. What CURA Is (Full-Viewport Hero with Interactive GradientBlinds Backdrop) */}
        <section
          id="what-is-cura"
          className="relative min-h-[calc(100svh-4.75rem)] flex items-center py-10 sm:py-14 overflow-hidden"
        >
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 z-0 ${
              theme === "dark" ? "opacity-80" : "opacity-95"
            }`}
          >
            <GradientBlinds
              gradientColors={
                theme === "dark"
                  ? ["#0A1514", "#087F7A", "#0ABAB5"]
                  : ["#CEEAE7", "#5AC8BF", "#078E89"]
              }
              lightMode={theme !== "dark"}
              lightColor="#D8F0ED"
              angle={20}
              blindCount={10}
              blindMinWidth={90}
              spotlightRadius={0.6}
              shine={0.45}
              relief={0.55}
              glow={0.4}
              sway={0.3}
              hoverTilt={0.55}
              clickEffect="ripple"
              noise={0.1}
              mixBlendMode="normal"
            />
            <div
              className="absolute inset-0"
              style={{
                background:
                  theme === "dark"
                    ? "repeating-linear-gradient(110deg, rgba(10, 186, 181, 0.18) 0px, rgba(10, 186, 181, 0.05) 56px, transparent 56px, transparent 116px)"
                    : "repeating-linear-gradient(110deg, rgba(7, 142, 137, 0.3) 0px, rgba(90, 200, 191, 0.12) 54px, rgba(255, 255, 255, 0) 55px, rgba(255, 255, 255, 0) 114px)",
                WebkitMaskImage:
                  "linear-gradient(105deg, transparent 18%, rgba(0, 0, 0, 0.5) 46%, rgba(0, 0, 0, 1) 76%)",
                maskImage:
                  "linear-gradient(105deg, transparent 18%, rgba(0, 0, 0, 0.5) 46%, rgba(0, 0, 0, 1) 76%)",
              }}
            />
            <div
              className={`absolute inset-0 ${
                theme === "dark"
                  ? "bg-gradient-to-r from-surface via-surface/75 to-surface/20"
                  : "bg-gradient-to-r from-surface/85 via-surface/35 to-transparent"
              }`}
            />
            <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-b from-transparent to-surface" />
          </div>

          <div className="relative z-10 w-full max-w-[1400px] mx-auto px-6 sm:px-10 lg:px-14 grid lg:grid-cols-12 items-center gap-10 lg:gap-16">
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-tiffany/60 bg-card/80 backdrop-blur-sm px-3.5 py-1 text-[11px] font-medium tracking-[0.08em] uppercase text-ink">
                <span className="w-1.5 h-1.5 rounded-full bg-burnt" />
                Care · Upkeep · Relief Application System
              </div>

              <h1 className="text-4xl sm:text-5xl lg:text-6xl xl:text-[4.25rem] font-semibold italic tracking-tight leading-[1.06] text-ink">
                Know every pill,
                <span className="block text-primary mt-1">
                  and make care{" "}
                  <span
                    className="not-italic font-normal"
                    style={{
                      fontFamily: "'Instrument Serif', Georgia, 'Times New Roman', serif",
                      fontStyle: "italic",
                    }}
                  >
                    effortless.
                  </span>
                </span>
              </h1>

              <p className="text-base sm:text-lg lg:text-xl text-ink/80 leading-relaxed max-w-2xl">
                Excipient-first medication checks and vitals tracking for seniors, caregivers, and
                visiting nurses.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onOpenAuth("signup", "caregiver")}
                  className="inline-flex items-center gap-2 rounded-full bg-burnt text-white px-7 py-3.5 text-sm font-semibold shadow-burnt hover:opacity-95 transition-opacity"
                >
                  Get started — Sign up
                  <ArrowRight className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => onOpenAuth("login", "caregiver")}
                  className="inline-flex items-center gap-2 rounded-full border border-tiffany bg-card/85 backdrop-blur-sm px-7 py-3.5 text-sm font-medium text-ink hover:bg-tiffany-soft transition-colors"
                >
                  Log in to workspace
                </button>
              </div>
            </div>

            {/* Right Column: Minimalist Role Entry Card */}
            <div className="lg:col-span-5">
              <div
                className={`rounded-3xl backdrop-blur-lg p-6 sm:p-7 ${
                  theme === "dark"
                    ? "border border-transparent bg-[#0D1E1D]/60 shadow-[0_24px_60px_-16px_rgba(0,0,0,0.55)]"
                    : "border border-primary/25 bg-[#D4ECE9]/55 shadow-[0_22px_55px_-20px_rgba(6,78,59,0.22)]"
                }`}
              >
                <div className="flex items-center justify-between gap-3 pb-5 border-b border-border">
                  <div>
                    <div className="text-[11px] uppercase tracking-[0.14em] text-burnt font-semibold">
                      Portal Access
                    </div>
                    <h2 className="text-base sm:text-lg font-semibold text-ink mt-0.5">
                      Choose your role
                    </h2>
                  </div>

                  {/* Single minimalist mode switch instead of per-row button clutter */}
                  <div
                    role="tablist"
                    aria-label="Authentication mode"
                    className="inline-flex items-center rounded-full border border-border bg-surface/70 p-0.5"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={entryMode === "login"}
                      onClick={() => setEntryMode("login")}
                      className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                        entryMode === "login"
                          ? "bg-card text-ink shadow-sm"
                          : "text-muted hover:text-ink"
                      }`}
                    >
                      Log in
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={entryMode === "signup"}
                      onClick={() => setEntryMode("signup")}
                      className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                        entryMode === "signup"
                          ? "bg-burnt text-white shadow-sm"
                          : "text-muted hover:text-ink"
                      }`}
                    >
                      Sign up
                    </button>
                  </div>
                </div>

                <div className="divide-y divide-border">
                  {ROLE_CARDS.map((card) => {
                    const Icon = card.icon;
                    return (
                      <button
                        key={card.role}
                        type="button"
                        onClick={() => onOpenAuth(entryMode, card.role)}
                        className="w-full py-4 first:pt-5 last:pb-1 flex items-center justify-between gap-4 text-left group"
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <div className="w-11 h-11 rounded-full bg-primary/15 text-primary flex items-center justify-center shrink-0 group-hover:bg-primary group-hover:text-white transition-colors">
                            <Icon className="w-5 h-5" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm sm:text-[15px] font-semibold text-ink">
                              {card.title}
                            </div>
                            <div className="text-xs text-muted leading-snug mt-0.5">
                              {card.shortLine}
                            </div>
                          </div>
                        </div>

                        <span className="inline-flex items-center gap-1 text-xs font-medium text-primary shrink-0 opacity-75 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all">
                          {entryMode === "login" ? "Enter" : "Join"}
                          <ArrowRight className="w-3.5 h-3.5" />
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </section>

        <div className="max-w-[1400px] mx-auto px-6 sm:px-10 lg:px-14">

        {/* 2. How It Works (Interactive Stepper + Micro-Preview) */}
        <HowItWorksShowcase />

        {/* 3. About Us (Simplified Pill Anatomy + Guardrail Summary) */}
        <AboutUsShowcase />

        {/* 4. Minimal Portal Access */}
        <section id="access" className="py-16 sm:py-20 border-t border-border space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="max-w-xl space-y-2">
              <div className="text-[11px] uppercase tracking-[0.16em] text-burnt font-semibold">
                Access CURA
              </div>
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-ink">
                Choose your portal
              </h2>
              <p className="text-sm text-muted">
                Every participant sees only what they need—calm, clear, and role-aware.
              </p>
            </div>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            {ROLE_CARDS.map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.role}
                  className="rounded-3xl border border-border bg-card p-6 sm:p-7 flex flex-col justify-between gap-6 hover:border-tiffany transition-colors"
                >
                  <div className="space-y-3">
                    <div className="w-11 h-11 rounded-full bg-tiffany-soft text-primary flex items-center justify-center">
                      <Icon className="w-5 h-5" />
                    </div>
                    <h3 className="text-lg font-semibold text-ink">{card.title}</h3>
                    <p className="text-sm text-muted leading-relaxed">
                      {card.description}
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-4 border-t border-border">
                    <button
                      type="button"
                      onClick={() => onOpenAuth("login", card.role)}
                      className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
                    >
                      Log in
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenAuth("signup", card.role)}
                      className="text-xs font-medium text-muted hover:text-burnt transition-colors"
                    >
                      Create account
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
        </div>

        {/* Official Full-Width Teal Footer */}
        <footer className="mt-auto bg-[#065A56] text-white border-t border-[#0A706B]">
          <div className="max-w-[1400px] mx-auto px-6 sm:px-10 lg:px-14 py-12 sm:py-14 space-y-10">
            <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-start">
              {/* Brand & Official Info */}
              <div className="lg:col-span-4 space-y-4">
                <div className="flex items-center">
                  <CuraWordmark className="h-7 w-auto text-white" />
                </div>
                <div className="text-xs uppercase tracking-[0.14em] text-[#9EE3DC] font-semibold">
                  Care · Upkeep · Relief Application System
                </div>
                <p className="text-sm text-white/80 leading-relaxed max-w-sm">
                  Excipient-first medication safety checks and elder home care coordination across
                  patients, family caregivers, and visiting nurses.
                </p>
                <div className="flex flex-wrap items-center gap-5 pt-2 text-xs text-white/80">
                  <button
                    type="button"
                    onClick={() => setIntroStage("intro")}
                    className="inline-flex items-center gap-1.5 hover:text-white transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Replay intro
                  </button>
                  <a
                    href={curaApi.docsUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="hover:text-white transition-colors"
                  >
                    OpenAPI /docs
                  </a>
                  <button
                    type="button"
                    onClick={() => onOpenAuth("login", "caregiver")}
                    className="font-semibold text-[#FFD2B3] hover:text-white transition-colors"
                  >
                    Workspace Log in
                  </button>
                </div>
              </div>

              {/* Team Directory */}
              <div className="lg:col-span-8 space-y-4">
                <div className="flex items-center justify-between border-b border-white/15 pb-3">
                  <div>
                    <div className="text-[11px] uppercase tracking-[0.16em] text-[#9EE3DC] font-semibold">
                      Project Team
                    </div>
                    <h3 className="text-sm sm:text-base font-medium text-white mt-0.5">
                      Built by the CURA Engineering &amp; Clinical Systems Team
                    </h3>
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {TEAM_MEMBERS.map((member) => (
                    <div
                      key={member.email}
                      className="rounded-2xl border border-white/15 bg-white/[0.06] px-4 py-4 space-y-2 hover:bg-white/[0.11] hover:border-white/30 transition-colors"
                    >
                      <a
                        href={member.linkedin}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-sm font-semibold text-white hover:text-[#FFD2B3] transition-colors group"
                        title={`Open ${member.name}'s LinkedIn profile`}
                      >
                        <span>{member.name}</span>
                        <ArrowUpRight className="w-3.5 h-3.5 opacity-75 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                      </a>

                      <a
                        href={`mailto:${member.email}`}
                        className="flex items-center gap-1.5 text-xs text-white/75 hover:text-white transition-colors break-all"
                      >
                        <Mail className="w-3 h-3 shrink-0 text-[#9EE3DC]" />
                        <span>{member.email}</span>
                      </a>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="pt-6 border-t border-white/15 flex flex-wrap items-center justify-between gap-3 text-xs text-white/70">
              <span>© {new Date().getFullYear()} CURA Healthcare Coordination Platform. All rights reserved.</span>
              <span>Guidance &amp; deterministic safety audits only — never substitutes physician advice.</span>
            </div>
          </div>
        </footer>
      </main>
    </div>
    </>
  );
}
