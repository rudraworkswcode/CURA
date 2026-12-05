import React, { useState } from "react";
import { Calculator, ChevronDown, Database, ShieldAlert } from "lucide-react";

const PILL_PARTS = {
  active: {
    label: "Active Salt",
    summary: "Therapeutic molecule printed on the front of the strip.",
    chips: [
      {
        name: "Telmisartan",
        tooltip: "ARB antihypertensive; tablet matrices often carry hidden sodium.",
      },
      {
        name: "Metformin SR",
        tooltip: "First-line diabetes agent paired with sustained-release polymers.",
      },
      {
        name: "Levothyroxine",
        tooltip: "Narrow-therapeutic-index hormone sensitive to excipient changes.",
      },
    ],
  },
  excipients: {
    label: "Hidden Excipients",
    summary: "Up to 80% of tablet mass—fillers, binders, sugars, sodium, and dyes.",
    chips: [
      {
        name: "Sodium",
        tooltip: "Hidden sodium salts accumulate across multiple daily tablets in hypertension.",
      },
      {
        name: "Lactose",
        tooltip: "Common binder triggering GI intolerance or allergy conflicts.",
      },
      {
        name: "Sorbitol",
        tooltip: "Sweetener / filler that adds unexpected glycemic load in diabetes.",
      },
      {
        name: "Synthetic Dyes",
        tooltip: "Azo dyes such as Tartrazine can cause hypersensitivity reactions.",
      },
    ],
  },
};

const GUARDRAILS = [
  {
    id: "llm-math",
    title: "Zero LLM Dosage Math",
    summary: "All vitals evaluate strictly against doctor-approved JSON rules.",
    badge: "JSON-Rule",
    accent: "teal",
    icon: Calculator,
    exampleTitle: "Deterministic rule excerpt (sliding_scale_service.py)",
    exampleCode: `if systolic_bp >= 180 or spo2 < 92:\n  return {"status": "DOSAGE_LOCKED", "notify": ["doctor", "caregiver"]}`,
  },
  {
    id: "no-swaps",
    title: "Zero Autonomous Swaps",
    summary: "Excipient conflicts escalate to the doctor; brands are never swapped automatically.",
    badge: "Doctor-Only",
    accent: "terracotta",
    icon: ShieldAlert,
    exampleTitle: "Mock Telegram escalation",
    exampleCode: `[CURA Conflict] Tartrazine & Lactose flagged on Levothyroxine 50mcg.\nAction: Escalated to Dr. Ananya Deshmukh · autonomous_swap: false`,
  },
  {
    id: "no-pii",
    title: "Zero Real PII",
    summary: "Synthetic elder profiles and offline Telegram preview built in for safe testing.",
    badge: "Sandbox",
    accent: "teal",
    icon: Database,
    exampleTitle: "Synthetic demo fixture",
    exampleCode: `patient: "Ramesh Kulkarni (72, Pune)" · chat_id: "SYNTH_DOC_001"\ntelegram_mode: "simulated_offline" (persisted locally for preview)`,
  },
];

