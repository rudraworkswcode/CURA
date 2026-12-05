import React, { useState } from "react";
import {
  Activity,
  Check,
  CheckCircle2,
  ClipboardCheck,
  FileScan,
  FlaskConical,
  Lock,
  Send,
  ShieldAlert,
  Truck,
} from "lucide-react";

const STEPS = [
  {
    id: "01",
    title: "Capture prescriptions",
    summary:
      "Upload a prescription photo for Gemini Vision OCR or enter Indian brand names manually against an OpenFDA/DailyMed-seeded registry.",
  },
  {
    id: "02",
    title: "Audit hidden excipients",
    summary:
      "Inspect inactive binders, sugars, sodium, and dyes across active prescriptions. Conflicts escalate to the doctor via Telegram—never autonomous swaps.",
  },
  {
    id: "03",
    title: "Track vitals deterministically",
    summary:
      "Caregivers and visiting nurses log BP, glucose, SpO2, and stock. Doctor-approved JSON rules evaluate every reading and lock unsafe dosages.",
  },
  {
    id: "04",
    title: "Coordinate relief & refills",
    summary:
      "Switch effortlessly between Caregiver-Led and Nurse-Assisted modes, share shift handoffs, and dispatch verified volunteers to nearby Jan Aushadhi Kendras.",
  },
];

const EXCIPIENT_TAGS = [
  {
    name: "Lactose Monohydrate",
    category: "Allergen",
    flag: "alert",
    note: "Matches patient lactose sensitivity — flagged for doctor review.",
  },
  {
    name: "Sodium Starch Glycolate",
    category: "Sodium · 18 mg",
    flag: "alert",
    note: "Contributes to cumulative daily excipient sodium load.",
  },
  {
    name: "Tartrazine (Yellow 5)",
    category: "Synthetic Dye",
    flag: "alert",
    note: "Common tablet dye linked to allergy sensitivity in older adults.",
  },
  {
    name: "Microcrystalline Cellulose",
    category: "Binder",
    flag: "safe",
    note: "Inert plant-derived binder with no metabolic or allergy load.",
  },
];

