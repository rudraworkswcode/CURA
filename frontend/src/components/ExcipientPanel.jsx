import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Camera,
  ChevronDown,
  FlaskConical,
  Loader2,
  Pill,
  Search,
  ShieldAlert,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { curaApi } from "../api/client";

const CATEGORY_BADGE = {
  allergen: "bg-red-100 text-red-900 border-red-300",
  sodium: "bg-[#FFF0E4] text-[#9A3F02] border-[#BE5103]/35",
  sugar: "bg-orange-100 text-orange-900 border-orange-300",
  dye: "bg-purple-100 text-purple-900 border-purple-300",
  binder: "bg-stone-100 text-stone-800 border-stone-300",
};

const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp"]);
const ALLOWED_IMAGE_EXT_RE = /\.(jpe?g|png|webp)$/i;

export default function ExcipientPanel({ patient, actorRole, refreshKey = 0, onDataMutated }) {
  const [profile, setProfile] = useState(null);
  const [catalog, setCatalog] = useState([]);
  const [mode, setMode] = useState("manual");
  const [brandName, setBrandName] = useState("");
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [showAllOptions, setShowAllOptions] = useState(false);
  const [dosesPerDay, setDosesPerDay] = useState(1);
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [analysis, setAnalysis] = useState(null);
  const [busy, setBusy] = useState(false);
  const [removingId, setRemovingId] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const [errorState, setErrorState] = useState(null);

  const comboboxRef = useRef(null);
  const fileInputRef = useRef(null);
  const cameraInputRef = useRef(null);

  async function loadProfile() {
    try {
      const [prof, cat] = await Promise.all([
        curaApi.getExcipientProfile(patient.id),
        curaApi.searchExcipientCatalog(""),
      ]);
      setProfile(prof);
      setCatalog(cat.items || []);
    } catch (err) {
      setErrorState({
        message: err.message || "Failed to load excipient profile.",
        code: err.errorCode || "LOAD_ERROR",
      });
    }
  }

  useEffect(() => {
    setAnalysis(null);
    setErrorState(null);
    setStatusMessage("");
    setSelectedFile(null);
    loadProfile();
  }, [patient.id]);

  useEffect(() => {
    if (refreshKey > 0) {
      loadProfile();
    }
  }, [refreshKey]);

  useEffect(() => {
    if (!selectedFile) {
      setPreviewUrl("");
      return undefined;
    }
    const objectUrl = URL.createObjectURL(selectedFile);
    setPreviewUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [selectedFile]);

  useEffect(() => {
    function handleOutsideClick(event) {
      if (comboboxRef.current && !comboboxRef.current.contains(event.target)) {
        setDropdownOpen(false);
        setShowAllOptions(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  const catalogByBrand = useMemo(() => {
    const map = new Map();
    for (const item of catalog) {
      map.set(item.brand_name.toLowerCase(), item);
    }
    return map;
  }, [catalog]);

  const filteredCatalog = useMemo(() => {
    const q = brandName.trim().toLowerCase();
    if (!q || showAllOptions) {
      return catalog;
    }
    return catalog.filter((item) => {
      const haystack = [
        item.brand_name,
        item.active_salt,
        item.dosage_form || "",
        item.strength || "",
        ...(item.aliases || []),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [catalog, brandName, showAllOptions]);

  function handleSelectFile(file) {
    setErrorState(null);
    setStatusMessage("");
    if (!file) {
      setSelectedFile(null);
      return;
    }
    const validMime = file.type ? ALLOWED_IMAGE_TYPES.has(file.type.toLowerCase()) : false;
    const validExt = ALLOWED_IMAGE_EXT_RE.test(file.name || "");
    if (!validMime && !validExt) {
      setSelectedFile(null);
      setErrorState({
        message: "Select a JPG, PNG, or WEBP image.",
        code: "INVALID_IMAGE_TYPE",
      });
      return;
    }
    setSelectedFile(file);
  }

  function clearSelectedFile() {
    setSelectedFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (cameraInputRef.current) cameraInputRef.current.value = "";
  }

  async function handleManualSubmit(e) {
    e.preventDefault();
    if (!brandName.trim()) {
      setErrorState({
        message: "Enter a medicine brand name.",
        code: "MISSING_BRAND_NAME",
      });
      return;
    }
    setBusy(true);
    setErrorState(null);
    setStatusMessage("");
    setDropdownOpen(false);
    setShowAllOptions(false);
    try {
      const res = await curaApi.analyzeExcipientManual(patient.id, {
        actor_role: actorRole,
        brand_name: brandName.trim(),
        doses_per_day: Number(dosesPerDay),
        save_to_regimen: true,
      });
      setAnalysis(res);
      await loadProfile();
      onDataMutated();
    } catch (err) {
      setErrorState({
        message: err.message || "Excipient analysis failed.",
        code: err.errorCode || "API_ERROR",
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleImageSubmit(e) {
    e.preventDefault();
    if (!selectedFile) {
      setErrorState({
        message: "Select a JPG, PNG, or WEBP image first.",
        code: "MISSING_IMAGE",
      });
      return;
    }
    setBusy(true);
    setErrorState(null);
    setStatusMessage("");
    try {
      const res = await curaApi.analyzeExcipientImage(patient.id, selectedFile, actorRole, true);
      setAnalysis(res);
      await loadProfile();
      onDataMutated();
    } catch (err) {
      setErrorState({
        message: err.message || "OCR extraction failed.",
        code: err.errorCode || "OCR_ERROR",
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleRemovePrescription(prescriptionId, brandLabel) {
    if (!prescriptionId) return;
    setRemovingId(prescriptionId);
    setErrorState(null);
    setStatusMessage("");
    try {
      const data = await curaApi.removePrescription(patient.id, prescriptionId);

      setProfile({
        patient_id: data.patient_id,
        allergies: data.allergies,
        chronic_conditions: data.chronic_conditions,
        active_prescriptions: data.active_prescriptions,
        polypharmacy_load: data.polypharmacy_load,
        unresolved_alerts: data.unresolved_alerts,
      });

      setAnalysis((prev) => {
        if (!prev) return null;
        const remainingAnalyzed = (prev.analyzed_medications || []).filter(
          (med) => med.prescription_id !== prescriptionId,
        );
        if (remainingAnalyzed.length === 0) {
          return null;
        }
        return {
          ...prev,
          analyzed_medications: remainingAnalyzed,
          conflicts: data.unresolved_alerts || [],
          polypharmacy_load: data.polypharmacy_load,
        };
      });

      setStatusMessage(`Removed ${data.removed_brand_name || brandLabel}. Load recalculated.`);
      onDataMutated();
    } catch (err) {
      setErrorState({
        message: err.message || `Could not remove ${brandLabel}.`,
        code: err.errorCode || "DELETE_FAILED",
      });
    } finally {
      setRemovingId("");
    }
  }

  const poly = profile?.polypharmacy_load;
  const unresolvedAlerts = profile?.unresolved_alerts || [];
  const sodiumPct =
    poly && poly.daily_sodium_limit_mg > 0
      ? Math.min(100, Math.round((poly.daily_excipient_sodium_mg / poly.daily_sodium_limit_mg) * 100))
      : 0;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Analyzer Input Card */}
        <section className="lg:col-span-2 bg-card border-2 border-[#BE5103]/20 rounded-2xl p-5 sm:p-6 shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <FlaskConical className="w-5 h-5 text-[#BE5103]" />
              <h2 className="text-xl font-bold">Universal Excipient Tracking Engine</h2>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setMode("manual");
                  setErrorState(null);
                }}
                className={mode === "manual" ? "cura-btn-primary" : "cura-btn-secondary"}
              >
                Manual Indian Brand
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("ocr");
                  setErrorState(null);
                }}
                className={mode === "ocr" ? "cura-btn-primary" : "cura-btn-secondary"}
              >
                Prescription Photo (OCR)
              </button>
            </div>
          </div>

          {mode === "manual" ? (
            <form onSubmit={handleManualSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2 relative" ref={comboboxRef}>
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="excipient-brand-search" className="block text-sm font-semibold text-ink">
                      Medicine Name
                    </label>
                    <span className="text-xs font-medium text-muted">{catalog.length} listed</span>
                  </div>
                  <div className="relative flex items-center">
                    <Search className="w-4 h-4 text-[#BE5103] absolute left-3.5 pointer-events-none" />
                    <input
                      id="excipient-brand-search"
                      type="text"
                      value={brandName}
                      onFocus={() => {
                        setDropdownOpen(true);
                        if (!brandName.trim()) setShowAllOptions(true);
                      }}
                      onChange={(e) => {
                        setBrandName(e.target.value);
                        setShowAllOptions(false);
                        setDropdownOpen(true);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Escape") {
                          setDropdownOpen(false);
                          setShowAllOptions(false);
                        }
                      }}
                      placeholder="e.g. Telma 40, Losar 50, Pan-D, Crocin Syrup"
                      className="cura-input pl-10 pr-20"
                      autoComplete="off"
                      role="combobox"
                      aria-expanded={dropdownOpen}
                      aria-controls="indian-brand-listbox"
                      required
                    />
                    <div className="absolute right-2 flex items-center gap-1">
                      {brandName && (
                        <button
                          type="button"
                          onClick={() => {
                            setBrandName("");
                            setShowAllOptions(true);
                            setDropdownOpen(true);
                          }}
                          aria-label="Clear selected medicine"
                          className="w-9 h-9 rounded-lg flex items-center justify-center text-muted hover:text-ink hover:bg-[#FFF0E4]"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          const nextOpen = !dropdownOpen;
                          setDropdownOpen(nextOpen);
                          setShowAllOptions(nextOpen);
                        }}
                        aria-label="Browse all seeded Indian medicines"
                        className="w-9 h-9 rounded-lg flex items-center justify-center text-[#9A3F02] hover:bg-[#FFF0E4]"
                      >
                        <ChevronDown
                          className={`w-5 h-5 transition-transform ${dropdownOpen ? "rotate-180" : ""}`}
                        />
                      </button>
                    </div>
                  </div>

                  {dropdownOpen && (
                    <ul
                      id="indian-brand-listbox"
                      role="listbox"
                      className="absolute z-20 mt-1.5 max-h-72 w-full overflow-y-auto rounded-xl border-2 border-[#BE5103]/35 bg-card shadow-lg divide-y divide-border"
                    >
                      {filteredCatalog.length > 0 ? (
                        filteredCatalog.map((item) => (
                          <li key={item.brand_name} role="option" aria-selected={brandName === item.brand_name}>
                            <button
                              type="button"
                              onClick={() => {
                                setBrandName(item.brand_name);
                                setDropdownOpen(false);
                                setShowAllOptions(false);
                              }}
                              className={`w-full text-left px-4 py-3 text-sm hover:bg-[#FFF0E4] transition-colors ${
                                brandName === item.brand_name ? "bg-[#FFF0E4]" : ""
                              }`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-1">
                                <span className="font-semibold text-ink">{item.brand_name}</span>
                                <span className="text-xs px-2 py-0.5 rounded bg-surface border border-border text-muted font-medium">
                                  {item.dosage_form || "Tablet"}
                                </span>
                              </div>
                              <div className="text-xs text-muted mt-0.5 flex flex-wrap items-center gap-1.5">
                                <span>
                                  {item.active_salt} ({item.strength})
                                </span>
                                {item.is_jan_aushadhi && (
                                  <span className="px-1.5 py-0.5 rounded bg-[#FFF0E4] text-[#9A3F02] font-semibold">
                                    Jan Aushadhi
                                  </span>
                                )}
                                {item.is_nti_drug && (
                                  <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 font-semibold">
                                    NTI
                                  </span>
                                )}
                              </div>
                            </button>
                          </li>
                        ))
                      ) : (
                        <li className="px-4 py-3 text-sm text-muted">
                          No catalog match — submit custom name.
                        </li>
                      )}
                    </ul>
                  )}
                </div>

                <div>
                  <label htmlFor="excipient-doses-per-day" className="block text-sm font-semibold text-ink mb-1.5">
                    Doses / Day
                  </label>
                  <input
                    id="excipient-doses-per-day"
                    type="number"
                    min={1}
                    max={12}
                    value={dosesPerDay}
                    onFocus={() => {
                      setDropdownOpen(false);
                      setShowAllOptions(false);
                    }}
                    onChange={(e) => setDosesPerDay(e.target.value)}
                    className="cura-input"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={busy}
                  className="cura-btn-primary w-full sm:w-auto min-h-[50px] px-7 text-base"
                >
                  {busy && <Loader2 className="w-5 h-5 animate-spin" />}
                  {busy ? "Analyzing..." : "Analyze Excipients"}
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleImageSubmit} className="space-y-4">
              <div className="border-2 border-dashed border-[#BE5103]/35 rounded-2xl p-5 bg-surface space-y-4">
                <div className="flex flex-col items-center text-center">
                  <Upload className="w-7 h-7 text-[#BE5103] mb-1.5" />
                  <p className="text-base font-bold text-ink">
                    {selectedFile ? selectedFile.name : "Upload Prescription Photo"}
                  </p>
                  <p className="text-xs text-muted mt-0.5">JPG, PNG, or WEBP</p>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-3">
                  <label className="cura-btn-secondary min-h-[48px] px-5">
                    <Upload className="w-4 h-4 text-[#BE5103]" />
                    Choose Image
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => handleSelectFile(e.target.files?.[0] || null)}
                      className="hidden"
                    />
                  </label>

                  <label className="cura-btn-secondary min-h-[48px] px-5">
                    <Camera className="w-4 h-4 text-[#BE5103]" />
                    Capture with Camera
                    <input
                      ref={cameraInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      capture="environment"
                      onChange={(e) => handleSelectFile(e.target.files?.[0] || null)}
                      className="hidden"
                    />
                  </label>
                </div>

                {selectedFile && (
                  <div className="flex items-center justify-between gap-3 rounded-xl border-2 border-[#BE5103]/25 bg-card p-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {previewUrl && (
                        <img
                          src={previewUrl}
                          alt="Selected prescription preview"
                          className="w-12 h-12 rounded-lg object-cover border border-border shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-ink truncate">{selectedFile.name}</p>
                        <p className="text-xs text-muted">
                          {(selectedFile.size / 1024).toFixed(1)} KB
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={clearSelectedFile}
                      disabled={busy}
                      className="cura-btn-danger min-h-[40px] px-3 text-xs"
                    >
                      <X className="w-4 h-4" />
                      Clear
                    </button>
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={busy || !selectedFile}
                className="cura-btn-primary w-full sm:w-auto min-h-[50px] px-7 text-base"
              >
                {busy && <Loader2 className="w-5 h-5 animate-spin" />}
                {busy ? "Scanning..." : "Extract & Cross-Check"}
              </button>
            </form>
          )}

          {statusMessage && (
            <div className="rounded-xl bg-emerald-50 border-2 border-emerald-300 p-3.5 text-sm font-semibold text-emerald-900">
              {statusMessage}
            </div>
          )}

          {errorState && (
            <div
              role="alert"
              className="rounded-xl bg-red-50 border-2 border-red-300 p-3.5 text-sm font-medium text-danger space-y-1"
            >
              {errorState.code && (
                <span className="inline-block text-xs font-bold uppercase tracking-wide px-2 py-0.5 rounded bg-red-100 text-red-900 mr-2">
                  {errorState.code}
                </span>
              )}
              <span>{errorState.message}</span>
            </div>
          )}

          {analysis && (
            <div className="space-y-4 border-t-2 border-border pt-4">
              <div
                className={`rounded-xl p-4 border-2 ${
                  analysis.conflicts.length > 0
                    ? "bg-red-50 border-red-300 text-red-900"
                    : "bg-emerald-50 border-emerald-300 text-emerald-900"
                }`}
              >
                <div className="flex items-start gap-2.5">
                  {analysis.conflicts.length > 0 ? (
                    <ShieldAlert className="w-5 h-5 text-danger shrink-0 mt-0.5" />
                  ) : (
                    <Pill className="w-5 h-5 text-safe shrink-0 mt-0.5" />
                  )}
                  <div className="space-y-1 text-sm">
                    <p className="font-bold">
                      {analysis.conflicts.length > 0
                        ? `${analysis.conflicts.length} Conflict(s) Flagged`
                        : "No Excipient Conflicts"}
                    </p>
                    <p>{analysis.clinical_notice}</p>
                  </div>
                </div>
              </div>

              {analysis.conflicts.length > 0 && (
                <ul className="space-y-2">
                  {analysis.conflicts.map((c) => (
                    <li
                      key={c.id}
                      className="rounded-xl border border-red-200 bg-card p-3.5 text-sm flex items-start justify-between gap-3"
                    >
                      <div>
                        <span
                          className={`inline-block text-xs font-bold uppercase px-2 py-0.5 rounded mr-2 ${
                            c.severity === "critical"
                              ? "bg-red-100 text-red-900"
                              : "bg-[#FFF0E4] text-[#9A3F02]"
                          }`}
                        >
                          {c.severity} · {c.conflict_type.replaceAll("_", " ")}
                        </span>
                        <span className="font-bold">{c.excipient_name}</span> ({c.brand_name})
                        <p className="text-xs text-muted mt-1">{c.details}</p>
                      </div>
                      <span className="text-xs text-danger font-bold whitespace-nowrap">Doctor Notified</span>
                    </li>
                  ))}
                </ul>
              )}

              <div className="space-y-2">
                {analysis.analyzed_medications.map((med, i) => {
                  const catalogMatch = catalogByBrand.get(med.brand_name.toLowerCase());
                  return (
                    <div key={`${med.prescription_id || med.brand_name}-${i}`} className="rounded-xl border border-border p-3.5 bg-surface space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-sm">{med.brand_name}</span>
                          <span className="text-xs text-muted">
                            {med.active_salt} · {med.strength}
                            {catalogMatch?.dosage_form ? ` · ${catalogMatch.dosage_form}` : ""} · {med.doses_per_day}x/day
                          </span>
                          {med.is_nti_drug && (
                            <span className="text-xs px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-bold">
                              NTI
                            </span>
                          )}
                        </div>
                        {med.prescription_id && (
                          <button
                            type="button"
                            disabled={removingId === med.prescription_id}
                            onClick={() => handleRemovePrescription(med.prescription_id, med.brand_name)}
                            className="cura-btn-danger min-h-[40px] px-3 text-xs"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            {removingId === med.prescription_id ? "Removing..." : "Remove"}
                          </button>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {med.excipients.map((exc) => (
                          <span
                            key={exc.name}
                            className={`text-xs px-2.5 py-0.5 rounded-full border font-medium ${
                              CATEGORY_BADGE[exc.category] || CATEGORY_BADGE.binder
                            }`}
                          >
                            {exc.name} · {exc.mg_per_unit}mg
                          </span>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* Cumulative Polypharmacy Load Card */}
        <aside className="bg-card border-2 border-[#BE5103]/20 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-[#CC5500]" />
            <h3 className="font-bold text-base">Cumulative Load</h3>
          </div>

          <div className="space-y-1.5 text-sm">
            <div className="flex justify-between gap-2">
              <span className="text-muted">Allergies</span>
              <span className="font-bold text-danger text-right">
                {patient.allergies.length ? patient.allergies.join(", ") : "None"}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-muted">Conditions</span>
              <span className="font-semibold text-right">{patient.chronic_conditions.join(", ") || "None"}</span>
            </div>
          </div>

          {poly && (
            <div className="space-y-3.5 pt-3 border-t border-border">
              <div>
                <div className="flex justify-between text-xs mb-1.5">
                  <span className="font-semibold">Daily Sodium</span>
                  <span className={poly.sodium_limit_exceeded ? "text-danger font-bold" : "text-ink font-bold"}>
                    {poly.daily_excipient_sodium_mg} / {poly.daily_sodium_limit_mg} mg
                  </span>
                </div>
                <div className="h-3 w-full rounded-full bg-orange-100 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      poly.sodium_limit_exceeded ? "bg-danger" : "bg-[#BE5103]"
                    }`}
                    style={{ width: `${sodiumPct}%` }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-xl bg-surface p-3 border border-border">
                  <div className="text-muted font-medium">Hidden Sugars</div>
                  <div className="text-base font-bold mt-0.5">{poly.daily_excipient_sugar_mg} mg</div>
                </div>
                <div className="rounded-xl bg-surface p-3 border border-border">
                  <div className="text-muted font-medium">Active Meds</div>
                  <div className="text-base font-bold mt-0.5">{poly.total_active_medications}</div>
                </div>
              </div>

              {poly.flagged_allergens.length > 0 && (
                <div className="text-xs">
                  <span className="text-muted font-semibold block mb-1">Allergens</span>
                  <div className="flex flex-wrap gap-1.5">
                    {poly.flagged_allergens.map((a) => (
                      <span key={a} className="px-2.5 py-0.5 rounded-lg bg-red-100 text-red-900 font-semibold">
                        {a}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {poly.flagged_dyes.length > 0 && (
                <div className="text-xs">
                  <span className="text-muted font-semibold block mb-1">Dyes</span>
                  <div className="flex flex-wrap gap-1.5">
                    {poly.flagged_dyes.map((d) => (
                      <span key={d} className="px-2.5 py-0.5 rounded-lg bg-purple-100 text-purple-900 font-semibold">
                        {d}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="pt-2 border-t border-border space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-ink">Active Flags</span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full font-bold ${
                      unresolvedAlerts.length > 0 ? "bg-red-100 text-red-900" : "bg-emerald-100 text-emerald-900"
                    }`}
                  >
                    {unresolvedAlerts.length}
                  </span>
                </div>
                {unresolvedAlerts.length > 0 ? (
                  <ul className="space-y-1.5 max-h-52 overflow-y-auto">
                    {unresolvedAlerts.map((alert) => (
                      <li
                        key={alert.id}
                        className="rounded-xl border border-red-200 bg-red-50/70 p-2.5 text-xs text-ink"
                      >
                        <div className="flex items-center gap-1.5 font-bold">
                          <span
                            className={`uppercase text-[10px] px-1.5 py-0.5 rounded ${
                              alert.severity === "critical"
                                ? "bg-red-200 text-red-900"
                                : "bg-[#FFF0E4] text-[#9A3F02]"
                            }`}
                          >
                            {alert.conflict_type.replaceAll("_", " ")}
                          </span>
                          <span className="truncate">{alert.excipient_name}</span>
                        </div>
                        <p className="text-[11px] text-muted mt-0.5">
                          {alert.brand_name}: {alert.details}
                        </p>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-muted">None</p>
                )}
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* Active Prescriptions */}
      <section className="bg-card border-2 border-[#BE5103]/20 rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-bold text-lg">Active Regimen</h3>
          <span className="text-sm font-semibold text-[#9A3F02] bg-[#FFF0E4] px-3 py-1 rounded-xl border border-[#BE5103]/25">
            {(profile?.active_prescriptions || []).length} active medication(s)
          </span>
        </div>

        {(profile?.active_prescriptions || []).length === 0 ? (
          <p className="text-sm text-muted py-5 text-center border-2 border-dashed border-[#BE5103]/25 rounded-xl">
            No active medications.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(profile?.active_prescriptions || []).map((rx) => {
              const catalogMatch = catalogByBrand.get(rx.brand_name.toLowerCase());
              const isRemoving = removingId === rx.id;
              return (
                <div key={rx.id} className="rounded-xl border-2 border-[#BE5103]/20 p-4 bg-surface space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="font-bold text-base flex flex-wrap items-center gap-1.5">
                        <span>{rx.brand_name}</span>
                        {catalogMatch?.dosage_form && (
                          <span className="text-xs font-medium px-2 py-0.5 rounded bg-card border border-border text-muted">
                            {catalogMatch.dosage_form}
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-muted">
                        {rx.doses_per_day}x/day · {rx.source}
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={isRemoving}
                      onClick={() => handleRemovePrescription(rx.id, rx.brand_name)}
                      aria-label={`Remove ${rx.brand_name}`}
                      className="cura-btn-danger min-h-[42px] px-3.5 text-xs shrink-0"
                    >
                      {isRemoving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                      {isRemoving ? "Removing..." : "Remove"}
                    </button>
                  </div>
                  <div className="text-sm text-muted">
                    <strong className="text-ink">{rx.active_salt}</strong> ({rx.strength})
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {rx.excipients.map((exc) => (
                      <span
                        key={`${rx.id}-${exc.name}`}
                        className={`text-xs px-2.5 py-0.5 rounded-full border font-medium ${
                          CATEGORY_BADGE[exc.category] || CATEGORY_BADGE.binder
                        }`}
                      >
                        {exc.name} ({exc.mg_per_unit}mg)
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
