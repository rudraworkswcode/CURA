import React, { useEffect, useState } from "react";
import {
  Activity,
  BellRing,
  Check,
  CheckCircle2,
  ClipboardCheck,
  FileScan,
  FlaskConical,
  Lock,
  Pause,
  Play,
  Send,
  ShieldAlert,
  Stethoscope,
  UserCheck,
} from "lucide-react";

const STEPS = [
  {
    id: "01",
    title: "Scan any prescription",
    summary:
      "Upload a prescription photo or enter a medicine name to record daily doses in seconds.",
    stages: ["Capture photo", "Detect medicines", "Map ingredients"],
  },
  {
    id: "02",
    title: "Check hidden ingredients",
    summary:
      "Spot inactive fillers like sodium, lactose, or dyes early and alert your doctor before changing brands.",
    stages: ["Split fillers", "Flag conflicts", "Alert doctor"],
  },
  {
    id: "03",
    title: "Log vitals every day",
    summary:
      "Track blood pressure, blood sugar, and oxygen safely using doctor-set limits instead of guesswork.",
    stages: ["Log reading", "Check limits", "Notify team"],
  },
  {
    id: "04",
    title: "Share care with your nurse",
    summary:
      "Book a visiting nurse when needed and keep family caregivers synced with clear shift handoffs.",
    stages: ["Book nurse", "Nurse confirms", "Sync handoff"],
  },
];

const EXCIPIENT_CHIPS = [
  { name: "Lactose", tag: "Allergy", alert: true },
  { name: "Sodium (18mg)", tag: "BP Load", alert: true },
  { name: "Tartrazine Dye", tag: "Allergy", alert: true },
  { name: "Cellulose", tag: "Safe Binder", alert: false },
];