export default function HowItWorksShowcase() {
  const [activeIndex, setActiveIndex] = useState(0);

  // Step 01 interactive state
  const [ocrVerified, setOcrVerified] = useState(false);

  // Step 02 interactive state
  const [selectedExcipient, setSelectedExcipient] = useState(EXCIPIENT_TAGS[0]);
  const [swapHint, setSwapHint] = useState(false);

  // Step 03 interactive state
  const [systolicBp, setSystolicBp] = useState(128);
  const isDangerBp = systolicBp >= 180;
  const isElevatedBp = systolicBp >= 140 && systolicBp < 180;

  // Step 04 interactive state
  const [careMode, setCareMode] = useState("nurse"); // "caregiver" | "nurse"
  const [refillDispatched, setRefillDispatched] = useState(false);

  const activeStep = STEPS[activeIndex];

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
          <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-ink mt-1">
            Four calm steps from prescription to relief
          </h2>
        </div>
        <p className="text-xs sm:text-sm text-muted max-w-sm">
          Select any step to test the clinical flow live—every rule stays deterministic and
          doctor-supervised.
        </p>
      </div>

      <div className="grid lg:grid-cols-12 gap-8 lg:gap-10 items-start">
        {/* Part 1: Interactive Step Selector */}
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
                {/* Animated active left indicator */}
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

        {/* Part 2: Minimalist Interactive Micro-Preview Panel */}
        <div
          id={`how-panel-${activeStep.id}`}
          role="tabpanel"
          aria-labelledby={`how-tab-${activeStep.id}`}
          className="lg:col-span-7 rounded-2xl border border-border bg-card p-5 sm:p-6 transition-all duration-300 ease-out"
        >
          {/* Preview Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 mb-5 border-b border-border">
            <div className="flex items-center gap-2 text-xs font-medium text-muted">
              <span className="font-mono text-[#C86D4B] font-semibold">STEP {activeStep.id}</span>
              <span>·</span>
              <span className="text-ink font-medium">{activeStep.title}</span>
            </div>
            <span className="font-mono text-[11px] text-muted bg-surface border border-border rounded-full px-2.5 py-0.5">
              Interactive Preview
            </span>
          </div>

          {/* Step 01 Preview: Prescription OCR Bounding Box */}
          {activeIndex === 0 && (
            <div className="space-y-4">
              <div className="rounded-xl border border-border bg-surface/65 p-4 space-y-3">
                <div className="flex items-center justify-between text-[11px] text-muted">
                  <span className="inline-flex items-center gap-1.5 font-medium text-ink">
                    <FileScan className="w-3.5 h-3.5 text-[#2F7A6D]" strokeWidth={1.5} />
                    prescription_strip_scan.jpg
                  </span>
                  <span className="font-mono">Gemini Vision OCR</span>
                </div>

                <div className="rounded-lg border border-border bg-card p-4 font-mono text-xs space-y-2.5">
                  <div className="text-muted text-[11px]">Dr. Ananya Deshmukh · Synthetic Rx</div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-muted">1.</span>
                    <span
                      className={`relative rounded px-2 py-1 border transition-colors duration-200 ${
                        ocrVerified
                          ? "border-[#2F7A6D] bg-[#2F7A6D]/10 text-ink"
                          : "border-[#C86D4B] bg-[#C86D4B]/10 text-ink"
                      }`}
                    >
                      Jan Aushadhi Levothyroxine 50mcg
                      <span
                        className={`ml-2 text-[10px] font-semibold uppercase tracking-wide ${
                          ocrVerified ? "text-[#2F7A6D]" : "text-[#C86D4B]"
                        }`}
                      >
                        {ocrVerified ? "matched" : "ocr box"}
                      </span>
                    </span>
                    <span className="text-muted">· 1 tab OD</span>
                  </div>
                  <div className="text-[11px] text-muted">
                    2. Telma 40 (Telmisartan 40 mg) · 1 tab morning
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-muted">
                  {ocrVerified
                    ? "Mapped to 4 inactive excipients in local JSON registry."
                    : "Click to cross-check extracted brand against OpenFDA/DailyMed seed."}
                </span>
                <button
                  type="button"
                  onClick={() => setOcrVerified((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium border transition-colors duration-200 ${
                    ocrVerified
                      ? "border-[#2F7A6D]/40 bg-[#2F7A6D]/10 text-[#2F7A6D]"
                      : "border-border bg-surface text-ink hover:border-[#2F7A6D]"
                  }`}
                >
                  {ocrVerified ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                      Verified via OpenFDA/DailyMed
                    </>
                  ) : (
                    <>
                      <FileScan className="w-3.5 h-3.5 text-[#C86D4B]" strokeWidth={1.75} />
                      Verify via OpenFDA/DailyMed
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {/* Step 02 Preview: Active Salt vs Inactive Excipients + Locked Auto-Swap */}
          {activeIndex === 1 && (
            <div className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-3">
                <div className="rounded-xl border border-border bg-surface/60 p-3.5">
                  <div className="text-[11px] font-mono uppercase tracking-wider text-[#2F7A6D]">
                    Active Salt
                  </div>
                  <div className="text-sm font-semibold text-ink mt-1">Levothyroxine Sodium</div>
                  <div className="text-xs text-muted mt-0.5">50 mcg · Narrow Therapeutic Index</div>
                </div>

                <div className="rounded-xl border border-[#C86D4B]/35 bg-[#C86D4B]/5 p-3.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-mono uppercase tracking-wider text-[#C86D4B]">
                      Auto-Swap Disabled
                    </span>
                    <Lock className="w-3.5 h-3.5 text-[#C86D4B]" strokeWidth={1.75} />
                  </div>
                  <button
                    type="button"
                    onClick={() => setSwapHint((v) => !v)}
                    aria-pressed={swapHint}
                    className="mt-1.5 w-full flex items-center justify-between rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs text-ink hover:border-[#C86D4B]/60 transition-colors"
                  >
                    <span className="truncate font-medium">Locked: Escalate to Doctor via Telegram</span>
                    <span className="ml-2 inline-flex h-4 w-7 items-center rounded-full bg-border p-0.5 shrink-0">
                      <span className="h-3 w-3 rounded-full bg-muted" />
                    </span>
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-medium text-muted flex items-center gap-1.5">
                  <FlaskConical className="w-3.5 h-3.5 text-[#2F7A6D]" strokeWidth={1.5} />
                  Click an inactive excipient tag to inspect conflict check
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {EXCIPIENT_TAGS.map((tag) => {
                    const active = selectedExcipient.name === tag.name;
                    const isAlert = tag.flag === "alert";
                    return (
                      <button
                        key={tag.name}
                        type="button"
                        onClick={() => setSelectedExcipient(tag)}
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium border transition-all duration-200 ${
                          active
                            ? isAlert
                              ? "border-[#C86D4B] bg-[#C86D4B]/12 text-[#C86D4B]"
                              : "border-[#2F7A6D] bg-[#2F7A6D]/12 text-[#2F7A6D]"
                            : "border-border bg-surface text-muted hover:text-ink"
                        }`}
                      >
                        <span>{tag.name}</span>
                        <span className="font-mono text-[10px] opacity-75">{tag.category}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-xl border border-border bg-surface/65 p-3.5 flex items-start justify-between gap-3 text-xs">
                <div className="flex items-start gap-2">
                  {selectedExcipient.flag === "alert" ? (
                    <ShieldAlert className="w-4 h-4 text-[#C86D4B] shrink-0 mt-0.5" strokeWidth={1.75} />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-[#2F7A6D] shrink-0 mt-0.5" strokeWidth={1.75} />
                  )}
                  <div>
                    <div className="font-semibold text-ink">{selectedExcipient.name}</div>
                    <div className="text-muted mt-0.5">{selectedExcipient.note}</div>
                  </div>
                </div>
                {swapHint && (
                  <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[#C86D4B] shrink-0">
                    <Send className="w-3 h-3" /> Escalation only
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Step 03 Preview: Deterministic Vitals Slider & JSON Rule Badge */}
          {activeIndex === 2 && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-medium text-ink">
                  <Activity className="w-4 h-4 text-[#2F7A6D]" strokeWidth={1.5} />
                  Deterministic Sliding-Scale Evaluator
                </div>
                <div className="inline-flex rounded-full border border-border bg-surface p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setSystolicBp(128)}
                    className={`px-3 py-1 rounded-full font-medium transition-colors ${
                      !isDangerBp && !isElevatedBp
                        ? "bg-card text-[#2F7A6D] border border-border/60"
                        : "text-muted hover:text-ink"
                    }`}
                  >
                    Normal (128/80)
                  </button>
                  <button
                    type="button"
                    onClick={() => setSystolicBp(186)}
                    className={`px-3 py-1 rounded-full font-medium transition-colors ${
                      isDangerBp
                        ? "bg-card text-[#C86D4B] border border-border/60"
                        : "text-muted hover:text-ink"
                    }`}
                  >
                    High Breach (186/114)
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-border bg-surface/60 p-4 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="cura-bp-slider" className="font-medium text-muted">
                    Adjust Systolic BP
                  </label>
                  <span className="font-mono text-sm font-semibold text-ink">
                    {systolicBp} / {isDangerBp ? 114 : isElevatedBp ? 92 : 80} mmHg · Glucose{" "}
                    {isDangerBp ? 312 : isElevatedBp ? 168 : 114} mg/dL
                  </span>
                </div>
                <input
                  id="cura-bp-slider"
                  type="range"
                  min={110}
                  max={200}
                  value={systolicBp}
                  onChange={(e) => setSystolicBp(Number(e.target.value))}
                  className="w-full accent-[#C86D4B] cursor-pointer"
                />
                <div className="flex justify-between font-mono text-[10px] text-muted">
                  <span>110 mmHg</span>
                  <span>Watch: 140</span>
                  <span className="text-[#C86D4B]">Lock threshold: ≥ 180</span>
                </div>
              </div>

              <div
                className={`rounded-xl border p-3.5 flex flex-wrap items-center justify-between gap-3 transition-colors duration-200 ${
                  isDangerBp
                    ? "border-[#C86D4B]/45 bg-[#C86D4B]/8"
                    : "border-[#2F7A6D]/35 bg-[#2F7A6D]/8"
                }`}
              >
                <div className="space-y-0.5 text-xs">
                  <div className="font-semibold text-ink">
                    {isDangerBp
                      ? "Danger threshold breached — doses locked until Dr. review"
                      : isElevatedBp
                      ? "BP Elevated Watch — continue scheduled dose, recheck in 1 hr"
                      : "Within doctor-approved baseline — continue normal schedule"}
                  </div>
                  <div className="text-muted">
                    Evaluated strictly by JSON rule table · Zero LLM involvement
                  </div>
                </div>

                <span
                  className={`font-mono text-[11px] font-semibold px-2.5 py-1 rounded-full border ${
                    isDangerBp
                      ? "border-[#C86D4B]/40 bg-card text-[#C86D4B]"
                      : "border-[#2F7A6D]/35 bg-card text-[#2F7A6D]"
                  }`}
                >
                  status: &quot;{isDangerBp ? "DOSAGE_LOCKED" : isElevatedBp ? "ADJUST_PER_SCALE" : "NORMAL"}&quot;
                </span>
              </div>
            </div>
          )}

          {/* Step 04 Preview: Care Mode Segmented Control + Shift Handoff + Refill Chip */}
          {activeIndex === 3 && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs font-medium text-muted flex items-center gap-1.5">
                  <ClipboardCheck className="w-4 h-4 text-[#2F7A6D]" strokeWidth={1.5} />
                  Care Plan Mode
                </span>

                <div
                  role="radiogroup"
                  aria-label="Care plan coordination mode"
                  className="inline-flex rounded-full border border-border bg-surface p-0.5 text-xs"
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={careMode === "caregiver"}
                    onClick={() => setCareMode("caregiver")}
                    className={`px-3.5 py-1 rounded-full font-medium transition-all duration-200 ${
                      careMode === "caregiver"
                        ? "bg-card text-ink border border-border/70"
                        : "text-muted hover:text-ink"
                    }`}
                  >
                    Caregiver-Led
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={careMode === "nurse"}
                    onClick={() => setCareMode("nurse")}
                    className={`px-3.5 py-1 rounded-full font-medium transition-all duration-200 ${
                      careMode === "nurse"
                        ? "bg-card text-[#2F7A6D] border border-border/70"
                        : "text-muted hover:text-ink"
                    }`}
                  >
                    Nurse-Assisted
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-border bg-surface/60 p-4 space-y-2.5 text-xs">
                <div className="font-semibold text-ink">
                  {careMode === "nurse"
                    ? "Active Nurse Shift Handoff Checklist"
                    : "Family Caregiver Daily Checklist"}
                </div>
                {(careMode === "nurse"
                  ? [
                      "Morning Levothyroxine given empty stomach (07:00)",
                      "Post-lunch BP & fasting glucose logged by Nurse Kavita",
                      "Evening nurse shift note synced for family review",
                    ]
                  : [
                      "Morning doses confirmed by Priya Kulkarni",
                      "Visiting Nurse endpoints paused (Caregiver-Led Mode)",
                      "10-day vitals trend clear · Next check tomorrow 08:00",
                    ]
                ).map((task) => (
                  <div key={task} className="flex items-center gap-2 text-muted">
                    <span className="w-4 h-4 rounded-full bg-[#2F7A6D]/15 text-[#2F7A6D] flex items-center justify-center shrink-0">
                      <Check className="w-2.5 h-2.5" strokeWidth={2.5} />
                    </span>
                    <span>{task}</span>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="inline-flex items-center gap-2 text-xs">
                  <Truck className="w-3.5 h-3.5 text-[#C86D4B]" strokeWidth={1.75} />
                  <span className="font-medium text-ink">Jan Aushadhi Kendra Refill:</span>
                  <span
                    className={`font-mono text-[11px] px-2 py-0.5 rounded-full border ${
                      refillDispatched
                        ? "border-[#2F7A6D]/40 bg-[#2F7A6D]/10 text-[#2F7A6D]"
                        : "border-[#C86D4B]/40 bg-[#C86D4B]/10 text-[#C86D4B]"
                    }`}
                  >
                    {refillDispatched ? "Volunteer Dispatched · 1.4 km" : "Low Stock · 3 days left"}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setRefillDispatched((v) => !v)}
                  className="rounded-full border border-border bg-surface px-3 py-1 text-[11px] font-medium text-ink hover:border-[#2F7A6D] transition-colors"
                >
                  {refillDispatched ? "Reset Refill" : "Dispatch Volunteer"}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
