import React, { useMemo, useState } from "react";
import { Check, Plus, Search, Sparkles, X } from "lucide-react";

export const CHRONIC_CONDITION_OPTIONS = [
  { label: "Diabetes (Type 2)", value: "diabetes_t2" },
  { label: "Hypertension", value: "hypertension" },
  { label: "Hypothyroidism", value: "hypothyroidism" },
  { label: "High Cholesterol", value: "dyslipidemia" },
  { label: "Heart / Coronary Care", value: "coronary_artery_disease" },
  { label: "Chronic Kidney Disease", value: "chronic_kidney_disease" },
  { label: "Asthma / COPD", value: "asthma_copd" },
  { label: "Arthritis / Joint Pain", value: "arthritis" },
  { label: "Acid Reflux / GERD", value: "gerd" },
  { label: "Osteoporosis", value: "osteoporosis" },
  { label: "Atrial Fibrillation", value: "atrial_fibrillation" },
  { label: "Gout / High Uric Acid", value: "gout" },
];

export const ALLERGY_CATALOG = [
  {
    value: "lactose",
    label: "Lactose",
    category: "Tablet Binder / Dairy",
    aliases: ["milk", "dairy", "milk sugar", "casein", "whey", "lactose monohydrate", "cheese", "butter"],
  },
  {
    value: "tartrazine",
    label: "Tartrazine (Yellow 5)",
    category: "Synthetic Excipient Dye",
    aliases: ["yellow", "yellow dye", "yellow 5", "e102", "food color", "food colour", "dye", "azo dye", "colorant"],
  },
  {
    value: "sunset yellow",
    label: "Sunset Yellow (E110)",
    category: "Synthetic Excipient Dye",
    aliases: ["orange dye", "yellow 6", "e110", "fd&c yellow 6", "food dye", "colorant"],
  },
  {
    value: "sulfites",
    label: "Sulfites",
    category: "Preservative",
    aliases: ["sulfite", "sulphite", "sulphites", "metabisulfite", "bisulfite", "wine", "dried fruit", "preservative"],
  },
  {
    value: "sorbitol",
    label: "Sorbitol",
    category: "Hidden Sugar / Sweetener",
    aliases: ["sugar alcohol", "sweetener", "syrup", "sugar-free", "sorbitol syrup"],
  },
  {
    value: "mannitol",
    label: "Mannitol",
    category: "Hidden Sugar / Filler",
    aliases: ["sugar alcohol", "sweetener", "diuretic filler"],
  },
  {
    value: "aspartame",
    label: "Aspartame",
    category: "Artificial Sweetener",
    aliases: ["sweetener", "phenylalanine", "pku", "artificial sugar", "equal", "sugar substitute"],
  },
  {
    value: "gluten",
    label: "Gluten / Wheat Starch",
    category: "Celiac / Tablet Starch",
    aliases: ["wheat", "celiac", "coeliac", "bread", "flour", "maida", "wheat starch", "barley", "rye"],
  },
  {
    value: "corn starch",
    label: "Corn Starch",
    category: "Tablet Disintegrant",
    aliases: ["corn", "maize", "starch", "cornstarch", "sodium starch"],
  },
  {
    value: "povidone",
    label: "Povidone (PVP)",
    category: "Tablet Binder",
    aliases: ["pvp", "povidone k25", "povidone k30", "betadine", "binder", "polyvinylpyrrolidone"],
  },
  {
    value: "sodium benzoate",
    label: "Sodium Benzoate",
    category: "Liquid Preservative",
    aliases: ["benzoate", "benzoic acid", "preservative", "cough syrup"],
  },
  {
    value: "parabens",
    label: "Parabens (Methyl / Propyl)",
    category: "Preservative",
    aliases: ["methylparaben", "propylparaben", "paraben", "preservative", "lotion"],
  },
  {
    value: "gelatin",
    label: "Gelatin (Capsule Shell)",
    category: "Capsule Excipient",
    aliases: ["capsule", "softgel", "animal gelatin", "bovine", "porcine", "collagen"],
  },
  {
    value: "peanut",
    label: "Peanut / Arachis Oil",
    category: "Oil / Food Allergen",
    aliases: ["peanuts", "groundnut", "nut", "nuts", "arachis", "nut oil"],
  },
  {
    value: "soy",
    label: "Soy / Lecithin",
    category: "Emulsifier / Food Allergen",
    aliases: ["soya", "soybean", "soy lecithin", "tofu", "lecithin"],
  },
  {
    value: "egg",
    label: "Egg Protein",
    category: "Food / Emulsifier",
    aliases: ["eggs", "albumin", "ovalbumin", "lysozyme"],
  },
  {
    value: "penicillin",
    label: "Penicillin / Beta-Lactams",
    category: "Drug Allergy",
    aliases: ["amoxicillin", "ampicillin", "augmentin", "antibiotic", "beta lactam"],
  },
  {
    value: "sulfa drugs",
    label: "Sulfa Drugs (Sulfonamides)",
    category: "Drug Allergy",
    aliases: ["sulfa", "sulpha", "sulfonamide", "sulfamethoxazole", "bactrim", "septran"],
  },
  {
    value: "aspirin / nsaids",
    label: "Aspirin / NSAIDs",
    category: "Drug Allergy",
    aliases: ["aspirin", "nsaid", "ibuprofen", "diclofenac", "naproxen", "painkiller", "ecosprin", "combiflam"],
  },
  {
    value: "shellfish / iodine",
    label: "Shellfish / Iodine",
    category: "Contrast / Seafood",
    aliases: ["shellfish", "shrimp", "prawn", "crab", "seafood", "iodine", "contrast dye"],
  },
  {
    value: "titanium dioxide",
    label: "Titanium Dioxide (E171)",
    category: "Tablet Coating",
    aliases: ["e171", "white coating", "tablet coating", "titanium"],
  },
];

