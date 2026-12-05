import React, { useEffect, useState } from "react";
import { AlertTriangle, FlaskConical, Pill, ShieldAlert, Upload } from "lucide-react";
import { curaApi } from "../api/client";

const CATEGORY_BADGE = {
  allergen: "bg-red-100 text-red-800 border-red-200",
  sodium: "bg-amber-100 text-amber-800 border-amber-200",
  sugar: "bg-orange-100 text-orange-800 border-orange-200",
  dye: "bg-purple-100 text-purple-800 border-purple-200",
  binder: "bg-slate-100 text-slate-700 border-slate-200",
};

export default function ExcipientPanel({ patient, actorRole, onDataMutated }) {
  const [profile, setProfile] = useState(null);
  const [catalog, setCatalog] = useState([]);
  const [mode, setMode] = useState("manual");
  const [brandName, setBrandName] = useState("Jan Aushadhi Levothyroxine 50mcg");
  const [dosesPerDay, setDosesPerDay] = useState(1);
  const [selectedFile, setSelectedFile] = useState(null);
  const [analysis, setAnalysis] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function loadProfile() {
    try {
      const [prof, cat] = await Promise.all([
        curaApi.getExcipientProfile(patient.id),
        curaApi.searchExcipientCatalog(""),
      ]);
      setProfile(prof);
      setCatalog(cat.items || []);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    setAnalysis(null);
    setError("");
    loadProfile();
  }, [patient.id]);

  async function handleManualSubmit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await curaApi.analyzeExcipientManual(patient.id, {
        actor_role: actorRole,
        brand_name: brandName,
        doses_per_day: Number(dosesPerDay),
        save_to_regimen: true,
      });
      setAnalysis(res);
      await loadProfile();
      onDataMutated();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleImageSubmit(e) {
    e.preventDefault();
    if (!selectedFile) {
      setError("Select a prescription image (JPEG, PNG, or WebP) first.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await curaApi.analyzeExcipientImage(patient.id, selectedFile, actorRole, true);
      setAnalysis(res);
      await loadProfile();
      onDataMutated();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const poly = profile?.polypharmacy_load;
  const sodiumPct = poly
    ? Math.min(100, Math.round((poly.daily_excipient_sodium_mg / poly.daily_sodium_limit_mg) * 100))
    : 0;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Analyzer Input Card */}
        <section className="lg:col-span-2 bg-card border border-border rounded-xl p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2">
              <FlaskConical className="w-5 h-5 text-primary" />
              <h2 className="text-lg font-semibold">Universal Excipient Tracking Engine</h2>
            </div>
            <div className="inline-flex rounded-lg border border-border bg-surface p-0.5 text-sm">
              <button
                type="button"
                onClick={() => setMode("manual")}
                className={`px-3 py-1 rounded-md font-medium ${
                  mode === "manual" ? "bg-primary text-white" : "text-muted hover:text-ink"
                }`}
              >
                Manual Indian Brand
              </button>
              <button
                type="button"
                onClick={() => setMode("ocr")}
                className={`px-3 py-1 rounded-md font-medium ${
                  mode === "ocr" ? "bg-primary text-white" : "text-muted hover:text-ink"
                }`}
              >
                Prescription Photo (OCR)
              </button>
            </div>
          </div>

          {mode === "manual" ? (
            <form onSubmit={handleManualSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-muted mb-1">
                    Indian Brand / Jan Aushadhi Medication
                  </label>
                  <input
                    list="indian-brand-catalog"
                    value={brandName}
                    onChange={(e) => setBrandName(e.target.value)}
                    placeholder="e.g. Telmikind 40, Glycomet 500 SR, Jan Aushadhi Levothyroxine 50mcg"
                    className="w-full rounded-lg border border-border px-3 py-2 text-sm bg-white"
                    required
                  />
                  <datalist id="indian-brand-catalog">
                    {catalog.map((c) => (
                      <option key={c.brand_name} value={c.brand_name}>
                        {c.active_salt} ({c.strength})
                      </option>
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">Doses / Day</label>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={dosesPerDay}
                    onChange={(e) => setDosesPerDay(e.target.value)}
                    className="w-full rounded-lg border border-border px-3 py-2 text-sm bg-white"
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-muted">
                  Active actor: <span className="font-semibold capitalize">{actorRole}</span> · Cross-checks OpenFDA/DailyMed-mapped Indian excipients.
                </p>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-lg bg-primary text-white text-sm font-medium hover:opacity-90 disabled:opacity-50"
                >
                  {busy ? "Analyzing..." : "Analyze Excipients"}
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleImageSubmit} className="space-y-4">
              <label className="flex flex-col items-center justify-center border-2 border-dashed border-border rounded-xl p-6 cursor-pointer hover:bg-surface">
                <Upload className="w-6 h-6 text-primary mb-2" />
                <span className="text-sm font-medium">
                  {selectedFile ? selectedFile.name : "Upload prescription photo (JPEG, PNG, WebP)"}
                </span>
                <span className="text-xs text-muted mt-1">
                  Gemini Vision extracts drug names only — zero LLM dosage math or drug swaps.
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                  className="hidden"
                />
              </label>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-lg bg-primary text-white text-sm font-medium hover:opacity-90 disabled:opacity-50"
                >
                  {busy ? "Running Gemini OCR..." : "Extract & Cross-Check"}
                </button>
              </div>
            </form>
          )}

          {error && (
            <div className="mt-4 rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-danger">
              {error}
            </div>
          )}

          {analysis && (
            <div className="mt-5 space-y-4 border-t border-border pt-4">
              <div
                className={`rounded-lg p-4 border ${
                  analysis.conflicts.length > 0
                    ? "bg-red-50 border-red-300 text-red-900"
                    : "bg-emerald-50 border-emerald-200 text-emerald-900"
                }`}
              >
                <div className="flex items-start gap-2.5">
                  {analysis.conflicts.length > 0 ? (
                    <ShieldAlert className="w-5 h-5 text-danger shrink-0 mt-0.5" />
                  ) : (
                    <Pill className="w-5 h-5 text-safe shrink-0 mt-0.5" />
                  )}
                  <div className="space-y-1 text-sm">
                    <p className="font-semibold">
                      {analysis.conflicts.length > 0
                        ? `${analysis.conflicts.length} Excipient Conflict(s) Flagged — Escalated to Supervising Doctor via Telegram`
                        : "No Excipient Conflicts Detected"}
                    </p>
                    <p>{analysis.clinical_notice}</p>
                    {analysis.ocr_mock_fallback_used && (
                      <p className="text-xs opacity-80">
                        Offline OCR sample fallback used (set GEMINI_API_KEY in backend/.env for live Gemini Vision OCR).
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {analysis.conflicts.length > 0 && (
                <ul className="space-y-2">
                  {analysis.conflicts.map((c) => (
                    <li
                      key={c.id}
                      className="rounded-lg border border-red-200 bg-white p-3 text-sm flex items-start justify-between gap-3"
                    >
                      <div>
                        <span
                          className={`inline-block text-xs font-semibold uppercase px-2 py-0.5 rounded mr-2 ${
                            c.severity === "critical"
                              ? "bg-red-100 text-red-800"
                              : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {c.severity} · {c.conflict_type.replaceAll("_", " ")}
                        </span>
                        <span className="font-semibold">{c.excipient_name}</span> ({c.brand_name})
                        <p className="text-xs text-muted mt-1">{c.details}</p>
                      </div>
                      <span className="text-xs text-danger font-medium whitespace-nowrap">
                        Doctor Notified
                      </span>
                    </li>
                  ))}
                </ul>
              )}

              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
                  Extracted Formulation Breakdown
                </h3>
                {analysis.analyzed_medications.map((med, i) => (
                  <div key={`${med.brand_name}-${i}`} className="rounded-lg border border-border p-3 bg-surface">
                    <div className="flex flex-wrap items-center gap-2 mb-2">
                      <span className="font-semibold text-sm">{med.brand_name}</span>
                      <span className="text-xs text-muted">
                        ({med.active_salt} · {med.strength} · {med.doses_per_day}x/day)
                      </span>
                      {med.is_jan_aushadhi && (
                        <span className="text-xs px-2 py-0.5 rounded bg-teal-100 text-teal-800 font-medium">
                          Jan Aushadhi
                        </span>
                      )}
                      {med.is_nti_drug && (
                        <span className="text-xs px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-medium">
                          NTI Drug
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {med.excipients.map((exc) => (
                        <span
                          key={exc.name}
                          className={`text-xs px-2 py-0.5 rounded-full border ${
                            CATEGORY_BADGE[exc.category] || CATEGORY_BADGE.binder
                          }`}
                        >
                          {exc.name} · {exc.mg_per_unit}mg ({exc.category})
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Cumulative Polypharmacy Load Card */}
        <aside className="bg-card border border-border rounded-xl p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-warn" />
            <h3 className="font-semibold text-base">Cumulative Polypharmacy Load</h3>
          </div>

          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-muted">Known Allergies</span>
              <span className="font-medium text-danger">
                {patient.allergies.length ? patient.allergies.join(", ") : "None"}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Conditions</span>
              <span className="font-medium text-right">
                {patient.chronic_conditions.join(", ")}
              </span>
            </div>
          </div>

          {poly && (
            <div className="space-y-3 pt-2 border-t border-border">
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="font-medium">Daily Excipient Sodium</span>
                  <span className={poly.sodium_limit_exceeded ? "text-danger font-bold" : "text-ink font-semibold"}>
                    {poly.daily_excipient_sodium_mg} / {poly.daily_sodium_limit_mg} mg
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${poly.sodium_limit_exceeded ? "bg-danger" : "bg-primary"}`}
                    style={{ width: `${sodiumPct}%` }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg bg-surface p-2.5 border border-border">
                  <div className="text-muted">Hidden Sugars / Day</div>
                  <div className="text-base font-bold mt-0.5">{poly.daily_excipient_sugar_mg} mg</div>
                </div>
                <div className="rounded-lg bg-surface p-2.5 border border-border">
                  <div className="text-muted">Active Medicines</div>
                  <div className="text-base font-bold mt-0.5">{poly.total_active_medications}</div>
                </div>
              </div>

              {poly.flagged_allergens.length > 0 && (
                <div className="text-xs">
                  <span className="text-muted block mb-1">Allergenic Excipients in Regimen:</span>
                  <div className="flex flex-wrap gap-1">
                    {poly.flagged_allergens.map((a) => (
                      <span key={a} className="px-2 py-0.5 rounded bg-red-100 text-red-800 font-medium">
                        {a}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {poly.flagged_dyes.length > 0 && (
                <div className="text-xs">
                  <span className="text-muted block mb-1">Synthetic Dyes in Regimen:</span>
                  <div className="flex flex-wrap gap-1">
                    {poly.flagged_dyes.map((d) => (
                      <span key={d} className="px-2 py-0.5 rounded bg-purple-100 text-purple-800 font-medium">
                        {d}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </aside>
      </div>

      {/* Active Prescriptions Table */}
      <section className="bg-card border border-border rounded-xl p-5 shadow-sm">
        <h3 className="font-semibold text-base mb-3">Active Regimen & Inactive Ingredients</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {(profile?.active_prescriptions || []).map((rx) => (
            <div key={rx.id} className="rounded-lg border border-border p-3.5 bg-surface/60">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <div className="font-semibold text-sm">{rx.brand_name}</div>
                <span className="text-xs text-muted">{rx.doses_per_day}x/day · {rx.source}</span>
              </div>
              <div className="text-xs text-muted mb-2">
                Active Salt: <span className="font-medium text-ink">{rx.active_salt}</span> ({rx.strength})
              </div>
              <div className="flex flex-wrap gap-1">
                {rx.excipients.map((exc) => (
                  <span
                    key={`${rx.id}-${exc.name}`}
                    className={`text-[11px] px-2 py-0.5 rounded-full border ${
                      CATEGORY_BADGE[exc.category] || CATEGORY_BADGE.binder
                    }`}
                  >
                    {exc.name} ({exc.mg_per_unit}mg)
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
