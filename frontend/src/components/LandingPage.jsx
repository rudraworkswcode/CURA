import React, { useEffect, useState } from "react";
import {
  ArrowRight,
  HeartHandshake,
  Moon,
  RotateCcw,
  Stethoscope,
  Sun,
  User,
} from "lucide-react";
import { curaApi } from "../api/client";
import { CuraAnimatedWordmark, CuraLeafMark, CuraWordmark } from "./CuraLogoMark";
import GradientBlinds from "./GradientBlinds";

const HOW_IT_WORKS = [
  {
    step: "01",
    title: "Capture prescriptions",
    body: "Upload a prescription photo for Gemini Vision OCR or enter Indian brand names manually against an OpenFDA/DailyMed-seeded registry.",
  },
  {
    step: "02",
    title: "Audit hidden excipients",
    body: "Inspect inactive binders, sugars, sodium, and dyes across active prescriptions. Conflicts escalate to the doctor via Telegram—never autonomous swaps.",
  },
  {
    step: "03",
    title: "Track vitals deterministically",
    body: "Caregivers and visiting nurses log BP, glucose, SpO2, and stock. Doctor-approved JSON rules evaluate every reading and lock unsafe dosages.",
  },
  {
    step: "04",
    title: "Coordinate relief & refills",
    body: "Switch effortlessly between Caregiver-Led and Nurse-Assisted modes, share shift handoffs, and dispatch verified volunteers to nearby Jan Aushadhi Kendras.",
  },
];

const ROLE_CARDS = [
  {
    role: "patient",
    title: "Patient",
    description:
      "Follow your daily regimen with clarity—see hidden excipient alerts, personal vitals history, and refill status.",
    icon: User,
  },
  {
    role: "caregiver",
    title: "Caregiver",
    description:
      "Manage prescriptions, toggle Visiting Nurse mode, monitor polypharmacy load, and coordinate Jan Aushadhi refills.",
    icon: HeartHandshake,
  },
  {
    role: "nurse",
    title: "Visiting Nurse",
    description:
      "Log clinical vitals during home visits, verify excipient safety flags, and record structured shift handoffs.",
    icon: Stethoscope,
  },
];

