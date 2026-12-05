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
import AboutUsShowcase from "./AboutUsShowcase";
import { CuraAnimatedWordmark, CuraLeafMark, CuraWordmark } from "./CuraLogoMark";
import GradientBlinds from "./GradientBlinds";
import HowItWorksShowcase from "./HowItWorksShowcase";

const ROLE_CARDS = [
  {
    role: "patient",
    title: "Patient",
    description:
      "A calm, read-only daily overview of your medicines, assigned care team, and recent vitals.",
    icon: User,
  },
  {
    role: "caregiver",
    title: "Caregiver",
    description:
      "Hire verified Bengaluru visiting nurses, track confirmation status, audit hidden excipients, and monitor home vitals.",
    icon: HeartHandshake,
  },
  {
    role: "nurse",
    title: "Visiting Nurse",
    description:
      "Review and confirm incoming caregiver assignments, run clinical vitals & 10-day drift checks, and log shift handoffs.",
    icon: Stethoscope,
  },
];

export default function LandingPage({
  onOpenAuth,
  theme,
  onToggleTheme,
}) {
  const [introStage, setIntroStage] = useState("intro"); // "intro" | "opening" | "fading" | "ready"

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
              theme === "dark" ? "opacity-70" : "opacity-90"
            }`}
          >
            <GradientBlinds
              gradientColors={
                theme === "dark"
                  ? ["#0E1B1A", "#0A8F8A", "#0ABAB5"]
                  : ["#EAF9F8", "#81D8D0", "#0ABAB5"]
              }
              lightMode={theme !== "dark"}
              lightColor="#ffffff"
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
                    ? "repeating-linear-gradient(110deg, rgba(10, 186, 181, 0.14) 0px, rgba(10, 186, 181, 0.04) 56px, transparent 56px, transparent 116px)"
                    : "repeating-linear-gradient(110deg, rgba(10, 186, 181, 0.26) 0px, rgba(129, 216, 208, 0.08) 54px, rgba(255, 255, 255, 0) 55px, rgba(255, 255, 255, 0) 114px)",
                WebkitMaskImage:
                  "linear-gradient(105deg, transparent 22%, rgba(0, 0, 0, 0.45) 48%, rgba(0, 0, 0, 1) 78%)",
                maskImage:
                  "linear-gradient(105deg, transparent 22%, rgba(0, 0, 0, 0.45) 48%, rgba(0, 0, 0, 1) 78%)",
              }}
            />
            <div
              className={`absolute inset-0 ${
                theme === "dark"
                  ? "bg-gradient-to-r from-surface via-surface/75 to-surface/20"
                  : "bg-gradient-to-r from-surface via-surface/40 to-transparent"
              }`}
            />
            <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-b from-transparent to-surface" />
          </div>

          <div className="relative z-10 w-full max-w-6xl mx-auto px-5 sm:px-8 grid lg:grid-cols-12 items-center gap-10 lg:gap-12">
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-tiffany/60 bg-card/80 backdrop-blur-sm px-3.5 py-1 text-[11px] font-medium tracking-[0.08em] uppercase text-ink">
                <span className="w-1.5 h-1.5 rounded-full bg-burnt" />
                Care · Upkeep · Relief Application System
              </div>

              <h1 className="text-4xl sm:text-5xl xl:text-6xl font-semibold italic tracking-tight leading-[1.08] text-ink">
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

        {/* 2. How It Works (Interactive Stepper + Micro-Preview) */}
        <HowItWorksShowcase />

        {/* 3. About Us (Interactive Pill Anatomy + Expandable Trust Cards) */}
        <AboutUsShowcase />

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
    </>
  );
}
