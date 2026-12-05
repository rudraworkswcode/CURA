import React, { useState } from "react";
import { Calculator, Database, ShieldAlert } from "lucide-react";

const PILL_PARTS = {
  active: {
    label: "Active Salt",
    summary: "20–30% of the tablet — the therapeutic ingredient printed on the label.",
    chips: [
      { name: "Telmisartan", note: "Antihypertensive often paired with sodium-based fillers." },
      { name: "Metformin SR", note: "Sustained-release diabetes therapy sensitive to matrix binders." },
      { name: "Levothyroxine", note: "Narrow-therapeutic-index hormone affected by filler shifts." },
    ],
  },
  excipients: {
    label: "Hidden Excipients",
    summary: "70–80% of the tablet — inactive binders, sugars, sodium, and dyes.",
    chips: [
      { name: "Sodium", note: "Hidden sodium accumulates across daily prescriptions in hypertension." },
      { name: "Lactose", note: "Frequent tablet binder linked to intolerance and allergy flags." },
      { name: "Sorbitol", note: "Sweetener and filler adding unexpected glycemic load." },
      { name: "Synthetic Dyes", note: "Colorants like Tartrazine flagged against patient sensitivities." },
    ],
  },
};

const GUARDRAILS = [
  {
    title: "Zero LLM Dosage Math",
    badge: "JSON-Rule",
    summary: "Vitals are evaluated strictly by doctor-approved sliding-scale rules.",
    icon: Calculator,
    accent: "teal",
  },
  {
    title: "Zero Autonomous Swaps",
    badge: "Doctor-Only",
    summary: "Excipient conflicts escalate to the doctor; brands are never auto-swapped.",
    icon: ShieldAlert,
    accent: "terracotta",
  },
  {
    title: "Zero Real PII",
    badge: "Sandbox",
    summary: "Synthetic elder profiles and offline Telegram previews keep testing safe.",
    icon: Database,
    accent: "teal",
  },
];

export default function AboutUsShowcase() {
  const [pillSide, setPillSide] = useState("excipients");
  const [activeChip, setActiveChip] = useState(PILL_PARTS.excipients.chips[0]);

  function handleSelectSide(side) {
    setPillSide(side);
    setActiveChip(PILL_PARTS[side].chips[0]);
  }

  const current = PILL_PARTS[pillSide];

  return (
    <section
      id="about"
      className="py-16 sm:py-20 border-t border-border grid lg:grid-cols-12 gap-10 lg:gap-14 items-center"
    >
      {/* Left Column: Clean Headline + Interactive Split Pill */}
      <div className="lg:col-span-5 space-y-6">
        <div className="space-y-2.5">
          <div className="text-[11px] uppercase tracking-[0.16em] text-[#2F7A6D] font-semibold">
            About us
          </div>
          <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-ink leading-[1.12]">
            Designed around the <span className="text-primary">hidden half</span> of every pill.
          </h2>
        </div>

        <div className="rounded-2xl border border-border bg-card p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-muted">Inspect tablet composition</span>
            <div
              role="tablist"
              aria-label="Tablet composition"
              className="inline-flex rounded-full border border-border bg-surface p-0.5 text-[11px]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={pillSide === "active"}
                onClick={() => handleSelectSide("active")}
                className={`px-3 py-1 rounded-full font-medium transition-colors ${
                  pillSide === "active" ? "bg-card text-[#2F7A6D]" : "text-muted hover:text-ink"
                }`}
              >
                Active Salt
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={pillSide === "excipients"}
                onClick={() => handleSelectSide("excipients")}
                className={`px-3 py-1 rounded-full font-medium transition-colors ${
                  pillSide === "excipients" ? "bg-card text-[#C86D4B]" : "text-muted hover:text-ink"
                }`}
              >
                Excipients
              </button>
            </div>
          </div>

          <div className="h-11 rounded-full border border-border p-1 bg-surface flex overflow-hidden">
            <button
              type="button"
              onClick={() => handleSelectSide("active")}
              className={`w-[32%] rounded-l-full text-[11px] font-medium transition-colors ${
                pillSide === "active" ? "bg-[#2F7A6D] text-white" : "text-muted hover:text-ink"
              }`}
            >
              25% Active
            </button>
            <button
              type="button"
              onClick={() => handleSelectSide("excipients")}
              className={`w-[68%] rounded-r-full text-[11px] font-medium border-l border-border transition-colors ${
                pillSide === "excipients" ? "bg-[#C86D4B] text-white" : "text-muted hover:text-ink"
              }`}
            >
              75% Inactive Excipients
            </button>
          </div>

          <p className="text-xs text-muted">{current.summary}</p>

          <div className="flex flex-wrap gap-1.5">
            {current.chips.map((chip) => {
              const selected = activeChip.name === chip.name;
              return (
                <button
                  key={chip.name}
                  type="button"
                  onClick={() => setActiveChip(chip)}
                  className={`rounded-full px-3 py-1 text-xs font-medium border transition-colors ${
                    selected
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

          <p className="text-xs text-ink/85 pt-1 border-t border-border">
            <strong className="font-semibold text-ink">{activeChip.name}:</strong> {activeChip.note}
          </p>
        </div>
      </div>

      {/* Right Column: Simple Editorial Story + 3 Clean Guardrail Cards */}
      <div className="lg:col-span-7 space-y-6">
        <p className="text-base sm:text-lg text-muted leading-relaxed">
          Most medication tools only read the active salt. For older adults managing diabetes or
          hypertension, inactive fillers—sodium, lactose, sorbitol, and dyes—quietly affect daily
          safety. <strong className="text-ink font-medium">CURA</strong> unites patients,
          caregivers, and visiting nurses around one clear, doctor-supervised record.
        </p>

        <div className="grid sm:grid-cols-3 gap-4">
          {GUARDRAILS.map((card) => {
            const Icon = card.icon;
            const isTerracotta = card.accent === "terracotta";
            return (
              <div
                key={card.title}
                className="rounded-2xl border border-border bg-card p-5 space-y-3 hover:border-tiffany transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`w-8 h-8 rounded-lg border border-border flex items-center justify-center ${
                      isTerracotta
                        ? "text-[#C86D4B] bg-[#C86D4B]/8"
                        : "text-[#2F7A6D] bg-[#2F7A6D]/8"
                    }`}
                  >
                    <Icon className="w-4 h-4" strokeWidth={1.5} />
                  </span>
                  <span className="font-mono text-[10px] px-2 py-0.5 rounded-full border border-border bg-surface text-muted">
                    {card.badge}
                  </span>
                </div>

                <div>
                  <h3
                    className={`text-sm font-semibold ${
                      isTerracotta ? "text-[#C86D4B]" : "text-ink"
                    }`}
                  >
                    {card.title}
                  </h3>
                  <p className="text-xs text-muted mt-1.5 leading-relaxed">{card.summary}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