export default function LandingPage({ onOpenAuth, theme, onToggleTheme }) {
  const [introStage, setIntroStage] = useState("intro"); // "intro" | "opening" | "ready"

  useEffect(() => {
    if (introStage !== "opening") return undefined;
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(() => setIntroStage("ready"), prefersReduced ? 450 : 3400);
    return () => window.clearTimeout(timer);
  }, [introStage]);

  if (introStage !== "ready") {
    const isOpening = introStage === "opening";
    return (
      <div
        className={`fixed inset-0 z-50 bg-surface flex flex-col items-center justify-center gap-[18px] overflow-hidden select-none ${
          isOpening ? "cura-splash-open" : ""
        }`}
      >
        <button
          type="button"
          onClick={() => setIntroStage("opening")}
          aria-label="Open cura"
          aria-expanded={isOpening}
          className="cura-splash-icon grid place-items-center cursor-pointer border-0 focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-4 focus-visible:outline-primary"
        >
          <CuraLeafMark
            className="cura-splash-mark col-start-1 row-start-1 text-white"
            stroke="currentColor"
          />
          <CuraAnimatedWordmark className="cura-splash-word col-start-1 row-start-1 text-white" />
        </button>

        {!isOpening ? (
          <div className="flex flex-col items-center gap-1.5 text-center">
            <p className="text-[15px] tracking-[0.04em] text-ink/90">
              cura · tap to open
            </p>
            <p className="text-xs text-muted">Care, Upkeep &amp; Relief Application System</p>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setIntroStage("ready")}
            className="fixed bottom-8 z-10 inline-flex items-center gap-1.5 rounded-full bg-white/15 backdrop-blur-md border border-white/30 px-4 py-1.5 text-xs font-medium text-white hover:bg-white/25 transition-colors"
          >
            Continue <ArrowRight className="w-3.5 h-3.5" />
          </button>
        )}

        {!isOpening && (
          <button
            type="button"
            onClick={() => setIntroStage("ready")}
            className="fixed bottom-7 inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-burnt transition-colors"
          >
            Skip intro <ArrowRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-surface text-ink relative overflow-x-hidden animate-cura-in">
      {/* Subtle Tiffany & Burnt Orange ambient light */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -top-48 right-[-10%] w-[520px] h-[520px] rounded-full blur-3xl opacity-30"
        style={{ background: "radial-gradient(circle, #81D8D0 0%, transparent 70%)" }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -bottom-56 left-[-10%] w-[460px] h-[460px] rounded-full blur-3xl opacity-15"
        style={{ background: "radial-gradient(circle, #BE5103 0%, transparent 70%)" }}
      />

      {/* Minimal Header with CURA SVG Logo */}
      <header className="sticky top-0 z-30 backdrop-blur-md bg-surface/85 border-b border-border">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
          <a href="#top" className="flex items-center shrink-0" aria-label="CURA home">
            <CuraWordmark className="h-[22px] w-auto text-ink" />
          </a>

          <nav className="hidden md:flex items-center gap-8 text-xs font-medium text-muted">
            <a href="#what-is-cura" className="hover:text-ink transition-colors">
              What is CURA
            </a>
            <a href="#how-it-works" className="hover:text-ink transition-colors">
              How it works
            </a>
            <a href="#about" className="hover:text-ink transition-colors">
              About us
            </a>
            <a href="#access" className="hover:text-ink transition-colors">
              Access
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              className="w-8 h-8 rounded-full border border-border bg-card flex items-center justify-center text-muted hover:text-ink hover:border-tiffany transition-colors"
            >
              {theme === "dark" ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>

            <button
              type="button"
              onClick={() => onOpenAuth("login", "caregiver")}
              className="rounded-full border border-border bg-card px-4 py-1.5 text-xs font-medium text-ink hover:border-tiffany transition-colors"
            >
              Log in
            </button>

            <button
              type="button"
              onClick={() => onOpenAuth("signup", "caregiver")}
              className="rounded-full bg-burnt text-white px-4 py-1.5 text-xs font-semibold shadow-burnt hover:opacity-95 transition-opacity"
            >
              Sign up
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="relative z-10">
        {/* 1. What CURA Is (Full-Viewport Hero with Interactive GradientBlinds Backdrop) */}
        <section
          id="what-is-cura"
          className="relative min-h-[calc(100svh-4rem)] flex items-center py-10 sm:py-14 overflow-hidden"
        >
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 z-0 ${
              theme === "dark" ? "opacity-65" : "opacity-55"
            }`}
          >
            <GradientBlinds
              gradientColors={
                theme === "dark"
                  ? ["#0ABAB5", "#81D8D0", "#CC5500"]
                  : ["#81D8D0", "#0ABAB5", "#BE5103"]
              }
              lightMode={theme !== "dark"}
              lightColor="#ffffff"
              angle={20}
              blindCount={16}
              blindMinWidth={60}
              spotlightRadius={0.5}
              shine={0.4}
              relief={0.5}
              glow={0.4}
              sway={0.35}
              hoverTilt={0.6}
              clickEffect="ripple"
              noise={0.22}
              mixBlendMode="lighten"
            />
            <div className="absolute inset-0 bg-surface/40" />
            <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-b from-transparent to-surface" />
          </div>

          <div className="relative z-10 w-full max-w-6xl mx-auto px-5 sm:px-8 grid lg:grid-cols-12 items-center gap-10 lg:gap-12">
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-tiffany/60 bg-card/80 backdrop-blur-sm px-3.5 py-1 text-[11px] font-medium tracking-[0.08em] uppercase text-ink">
                <span className="w-1.5 h-1.5 rounded-full bg-burnt" />
                Care · Upkeep · Relief Application System
              </div>

              <h1 className="text-4xl sm:text-5xl xl:text-6xl font-semibold tracking-tight leading-[1.06] text-ink">
                Quiet clarity for
                <span className="block text-primary mt-1">every elder&apos;s daily care.</span>
              </h1>

              <p className="text-sm sm:text-base lg:text-lg text-ink/80 leading-relaxed max-w-xl">
                CURA is an excipient-first medication and vitals co-pilot for Indian seniors managing
                diabetes and hypertension—connecting patients, family caregivers, and visiting
                nurses around transparent, doctor-led safety guardrails.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onOpenAuth("signup", "caregiver")}
                  className="inline-flex items-center gap-2 rounded-full bg-burnt text-white px-6 py-3 text-sm font-semibold shadow-burnt hover:opacity-95 transition-opacity"
                >
                  Get started — Sign up
                  <ArrowRight className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => onOpenAuth("login", "caregiver")}
                  className="inline-flex items-center gap-2 rounded-full border border-tiffany bg-card/85 backdrop-blur-sm px-6 py-3 text-sm font-medium text-ink hover:bg-tiffany-soft transition-colors"
                >
                  Log in to workspace
                </button>
              </div>
            </div>

            {/* Right Column: Minimalist 3-Way Entry Card */}
            <div className="lg:col-span-5">
              <div className="rounded-3xl border border-border bg-card/90 backdrop-blur-md p-5 sm:p-6 shadow-calm space-y-4">
                <div className="flex items-center justify-between border-b border-border pb-3.5">
                  <div>
                    <div className="text-[11px] uppercase tracking-[0.14em] text-burnt font-semibold">
                      Three ways in
                    </div>
                    <h2 className="text-base font-semibold text-ink mt-0.5">
                      Log in or sign up by role
                    </h2>
                  </div>
                  <CuraLeafMark className="w-6 h-6 text-primary" stroke="currentColor" />
                </div>

                <div className="space-y-2.5">
                  {ROLE_CARDS.map((card) => {
                    const Icon = card.icon;
                    return (
                      <div
                        key={card.role}
                        className="rounded-2xl border border-border bg-surface/75 p-3.5 flex items-center justify-between gap-3 hover:border-tiffany transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-full bg-tiffany-soft text-primary flex items-center justify-center shrink-0">
                            <Icon className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-ink">{card.title}</div>
                            <div className="text-[11px] text-muted truncate">{card.description}</div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => onOpenAuth("login", card.role)}
                            className="rounded-full border border-border bg-card px-3 py-1 text-[11px] font-medium text-ink hover:border-tiffany transition-colors"
                          >
                            Log in
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenAuth("signup", card.role)}
                            className="rounded-full bg-burnt text-white px-3 py-1 text-[11px] font-semibold hover:opacity-95 transition-opacity"
                          >
                            Sign up
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </section>

        <div className="max-w-6xl mx-auto px-5 sm:px-8">

        {/* 2. How It Works */}
        <section id="how-it-works" className="py-16 sm:py-20 border-t border-border space-y-10">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <div className="text-[11px] uppercase tracking-[0.16em] text-burnt font-semibold">
                How it works
              </div>
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-ink mt-1">
                Four calm steps from prescription to relief
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-muted max-w-sm">
              Every clinical decision stays deterministic and doctor-supervised.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6 sm:gap-8">
            {HOW_IT_WORKS.map((item) => (
              <div key={item.step} className="space-y-3 border-t border-border pt-5">
                <span className="text-xs font-semibold tracking-widest text-burnt">
                  {item.step}
                </span>
                <h3 className="text-base font-semibold text-ink">{item.title}</h3>
                <p className="text-xs sm:text-sm text-muted leading-relaxed">{item.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* 3. About Us */}
        <section id="about" className="py-16 sm:py-20 border-t border-border grid lg:grid-cols-12 gap-10">
          <div className="lg:col-span-5 space-y-3">
            <div className="text-[11px] uppercase tracking-[0.16em] text-primary font-semibold">
              About us
            </div>
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-ink">
              Designed around the hidden half of every pill.
            </h2>
          </div>

          <div className="lg:col-span-7 space-y-6 text-sm sm:text-base text-muted leading-relaxed">
            <p>
              Most medication tools only read the active salt. For older adults living with
              hypertension, diabetes, or narrow-therapeutic-index conditions, inactive fillers—hidden
              sodium, lactose, sorbitol, and synthetic dyes—quietly shape daily safety.
            </p>
            <p>
              CURA (<strong className="text-ink font-medium">Care, Upkeep &amp; Relief Application
              System</strong>) brings patients, family caregivers, visiting nurses, and community
              Jan Aushadhi volunteers onto one calm, shared record—without ever handing dosage math
              or prescription swaps to an AI model.
            </p>

            <div className="grid sm:grid-cols-3 gap-4 pt-2">
              <div className="rounded-2xl border border-border bg-card p-4">
                <div className="text-xs font-semibold text-ink">Zero LLM Dosage Math</div>
                <div className="text-[11px] text-muted mt-1">
                  All vitals evaluate strictly against doctor-approved JSON rules.
                </div>
              </div>
              <div className="rounded-2xl border border-border bg-card p-4">
                <div className="text-xs font-semibold text-burnt">Zero Autonomous Swaps</div>
                <div className="text-[11px] text-muted mt-1">
                  Excipient conflicts escalate to the doctor; brands are never swapped automatically.
                </div>
              </div>
              <div className="rounded-2xl border border-border bg-card p-4">
                <div className="text-xs font-semibold text-ink">Zero Real PII</div>
                <div className="text-[11px] text-muted mt-1">
                  Synthetic elder profiles and offline Telegram preview built in for safe testing.
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 4. Three-Way Login & Sign Up Detail */}
        <section id="access" className="py-16 sm:py-20 border-t border-border space-y-8">
          <div className="max-w-xl space-y-2">
            <div className="text-[11px] uppercase tracking-[0.16em] text-burnt font-semibold">
              Access CURA
            </div>
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-ink">
              Choose your portal
            </h2>
            <p className="text-xs sm:text-sm text-muted">
              Every participant sees only what they need—calm, clear, and role-aware.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-5">
            {ROLE_CARDS.map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.role}
                  className="rounded-3xl border border-border bg-card p-6 flex flex-col justify-between gap-6 hover:border-tiffany transition-colors"
                >
                  <div className="space-y-3">
                    <div className="w-10 h-10 rounded-full bg-tiffany-soft text-primary flex items-center justify-center">
                      <Icon className="w-4 h-4" />
                    </div>
                    <h3 className="text-lg font-semibold text-ink">{card.title}</h3>
                    <p className="text-xs sm:text-sm text-muted leading-relaxed">
                      {card.description}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => onOpenAuth("login", card.role)}
                      className="flex-1 rounded-full border border-border bg-surface px-3.5 py-2 text-xs font-medium text-ink hover:border-tiffany transition-colors"
                    >
                      Log in
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenAuth("signup", card.role)}
                      className="flex-1 rounded-full bg-burnt text-white px-3.5 py-2 text-xs font-semibold hover:opacity-95 transition-opacity"
                    >
                      Sign up
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Minimal Footer */}
        <footer className="border-t border-border py-8 flex flex-wrap items-center justify-between gap-4 text-xs text-muted">
          <div className="flex items-center gap-2.5">
            <CuraLeafMark className="w-4 h-4 text-primary" stroke="currentColor" />
            <CuraWordmark className="h-3.5 w-auto text-ink" />
            <span>· Care, Upkeep &amp; Relief Application System</span>
          </div>

          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => setIntroStage("intro")}
              className="inline-flex items-center gap-1 hover:text-ink transition-colors"
            >
              <RotateCcw className="w-3 h-3" /> Replay intro
            </button>
            <a
              href={curaApi.docsUrl}
              target="_blank"
              rel="noreferrer"
              className="hover:text-ink transition-colors"
            >
              OpenAPI /docs
            </a>
            <button
              type="button"
              onClick={() => onOpenAuth("login", "caregiver")}
              className="font-semibold text-burnt hover:underline"
            >
              Log in
            </button>
          </div>
        </footer>
        </div>
      </main>
    </div>
  );
}