export default function AboutUsShowcase() {
  const [pillSide, setPillSide] = useState("excipients");
  const [hoveredChip, setHoveredChip] = useState(PILL_PARTS.excipients.chips[0]);
  const [expandedCard, setExpandedCard] = useState("llm-math");

  function handleSelectSide(side) {
    setPillSide(side);
    setHoveredChip(PILL_PARTS[side].chips[0]);
  }

  const activeData = PILL_PARTS[pillSide];

  return (
    <section id="about" className="py-16 sm:py-20 border-t border-border grid lg:grid-cols-12 gap-10 lg:gap-12 items-start">
      {/* Left Column: Headline + Interactive Pill Anatomy */}
      <div className="lg:col-span-5 space-y-6">
        <div className="space-y-3">
          <div className="text-[11px] uppercase tracking-[0.16em] text-[#2F7A6D] font-semibold">
            About us
          </div>
          <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-ink">
            Designed around the hidden half of every pill.
          </h2>
        </div>

        {/* Interactive Minimalist Pill Diagram */}
        <div className="rounded-2xl border border-border bg-card p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-mono uppercase tracking-wider text-muted">
              Pill Anatomy
            </span>

            <div
              role="tablist"
              aria-label="Inspect active salt or hidden excipients"
              className="inline-flex rounded-full border border-border bg-surface p-0.5 text-[11px]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={pillSide === "active"}
                onClick={() => handleSelectSide("active")}
                className={`px-3 py-1 rounded-full font-medium transition-colors duration-200 ${
                  pillSide === "active"
                    ? "bg-card text-[#2F7A6D] border border-border/70"
                    : "text-muted hover:text-ink"
                }`}
              >
                Active Salt
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={pillSide === "excipients"}
                onClick={() => handleSelectSide("excipients")}
                className={`px-3 py-1 rounded-full font-medium transition-colors duration-200 ${
                  pillSide === "excipients"
                    ? "bg-card text-[#C86D4B] border border-border/70"
                    : "text-muted hover:text-ink"
                }`}
              >
                Hidden Excipients
              </button>
            </div>
          </div>

          {/* Geometric Split Capsule Visual */}
          <div className="flex flex-col items-center py-2">
            <div className="w-full max-w-[260px] h-14 rounded-full border border-border p-1 bg-surface flex items-stretch overflow-hidden">
              <button
                type="button"
                onClick={() => handleSelectSide("active")}
                className={`w-[38%] rounded-l-full flex items-center justify-center text-[11px] font-medium transition-all duration-300 ease-out ${
                  pillSide === "active"
                    ? "bg-[#2F7A6D] text-white"
                    : "bg-card text-muted hover:text-ink"
                }`}
              >
                20–30%
              </button>
              <button
                type="button"
                onClick={() => handleSelectSide("excipients")}
                className={`w-[62%] rounded-r-full flex items-center justify-center text-[11px] font-medium transition-all duration-300 ease-out border-l border-border ${
                  pillSide === "excipients"
                    ? "bg-[#C86D4B] text-white"
                    : "bg-card text-muted hover:text-ink"
                }`}
              >
                70–80% Inactive
              </button>
            </div>
            <p className="text-[11px] text-muted text-center mt-3">{activeData.summary}</p>
          </div>

          {/* Interactive Pill Chips with Tooltip */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap gap-1.5">
              {activeData.chips.map((chip) => {
                const isSelected = hoveredChip.name === chip.name;
                return (
                  <button
                    key={chip.name}
                    type="button"
                    onMouseEnter={() => setHoveredChip(chip)}
                    onFocus={() => setHoveredChip(chip)}
                    onClick={() => setHoveredChip(chip)}
                    className={`rounded-full px-3 py-1 text-xs font-medium border transition-colors duration-200 ${
                      isSelected
                        ? pillSide === "excipients"
                          ? "border-[#C86D4B] bg-[#C86D4B]/10 text-[#C86D4B]"
                          : "border-[#2F7A6D] bg-[#2F7A6D]/10 text-[#2F7A6D]"
                        : "border-border bg-surface text-muted hover:text-ink"
                    }`}
                  >
                    {chip.name}
                  </button>
                );
              })}
            </div>

            <div className="rounded-xl border border-border bg-surface/75 px-3 py-2 text-[11px] text-ink/85 min-h-[42px] flex items-center">
              <span>
                <strong className="font-semibold text-ink">{hoveredChip.name}:</strong>{" "}
                {hoveredChip.tooltip}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Right Column: Editorial Copy + Interactive Guardrail Bento Cards */}
      <div className="lg:col-span-7 space-y-6 text-sm sm:text-base text-muted leading-relaxed">
        <p>
          Most medication tools only read the active salt. For older adults living with
          hypertension, diabetes, or narrow-therapeutic-index conditions, inactive fillers—hidden
          sodium, lactose, sorbitol, and synthetic dyes—quietly shape daily safety.
        </p>
        <p>
          CURA (<strong className="text-ink font-medium">Care, Upkeep &amp; Relief Application
          System</strong>) brings patients, family caregivers, visiting nurses, and community Jan
          Aushadhi volunteers onto one calm, shared record—without ever handing dosage math or
          prescription swaps to an AI model.
        </p>

        {/* Expandable Guardrail Bento Cards */}
        <div className="grid sm:grid-cols-3 gap-3.5 pt-2">
          {GUARDRAILS.map((card) => {
            const Icon = card.icon;
            const isExpanded = expandedCard === card.id;
            const isTerracotta = card.accent === "terracotta";
            return (
              <button
                key={card.id}
                type="button"
                aria-expanded={isExpanded}
                onClick={() => setExpandedCard(isExpanded ? null : card.id)}
                className={`text-left rounded-2xl border bg-card p-4 transition-all duration-200 ease-out hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F7A6D]/50 flex flex-col justify-between ${
                  isExpanded
                    ? isTerracotta
                      ? "border-[#C86D4B]/60 sm:col-span-3"
                      : "border-[#2F7A6D]/60 sm:col-span-3"
                    : "border-border hover:border-ink/25"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span
                      className={`w-7 h-7 rounded-lg border border-border flex items-center justify-center ${
                        isTerracotta ? "text-[#C86D4B] bg-[#C86D4B]/8" : "text-[#2F7A6D] bg-[#2F7A6D]/8"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" strokeWidth={1.5} />
                    </span>

                    <span className="font-mono text-[10px] px-2 py-0.5 rounded-full border border-border bg-surface text-muted">
                      {card.badge}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div
                      className={`text-xs font-semibold ${
                        isTerracotta ? "text-[#C86D4B]" : "text-ink"
                      }`}
                    >
                      {card.title}
                    </div>
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-muted transition-transform duration-200 ${
                        isExpanded ? "rotate-180" : ""
                      }`}
                    />
                  </div>

                  <p className="text-[11px] text-muted mt-1 leading-relaxed">{card.summary}</p>
                </div>

                {isExpanded && (
                  <div className="mt-3 pt-3 border-t border-border space-y-1.5">
                    <div className="text-[10px] font-mono uppercase tracking-wider text-muted">
                      {card.exampleTitle}
                    </div>
                    <pre className="whitespace-pre-wrap font-mono text-[11px] text-ink bg-surface border border-border rounded-xl p-2.5 leading-relaxed">
                      {card.exampleCode}
                    </pre>
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