const PRIMARY_CONDITION_COUNT = 5;

const QUICK_ALLERGY_KEYS = [
  "lactose",
  "tartrazine",
  "sulfites",
  "sorbitol",
];

function normalizeToken(value) {
  return String(value || "").trim().toLowerCase();
}

function findCatalogMatches(rawQuery, selectedAllergies) {
  const q = normalizeToken(rawQuery);
  if (!q) return [];

  const selectedSet = new Set(selectedAllergies.map(normalizeToken));
  const terms = q.split(/\s+/).filter(Boolean);
  const scored = [];

  for (const item of ALLERGY_CATALOG) {
    if (selectedSet.has(normalizeToken(item.value))) continue;

    const val = normalizeToken(item.value);
    const lbl = normalizeToken(item.label);
    const cat = normalizeToken(item.category);
    const matchedAlias = item.aliases.find((alias) => {
      const a = normalizeToken(alias);
      return a === q || a.includes(q) || q.includes(a);
    });

    let score = 0;
    let reason = item.category;

    if (val === q || lbl === q) {
      score = 100;
    } else if (val.startsWith(q) || lbl.startsWith(q)) {
      score = 85;
    } else if (matchedAlias) {
      score = 80;
      reason = `Matches "${matchedAlias}" · ${item.category}`;
    } else if (val.includes(q) || lbl.includes(q) || cat.includes(q)) {
      score = 65;
    } else if (
      terms.length > 1 &&
      terms.every(
        (t) =>
          val.includes(t) ||
          lbl.includes(t) ||
          cat.includes(t) ||
          item.aliases.some((a) => normalizeToken(a).includes(t))
      )
    ) {
      score = 55;
    }

    if (score > 0) {
      scored.push({ ...item, score, reason });
    }
  }

  return scored.sort((a, b) => b.score - a.score).slice(0, 6);
}