export default function HowItWorksShowcase() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [beat, setBeat] = useState(0); // 0 -> 1 -> 2 looping per step
  const [playing, setPlaying] = useState(true);

  const activeStep = STEPS[activeIndex];

  useEffect(() => {
    setBeat(0);
  }, [activeIndex]);

  useEffect(() => {
    if (!playing) return undefined;
    const timer = window.setInterval(() => {
      setBeat((prev) => (prev + 1) % 3);
    }, 1800);
    return () => window.clearInterval(timer);
  }, [playing, activeIndex]);

  function handleTabKeyDown(e, index) {
    if (e.key === "ArrowDown" || e.key === "ArrowRight") {
      e.preventDefault();
      setActiveIndex((index + 1) % STEPS.length);
    } else if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
      e.preventDefault();
      setActiveIndex((index - 1 + STEPS.length) % STEPS.length);
    }
  }

  return (
    <section id="how-it-works" className="py-16 sm:py-20 border-t border-border space-y-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="text-[11px] uppercase tracking-[0.16em] text-[#C86D4B] font-semibold">
            How it works
          </div>
          <h2
            className="text-3xl sm:text-4xl font-normal tracking-tight text-ink mt-1"
            style={{ fontFamily: "'Instrument Serif', Georgia, 'Times New Roman', serif" }}
          >
            Four steps to <span className="italic text-primary">safer care.</span>
          </h2>
        </div>
        <p
          className="text-xs sm:text-sm text-muted max-w-sm"
          style={{ fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }}
        >
          Click any step to see how CURA keeps daily medicines, vitals, and nursing care on track.
        </p>
      </div>

      <div className="grid lg:grid-cols-12 gap-8 lg:gap-10 items-start">
        {/* Step Selector */}
        <div
          role="tablist"
          aria-label="CURA clinical workflow steps"
          aria-orientation="vertical"
          className="lg:col-span-5 divide-y divide-border border-y border-border"
        >
          {STEPS.map((step, index) => {
            const isActive = index === activeIndex;
            return (
              <button
                key={step.id}
                id={`how-tab-${step.id}`}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-controls={`how-panel-${step.id}`}
                tabIndex={isActive ? 0 : -1}
                onClick={() => setActiveIndex(index)}
                onKeyDown={(e) => handleTabKeyDown(e, index)}
                className={`group relative w-full text-left py-4 pl-5 pr-3 transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F7A6D]/50 ${
                  isActive ? "bg-card/80" : "hover:bg-card/45"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`absolute left-0 top-0 bottom-0 w-[2.5px] bg-[#C86D4B] transition-all duration-300 ease-out origin-top ${
                    isActive ? "opacity-100 scale-y-100" : "opacity-0 scale-y-0"
                  }`}
                />

                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-baseline gap-3">
                    <span
                      className={`font-mono text-xs font-semibold tracking-wider transition-colors duration-200 ${
                        isActive ? "text-[#C86D4B]" : "text-muted group-hover:text-ink"
                      }`}
                    >
                      {step.id}
                    </span>
                    <h3
                      className={`text-sm sm:text-base font-semibold transition-colors duration-200 ${
                        isActive ? "text-ink" : "text-ink/80 group-hover:text-ink"
                      }`}
                    >
                      {step.title}
                    </h3>
                  </div>

                  <span
                    className={`h-1.5 w-1.5 rounded-full transition-all duration-200 ${
                      isActive ? "bg-[#C86D4B] scale-100" : "bg-border scale-75"
                    }`}
                  />
                </div>

                <div
                  className={`grid transition-all duration-300 ease-out ${
                    isActive ? "grid-rows-[1fr] opacity-100 mt-2" : "grid-rows-[0fr] opacity-0 mt-0"
                  }`}
                >
                  <p className="overflow-hidden pl-7 text-xs sm:text-sm text-muted leading-relaxed">
                    {step.summary}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Animated Step Walkthrough Panel */}
        <div
          id={`how-panel-${activeStep.id}`}
          role="tabpanel"
          aria-labelledby={`how-tab-${activeStep.id}`}
          className="lg:col-span-7 rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-sm space-y-5"
        >
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-border">
            <div className="flex items-center gap-2 text-xs font-medium text-muted">
              <span className="font-mono text-[#C86D4B] font-semibold">STEP {activeStep.id}</span>
              <span>·</span>
              <span className="text-ink font-semibold">{activeStep.title}</span>
            </div>

            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#2F7A6D] bg-[#2F7A6D]/10 border border-[#2F7A6D]/25 rounded-full px-2.5 py-0.5">
                <span className={`w-1.5 h-1.5 rounded-full bg-[#2F7A6D] ${playing ? "animate-ping" : ""}`} />
                Animated Flow
              </span>
              <button
                type="button"
                onClick={() => setPlaying((p) => !p)}
                aria-label={playing ? "Pause step animation" : "Play step animation"}
                className="w-7 h-7 rounded-full border border-border bg-surface flex items-center justify-center text-muted hover:text-ink transition-colors"
              >
                {playing ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
              </button>
            </div>
          </div>

          {/* Step 01 Animation: Photo Scan -> Detect -> Map Ingredients */}
          {activeIndex === 0 && (
            <div className="space-y-4">
              <div className="relative rounded-xl border border-border bg-surface/65 p-4 space-y-3 overflow-hidden">
                {/* Animated scan beam during beat 0 */}
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-x-0 h-10 bg-gradient-to-b from-transparent via-[#0ABAB5]/25 to-transparent transition-all duration-700 ${
                    beat === 0 ? "top-6 opacity-100" : beat === 1 ? "top-28 opacity-75" : "top-40 opacity-0"
                  }`}
                />

                <div className="flex items-center justify-between text-[11px] text-muted">
                  <span className="inline-flex items-center gap-1.5 font-medium text-ink">
                    <FileScan className="w-3.5 h-3.5 text-[#0ABAB5]" strokeWidth={1.75} />
                    prescription_photo.jpg
                  </span>
                  <span className="font-mono text-[#2F7A6D]">
                    {beat === 0 ? "Scanning photo..." : beat === 1 ? "Extracting names..." : "Mapped & saved"}
                  </span>
                </div>

                <div className="rounded-lg border border-border bg-card p-4 font-mono text-xs space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`rounded px-2.5 py-1 border transition-all duration-500 ${
                        beat === 0
                          ? "border-border bg-surface/60 text-muted"
                          : beat === 1
                          ? "border-[#C86D4B] bg-[#C86D4B]/10 text-ink scale-[1.01]"
                          : "border-[#2F7A6D] bg-[#2F7A6D]/10 text-ink"
                      }`}
                    >
                      1. Eltroxin 50mcg (Levothyroxine)
                    </span>
                    <span
                      className={`text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full transition-all duration-300 ${
                        beat === 0
                          ? "opacity-30 bg-surface text-muted"
                          : beat === 1
                          ? "opacity-100 bg-[#C86D4B]/15 text-[#C86D4B]"
                          : "opacity-100 bg-[#2F7A6D]/15 text-[#2F7A6D]"
                      }`}
                    >
                      {beat === 0 ? "Queued" : beat === 1 ? "Detected" : "Matched"}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`rounded px-2.5 py-1 border transition-all duration-500 ${
                        beat === 2
                          ? "border-[#2F7A6D] bg-[#2F7A6D]/10 text-ink"
                          : beat === 1
                          ? "border-[#C86D4B]/60 bg-[#C86D4B]/5 text-ink"
                          : "border-border bg-surface/60 text-muted"
                      }`}
                    >
                      2. Telma 40 (Telmisartan)
                    </span>
                    <span
                      className={`text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full transition-all duration-300 ${
                        beat === 0
                          ? "opacity-30 bg-surface text-muted"
                          : beat === 1
                          ? "opacity-100 bg-[#C86D4B]/15 text-[#C86D4B]"
                          : "opacity-100 bg-[#2F7A6D]/15 text-[#2F7A6D]"
                      }`}
                    >
                      {beat === 0 ? "Queued" : beat === 1 ? "Detected" : "Matched"}
                    </span>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-border bg-surface/40 px-4 py-2.5 flex items-center justify-between text-xs">
                <span className="text-muted">
                  {beat === 0 && "Step 1: Upload or snap a prescription photo."}
                  {beat === 1 && "Step 2: CURA reads only medicine names (no AI dosing)."}
                  {beat === 2 && "Step 3: Inactive ingredients are mapped automatically."}
                </span>
                {beat === 2 && <CheckCircle2 className="w-4 h-4 text-[#2F7A6D] shrink-0" />}
              </div>
            </div>
          )}

          {/* Step 02 Animation: Split Inactive Fillers -> Flag Conflicts -> Alert Doctor */}
          {activeIndex === 1 && (
            <div className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-3">
                <div
                  className={`rounded-xl border p-3.5 transition-all duration-500 ${
                    beat === 0 ? "border-[#2F7A6D] bg-[#2F7A6D]/8" : "border-border bg-surface/60"
                  }`}
                >
                  <div className="text-[11px] font-mono uppercase tracking-wider text-[#2F7A6D]">
                    Active Medicine
                  </div>
                  <div className="text-sm font-semibold text-ink mt-1">Levothyroxine 50 mcg</div>
                  <div className="text-xs text-muted mt-0.5">Never auto-swapped by CURA</div>
                </div>

                <div
                  className={`rounded-xl border p-3.5 transition-all duration-500 ${
                    beat === 2
                      ? "border-[#C86D4B] bg-[#C86D4B]/10"
                      : "border-[#C86D4B]/35 bg-[#C86D4B]/5"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-mono uppercase tracking-wider text-[#C86D4B]">
                      {beat === 2 ? "Doctor Alert Sent" : "Safety Guardrail"}
                    </span>
                    {beat === 2 ? (
                      <Send className="w-3.5 h-3.5 text-[#C86D4B]" />
                    ) : (
                      <Lock className="w-3.5 h-3.5 text-[#C86D4B]" />
                    )}
                  </div>
                  <div className="text-xs font-medium text-ink mt-1.5">
                    {beat === 2
                      ? "Escalated to Dr. Ananya via Telegram"
                      : "Auto-Swap Locked — Doctor Review Only"}
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-border bg-surface/60 p-4 space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-medium text-muted">
                  <FlaskConical className="w-3.5 h-3.5 text-[#2F7A6D]" />
                  <span>Inactive Ingredients Extracted</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {EXCIPIENT_CHIPS.map((chip, idx) => {
                    const highlighted = beat >= 1 && chip.alert;
                    return (
                      <span
                        key={chip.name}
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium border transition-all duration-500 ${
                          highlighted
                            ? "border-[#C86D4B] bg-[#C86D4B]/12 text-[#C86D4B] scale-[1.03]"
                            : !chip.alert && beat >= 1
                            ? "border-[#2F7A6D]/40 bg-[#2F7A6D]/10 text-[#2F7A6D]"
                            : "border-border bg-card text-muted"
                        }`}
                        style={{ transitionDelay: `${idx * 60}ms` }}
                      >
                        {highlighted ? (
                          <ShieldAlert className="w-3 h-3" />
                        ) : (
                          <Check className="w-3 h-3" />
                        )}
                        <span>{chip.name}</span>
                        <span className="font-mono text-[10px] opacity-80">· {chip.tag}</span>
                      </span>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-xl border border-border bg-surface/40 px-4 py-2.5 text-xs text-muted">
                {beat === 0 && "Step 1: Separates active salt from hidden tablet fillers."}
                {beat === 1 && "Step 2: Flags lactose, sodium, and dyes against patient allergies."}
                {beat === 2 && "Step 3: Alerts the supervising doctor before any brand change."}
              </div>
            </div>
          )}

          {/* Step 03 Animation: Log Reading -> Evaluate Fixed Rules -> Lock & Notify */}
          {activeIndex === 2 && (
            <div className="space-y-4">
              <div className="rounded-xl border border-border bg-surface/65 p-4 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 font-medium text-ink">
                    <Activity className="w-4 h-4 text-[#0ABAB5]" />
                    Daily Vitals Check
                  </span>
                  <span
                    className={`font-mono text-[11px] font-semibold px-2.5 py-0.5 rounded-full border transition-all duration-500 ${
                      beat === 0
                        ? "border-[#2F7A6D]/40 bg-[#2F7A6D]/10 text-[#2F7A6D]"
                        : beat === 1
                        ? "border-amber-400 bg-amber-100 text-amber-900"
                        : "border-[#C86D4B] bg-[#C86D4B]/15 text-[#C86D4B]"
                    }`}
                  >
                    {beat === 0 ? "NORMAL · 128/80" : beat === 1 ? "WATCH · 154/92" : "ALERT · 186/114"}
                  </span>
                </div>

                {/* Animated level bar */}
                <div className="space-y-1.5">
                  <div className="h-2.5 w-full rounded-full bg-border/60 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-700 ${
                        beat === 0
                          ? "w-1/3 bg-[#0ABAB5]"
                          : beat === 1
                          ? "w-2/3 bg-amber-500"
                          : "w-full bg-[#C86D4B]"
                      }`}
                    />
                  </div>
                  <div className="flex justify-between font-mono text-[10px] text-muted">
                    <span>Normal (&lt;140)</span>
                    <span>Watch (140–179)</span>
                    <span className="text-[#C86D4B]">Doctor Alert (≥180)</span>
                  </div>
                </div>
              </div>

              <div
                className={`rounded-xl border p-4 flex items-center justify-between gap-3 transition-all duration-500 ${
                  beat === 2
                    ? "border-[#C86D4B] bg-[#C86D4B]/10"
                    : "border-border bg-surface/60"
                }`}
              >
                <div className="flex items-center gap-2.5 text-xs">
                  {beat === 2 ? (
                    <BellRing className="w-4 h-4 text-[#C86D4B] shrink-0" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-[#2F7A6D] shrink-0" />
                  )}
                  <div>
                    <div className="font-semibold text-ink">
                      {beat === 0 && "Within doctor-approved baseline"}
                      {beat === 1 && "Elevated reading — recheck in 1 hour per rule"}
                      {beat === 2 && "Danger limit crossed — dosage locked & doctor notified"}
                    </div>
                    <div className="text-muted mt-0.5">
                      Checked deterministically against doctor-approved JSON thresholds
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Step 04 Animation: Book Nurse -> Nurse Confirms -> Synced Handoff */}
          {activeIndex === 3 && (
            <div className="space-y-4">
              <div className="grid sm:grid-cols-3 gap-2.5">
                {[
                  {
                    title: "Caregiver Books",
                    detail: "Morning Shift · 08:00",
                    icon: UserCheck,
                    active: beat >= 0,
                  },
                  {
                    title: "Nurse Accepts",
                    detail: "Nurse-Assisted ON",
                    icon: Stethoscope,
                    active: beat >= 1,
                  },
                  {
                    title: "Handoff Synced",
                    detail: "Timeline Updated",
                    icon: ClipboardCheck,
                    active: beat >= 2,
                  },
                ].map((card, i) => {
                  const Icon = card.icon;
                  const isCurrent = beat === i;
                  return (
                    <div
                      key={card.title}
                      className={`rounded-xl border p-3 transition-all duration-500 ${
                        isCurrent
                          ? "border-[#0ABAB5] bg-[#0ABAB5]/10 scale-[1.02]"
                          : card.active
                          ? "border-[#2F7A6D]/40 bg-surface/70"
                          : "border-border bg-surface/40 opacity-55"
                      }`}
                    >
                      <Icon
                        className={`w-4 h-4 mb-1.5 ${
                          card.active ? "text-[#0ABAB5]" : "text-muted"
                        }`}
                      />
                      <div className="text-xs font-semibold text-ink">{card.title}</div>
                      <div className="text-[11px] text-muted mt-0.5">{card.detail}</div>
                    </div>
                  );
                })}
              </div>

              <div className="rounded-xl border border-border bg-surface/65 p-4 space-y-2 text-xs">
                {[
                  "Morning doses verified & logged",
                  "BP and glucose checked on shift arrival",
                  "Shift handoff note shared with family caregiver",
                ].map((item, idx) => {
                  const done = beat >= idx;
                  return (
                    <div
                      key={item}
                      className={`flex items-center gap-2.5 transition-all duration-400 ${
                        done ? "text-ink font-medium opacity-100" : "text-muted opacity-50"
                      }`}
                    >
                      <span
                        className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 transition-colors duration-300 ${
                          done ? "bg-[#0ABAB5] text-white" : "bg-border text-muted"
                        }`}
                      >
                        <Check className="w-2.5 h-2.5" strokeWidth={2.5} />
                      </span>
                      <span>{item}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Bottom Stage Progress Pills */}
          <div className="grid grid-cols-3 gap-2 pt-1">
            {activeStep.stages.map((label, idx) => {
              const current = beat === idx;
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => setBeat(idx)}
                  className={`rounded-lg px-2.5 py-1.5 text-[11px] font-medium border text-center transition-all duration-300 ${
                    current
                      ? "border-[#0ABAB5] bg-[#0ABAB5]/10 text-ink font-semibold"
                      : "border-border bg-surface/50 text-muted hover:text-ink"
                  }`}
                >
                  {idx + 1}. {label}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