export default function ChronicAllergySelector({
  conditions = [],
  onChangeConditions,
  allergies = [],
  onChangeAllergies,
}) {
  const [showAllConditions, setShowAllConditions] = useState(false);
  const [customConditionOpen, setCustomConditionOpen] = useState(false);
  const [customConditionText, setCustomConditionText] = useState("");
  const [allergyQuery, setAllergyQuery] = useState("");

  const presetValues = useMemo(
    () => new Set(CHRONIC_CONDITION_OPTIONS.map((c) => c.value)),
    []
  );
  const visibleConditionOptions = useMemo(() => {
    if (showAllConditions) return CHRONIC_CONDITION_OPTIONS;
    return CHRONIC_CONDITION_OPTIONS.filter(
      (opt, index) => index < PRIMARY_CONDITION_COUNT || conditions.includes(opt.value)
    );
  }, [showAllConditions, conditions]);
  const hiddenConditionCount =
    CHRONIC_CONDITION_OPTIONS.length - visibleConditionOptions.length;
  const customSelectedConditions = useMemo(
    () => conditions.filter((c) => !presetValues.has(c)),
    [conditions, presetValues]
  );

  function toggleCondition(value) {
    if (conditions.includes(value)) {
      onChangeConditions(conditions.filter((c) => c !== value));
    } else {
      onChangeConditions([...conditions, value]);
    }
  }

  function handleAddCustomCondition() {
    const clean = customConditionText.trim();
    if (!clean) return;
    const normalized = clean.toLowerCase();
    if (!conditions.some((c) => normalizeToken(c) === normalized)) {
      onChangeConditions([...conditions, clean]);
    }
    setCustomConditionText("");
    setCustomConditionOpen(false);
  }

  const identifiedMatches = useMemo(
    () => findCatalogMatches(allergyQuery, allergies),
    [allergyQuery, allergies]
  );

  const selectedSet = useMemo(
    () => new Set(allergies.map(normalizeToken)),
    [allergies]
  );

  const quickChips = useMemo(
    () =>
      ALLERGY_CATALOG.filter(
        (item) => QUICK_ALLERGY_KEYS.includes(item.value) && !selectedSet.has(item.value)
      ),
    [selectedSet]
  );

  function addAllergy(value) {
    const clean = String(value || "").trim();
    if (!clean) return;
    const norm = normalizeToken(clean);
    if (!selectedSet.has(norm)) {
      onChangeAllergies([...allergies, clean]);
    }
    setAllergyQuery("");
  }

  function removeAllergy(value) {
    const norm = normalizeToken(value);
    onChangeAllergies(allergies.filter((a) => normalizeToken(a) !== norm));
  }

  function handleAllergyKeyDown(e) {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      const clean = allergyQuery.replace(/,+$/, "").trim();
      if (!clean) return;
      if (identifiedMatches.length > 0 && identifiedMatches[0].score >= 80) {
        addAllergy(identifiedMatches[0].value);
      } else {
        addAllergy(clean);
      }
    }
  }

  const cleanTypedAllergy = allergyQuery.replace(/,+$/, "").trim();
  const hasExactSelected = cleanTypedAllergy && selectedSet.has(normalizeToken(cleanTypedAllergy));
  const hasExactMatchInSuggestions =
    cleanTypedAllergy &&
    identifiedMatches.some(
      (m) =>
        normalizeToken(m.value) === normalizeToken(cleanTypedAllergy) ||
        normalizeToken(m.label) === normalizeToken(cleanTypedAllergy)
    );

  return (
    <div className="rounded-2xl border border-border bg-surface/60 p-3 space-y-2.5">
      {/* Chronic Conditions */}
      <div className="space-y-1.5">
        <span className="block text-[11px] font-medium text-muted">
          Chronic conditions (select all that apply, if any)
        </span>
        <div className="flex flex-wrap gap-1.5">
          {visibleConditionOptions.map((cond) => {
            const active = conditions.includes(cond.value);
            return (
              <button
                key={cond.value}
                type="button"
                onClick={() => toggleCondition(cond.value)}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium border transition-colors ${
                  active
                    ? "border-tiffany-deep bg-tiffany-soft text-ink font-semibold"
                    : "border-border bg-card text-muted hover:text-ink hover:border-tiffany/60"
                }`}
              >
                {active && <Check className="w-3 h-3 text-primary shrink-0" />}
                <span>{cond.label}</span>
              </button>
            );
          })}

          {customSelectedConditions.map((customCond) => (
            <button
              key={customCond}
              type="button"
              onClick={() => toggleCondition(customCond)}
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold border border-tiffany-deep bg-tiffany-soft text-ink"
              title="Click to remove"
            >
              <span>{customCond}</span>
              <X className="w-3 h-3 text-primary" />
            </button>
          ))}

          {hiddenConditionCount > 0 && (
            <button
              type="button"
              onClick={() => setShowAllConditions(true)}
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium border border-border bg-card text-muted hover:text-ink hover:border-tiffany transition-colors"
            >
              + {hiddenConditionCount} more
            </button>
          )}

          {showAllConditions && (
            <button
              type="button"
              onClick={() => setShowAllConditions(false)}
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium border border-border bg-card text-muted hover:text-ink transition-colors"
            >
              Show less
            </button>
          )}

          {!customConditionOpen && (
            <button
              type="button"
              onClick={() => setCustomConditionOpen(true)}
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium border border-dashed border-border bg-transparent text-primary hover:border-tiffany-deep transition-colors"
            >
              <Plus className="w-3 h-3" />
              Other
            </button>
          )}
        </div>

        {customConditionOpen && (
          <div className="flex items-center gap-2 pt-1">
            <input
              type="text"
              value={customConditionText}
              onChange={(e) => setCustomConditionText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleAddCustomCondition();
                } else if (e.key === "Escape") {
                  setCustomConditionOpen(false);
                  setCustomConditionText("");
                }
              }}
              placeholder="Enter another condition (e.g. Anemia, Neuropathy)"
              className="flex-1 rounded-xl border border-border bg-card px-3 py-1.5 text-xs text-ink placeholder:text-muted/60 focus:outline-none focus:border-tiffany-deep"
            />
            <button
              type="button"
              onClick={handleAddCustomCondition}
              className="rounded-full bg-primary text-white px-3 py-1.5 text-[11px] font-semibold hover:opacity-95 transition-opacity"
            >
              Add
            </button>
            <button
              type="button"
              onClick={() => {
                setCustomConditionOpen(false);
                setCustomConditionText("");
              }}
              className="rounded-full border border-border bg-card px-2.5 py-1.5 text-[11px] text-muted hover:text-ink"
            >
              Cancel
            </button>
          </div>
        )}
      </div>

      {/* Smart Allergy / Excipient Sensitivity Identifier */}
      <div className="space-y-1.5 pt-2 border-t border-border">
        <div className="flex items-center justify-between gap-2">
          <label className="block text-[11px] font-medium text-muted">
            Known allergies / excipient sensitivities (optional)
          </label>
          {allergies.length > 0 && (
            <span className="text-[10px] font-mono text-primary">
              {allergies.length} selected
            </span>
          )}
        </div>

        {allergies.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {allergies.map((item) => {
              const catalogMatch = ALLERGY_CATALOG.find(
                (entry) => normalizeToken(entry.value) === normalizeToken(item)
              );
              return (
                <span
                  key={item}
                  className="inline-flex items-center gap-1.5 rounded-full border border-burnt/35 bg-burnt-soft px-2.5 py-1 text-[11px] font-medium text-burnt"
                >
                  <span>{catalogMatch ? catalogMatch.label : item}</span>
                  <button
                    type="button"
                    onClick={() => removeAllergy(item)}
                    aria-label={`Remove ${item}`}
                    className="rounded-full hover:bg-burnt/15 p-0.5 transition-colors"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              );
            })}
          </div>
        )}

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={allergyQuery}
            onChange={(e) => setAllergyQuery(e.target.value)}
            onKeyDown={handleAllergyKeyDown}
            placeholder="Type any allergy (e.g. milk, yellow dye, sulfa, aspirin, peanut)..."
            className="w-full rounded-xl border border-border bg-card pl-8 pr-3 py-1.5 text-xs text-ink placeholder:text-muted/60 focus:outline-none focus:border-tiffany-deep"
          />
        </div>

        {cleanTypedAllergy ? (
          <div className="rounded-xl border border-border bg-card p-2.5 space-y-1.5 shadow-sm">
            <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-primary px-1">
              <Sparkles className="w-3 h-3 text-burnt" />
              <span>Identified options to add</span>
            </div>

            {identifiedMatches.map((match) => (
              <div
                key={match.value}
                className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 hover:bg-surface/80 transition-colors"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-ink truncate">{match.label}</div>
                  <div className="text-[11px] text-muted truncate">{match.reason}</div>
                </div>
                <button
                  type="button"
                  onClick={() => addAllergy(match.value)}
                  className="inline-flex items-center gap-1 rounded-full bg-tiffany-soft border border-tiffany/50 px-2.5 py-1 text-[11px] font-semibold text-primary hover:bg-primary hover:text-white transition-colors shrink-0"
                >
                  <Plus className="w-3 h-3" />
                  Add
                </button>
              </div>
            ))}

            {!hasExactSelected && !hasExactMatchInSuggestions && (
              <div className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 border-t border-border/60 pt-2">
                <div className="min-w-0">
                  <div className="text-xs font-medium text-ink truncate">
                    Custom: &ldquo;{cleanTypedAllergy}&rdquo;
                  </div>
                  <div className="text-[11px] text-muted">Add as custom sensitivity</div>
                </div>
                <button
                  type="button"
                  onClick={() => addAllergy(cleanTypedAllergy)}
                  className="inline-flex items-center gap-1 rounded-full bg-burnt text-white px-2.5 py-1 text-[11px] font-semibold hover:opacity-95 transition-opacity shrink-0"
                >
                  <Plus className="w-3 h-3" />
                  Add custom
                </button>
              </div>
            )}
          </div>
        ) : (
          quickChips.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <span className="text-[10px] text-muted mr-0.5">Quick add:</span>
              {quickChips.map((chip) => (
                <button
                  key={chip.value}
                  type="button"
                  onClick={() => addAllergy(chip.value)}
                  className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-2.5 py-0.5 text-[11px] text-muted hover:text-ink hover:border-tiffany transition-colors"
                >
                  <Plus className="w-2.5 h-2.5 text-primary" />
                  <span>{chip.label}</span>
                </button>
              ))}
            </div>
          )
        )}
      </div>
    </div>
  );
}
