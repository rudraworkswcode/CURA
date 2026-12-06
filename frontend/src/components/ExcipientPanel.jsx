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
  allergen: "bg-danger/15 text-danger border-danger/35",
  sodium: "bg-warn/15 text-warn border-warn/35",
  sugar: "bg-burnt/15 text-burnt border-burnt/35",
  dye: "bg-purple-500/15 text-ink border-purple-500/35",
  binder: "bg-surface text-muted border-border",
};

const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp"]);
const ALLOWED_IMAGE_EXT_RE = /\.(jpe?g|png|webp)$/i;

export default function ExcipientPanel({ patient, actorRole, refreshKey = 0, onDataMutated }) {
  const [profile, setProfile] = useState(null);
  const [catalog, setCatalog] = useState([]);
  const [mode, setMode] = useState("ocr");
  const [brandName, setBrandName] = useState("");
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [showAllOptions, setShowAllOptions] = useState(false);
  const [dosesPerDay, setDosesPerDay] = useState(1);
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [previewItems, setPreviewItems] = useState([]);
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
    setSelectedFiles([]);
    loadProfile();
  }, [patient.id]);

  useEffect(() => {
    if (refreshKey > 0) {
      loadProfile();
    }
  }, [refreshKey]);

  useEffect(() => {
    if (selectedFiles.length === 0) {
      setPreviewItems([]);
      return undefined;
    }
    const items = selectedFiles.map((file) => ({
      key: `${file.name}-${file.size}-${file.lastModified}`,
      file,
      url: URL.createObjectURL(file),
    }));
    setPreviewItems(items);
    return () => {
      items.forEach((item) => URL.revokeObjectURL(item.url));
    };
  }, [selectedFiles]);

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

  function handleSelectFiles(fileList) {
    setErrorState(null);
    setStatusMessage("");
    const incoming = Array.from(fileList || []);
    if (incoming.length === 0) return;

    const validIncoming = [];
    for (const file of incoming) {
      const validMime = file.type ? ALLOWED_IMAGE_TYPES.has(file.type.toLowerCase()) : false;
      const validExt = ALLOWED_IMAGE_EXT_RE.test(file.name || "");
      if (!validMime && !validExt) {
        setErrorState({
          message: `Unsupported file format (${file.name}). Please select JPG, PNG, or WEBP images.`,
          code: "INVALID_IMAGE_TYPE",
        });
        return;
      }
      validIncoming.push(file);
    }

    setSelectedFiles((prev) => {
      const map = new Map(prev.map((f) => [`${f.name}-${f.size}-${f.lastModified}`, f]));
      for (const f of validIncoming) {
        map.set(`${f.name}-${f.size}-${f.lastModified}`, f);
      }
      return Array.from(map.values()).slice(0, 10);
    });
  }

  function removeSelectedFile(targetKey) {
    setSelectedFiles((prev) =>
      prev.filter((f) => `${f.name}-${f.size}-${f.lastModified}` !== targetKey),
    );
  }

  function clearSelectedFiles() {
    setSelectedFiles([]);
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (cameraInputRef.current) cameraInputRef.current.value = "";
  }

  async function handleManualSubmit(e) {
    e.preventDefault();
    if (!brandName.trim()) {
      setErrorState({
        message: "Select or enter an Indian medicine brand name first.",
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
    if (selectedFiles.length === 0) {
      setErrorState({
        message: "Select or capture one or more prescription or medicine strip images (JPG, PNG, or WEBP) first.",
        code: "MISSING_IMAGE",
      });
      return;
    }
    setBusy(true);
    setErrorState(null);
    setStatusMessage("");
    try {
      const res =
        selectedFiles.length > 1
          ? await curaApi.analyzeExcipientImages(patient.id, selectedFiles, actorRole, true)
          : await curaApi.analyzeExcipientImage(patient.id, selectedFiles[0], actorRole, true);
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

      // Immediately reflect recalculated regimen, excipient load, and conflict alerts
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

      setStatusMessage(
        `Removed ${data.removed_brand_name || brandLabel} from active regimen. Cumulative excipient load and conflict flags recalculated.`,
      );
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
        <section className="lg:col-span-2 bg-card border border-border rounded-xl p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2">
              <FlaskConical className="w-5 h-5 text-primary" />
              <h2 className="text-lg font-semibold">Universal Excipient Tracking Engine</h2>
            </div>
            <div className="inline-flex rounded-lg border border-border bg-surface p-0.5 text-sm">
              <button
                type="button"
                onClick={() => {
                  setMode("manual");
                  setErrorState(null);
                }}
                className={`px-3 py-1 rounded-md font-medium ${
                  mode === "manual" ? "bg-primary text-white" : "text-muted hover:text-ink"
                }`}
              >
                Manual Indian Brand
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("ocr");
                  setErrorState(null);
                }}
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
                <div className="sm:col-span-2 relative" ref={comboboxRef}>
                  <div className="flex items-center justify-between mb-1">
                    <label htmlFor="excipient-brand-search" className="block text-xs font-medium text-muted">
                      Indian Brand / Jan Aushadhi Medication
                    </label>
                    <span className="text-[11px] text-muted">{catalog.length} seeded options</span>
                  </div>
                  <div className="relative flex items-center">
                    <Search className="w-4 h-4 text-muted absolute left-3 pointer-events-none" />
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
                      placeholder="Search or pick from Indian medicines (e.g. Telma 40, Losar 50, Pan-D, Crocin Syrup)"
                      className="w-full rounded-lg border border-border pl-9 pr-16 py-2 text-sm bg-card text-ink focus:outline-none focus:ring-2 focus:ring-primary/30"
                      autoComplete="off"
                      role="combobox"
                      aria-expanded={dropdownOpen}
                      aria-controls="indian-brand-listbox"
                      required
                    />
                    <div className="absolute right-1.5 flex items-center gap-0.5">
                      {brandName && (
                        <button
                          type="button"
                          onClick={() => {
                            setBrandName("");
                            setShowAllOptions(true);
                            setDropdownOpen(true);
                          }}
                          aria-label="Clear selected medicine"
                          className="p-1 text-muted hover:text-ink rounded"
                        >
                          <X className="w-3.5 h-3.5" />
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
                        className="p-1 text-muted hover:text-ink rounded"
                      >
                        <ChevronDown
                          className={`w-4 h-4 transition-transform ${dropdownOpen ? "rotate-180" : ""}`}
                        />
                      </button>
                    </div>
                  </div>

                  {dropdownOpen && (
                    <ul
                      id="indian-brand-listbox"
                      role="listbox"
                      className="absolute z-20 mt-1 max-h-72 w-full overflow-y-auto rounded-lg border border-border bg-card shadow-lg divide-y divide-border/60"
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
                              className={`w-full text-left px-3 py-2 text-sm hover:bg-surface transition-colors ${
                                brandName === item.brand_name ? "bg-primary-soft/50" : ""
                              }`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-1">
                                <span className="font-semibold text-ink">{item.brand_name}</span>
                                <span className="text-[11px] px-1.5 py-0.5 rounded bg-surface border border-border text-muted">
                                  {item.dosage_form || "Tablet"}
                                </span>
                              </div>
                              <div className="text-xs text-muted mt-0.5 flex flex-wrap items-center gap-1.5">
                                <span>
                                  {item.active_salt} ({item.strength})
                                </span>
                                <span>·</span>
                                <span>{item.excipients.length} excipients</span>
                                {item.is_jan_aushadhi && (
                                  <span className="px-1.5 py-0.2 rounded bg-primary/15 text-primary font-medium">
                                    Jan Aushadhi
                                  </span>
                                )}
                                {item.is_nti_drug && (
                                  <span className="px-1.5 py-0.2 rounded bg-warn/15 text-warn font-medium">
                                    NTI
                                  </span>
                                )}
                              </div>
                            </button>
                          </li>
                        ))
                      ) : (
                        <li className="px-3 py-2.5 text-xs text-muted">
                          No seeded catalog match for "{brandName}". You can still submit a custom brand name or clear
                          search to browse all {catalog.length} medicines.
                        </li>
                      )}
                    </ul>
                  )}
                </div>
                <div>
                  <label htmlFor="excipient-doses-per-day" className="block text-xs font-medium text-muted mb-1">
                    Doses / Day
                  </label>
                  <input
                    id="excipient-doses-per-day"
                    type="number"
                    min={1}
                    max={12}
                    value={dosesPerDay}
                    onChange={(e) => setDosesPerDay(e.target.value)}
                    className="w-full rounded-lg border border-border px-3 py-2 text-sm bg-card text-ink"
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-muted">
                  Active actor: <span className="font-semibold capitalize">{actorRole}</span> · Cross-checks
                  OpenFDA/DailyMed-mapped Indian excipients.
                </p>
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-white text-sm font-medium hover:opacity-90 disabled:opacity-50"
                >
                  {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                  {busy ? "Analyzing..." : "Analyze Excipients"}
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleImageSubmit} className="space-y-4">
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  handleSelectFiles(e.dataTransfer?.files);
                }}
                className="border-2 border-dashed border-border rounded-xl p-5 bg-surface/40 space-y-3"
              >
                <div className="flex flex-col items-center text-center">
                  <Upload className="w-6 h-6 text-primary mb-1.5" />
                  <p className="text-sm font-medium text-ink">
                    {selectedFiles.length > 0
                      ? `${selectedFiles.length} prescription / medicine photo${selectedFiles.length > 1 ? "s" : ""} queued for cross-verification`
                      : "Upload or capture one or more prescription / medicine strip photos"}
                  </p>
                  <p className="text-xs text-muted mt-1">
                    Accepts multiple JPG, PNG, or WEBP images (up to 10) · Cross-verifies medicines across photos to
                    compute Cumulative Polypharmacy Load.
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                  <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-border bg-card text-sm font-medium text-ink cursor-pointer hover:bg-surface">
                    <Upload className="w-4 h-4 text-primary" />
                    {selectedFiles.length > 0 ? "Add More Images" : "Choose Images"}
                    <input
                      ref={fileInputRef}
                      type="file"
                      multiple
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => {
                        handleSelectFiles(e.target.files);
                        e.target.value = "";
                      }}
                      className="hidden"
                    />
                  </label>

                  <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-primary/40 bg-primary-soft/40 text-sm font-medium text-primary cursor-pointer hover:bg-primary-soft/70">
                    <Camera className="w-4 h-4" />
                    Capture with Camera
                    <input
                      ref={cameraInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      capture="environment"
                      onChange={(e) => {
                        handleSelectFiles(e.target.files);
                        e.target.value = "";
                      }}
                      className="hidden"
                    />
                  </label>
                </div>

                {previewItems.length > 0 && (
                  <div className="space-y-2 pt-1">
                    <div className="flex items-center justify-between text-xs text-muted px-1">
                      <span>{previewItems.length} image{previewItems.length > 1 ? "s" : ""} ready</span>
                      <button
                        type="button"
                        onClick={clearSelectedFiles}
                        disabled={busy}
                        className="inline-flex items-center gap-1 text-xs text-muted hover:text-danger"
                      >
                        <X className="w-3.5 h-3.5" />
                        Clear all
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {previewItems.map((item) => (
                        <div
                          key={item.key}
                          className="flex items-center justify-between gap-2.5 rounded-lg border border-border bg-card p-2"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <img
                              src={item.url}
                              alt={`Preview ${item.file.name}`}
                              className="w-11 h-11 rounded-md object-cover border border-border shrink-0"
                            />
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-ink truncate">{item.file.name}</p>
                              <p className="text-[11px] text-muted">
                                {(item.file.size / 1024).toFixed(1)} KB
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeSelectedFile(item.key)}
                            disabled={busy}
                            aria-label={`Remove ${item.file.name}`}
                            className="p-1 rounded text-muted hover:text-danger shrink-0"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-muted">
                  Matched Indian drugs across all photos are cross-checked against {patient.full_name}'s allergies,
                  chronic conditions, and cumulative polypharmacy load.
                </span>
                <button
                  type="submit"
                  disabled={busy || selectedFiles.length === 0}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-white text-sm font-medium hover:opacity-90 disabled:opacity-50"
                >
                  {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                  {busy
                    ? `Scanning ${selectedFiles.length} photo${selectedFiles.length > 1 ? "s" : ""}...`
                    : selectedFiles.length > 1
                    ? `Extract & Cross-Verify (${selectedFiles.length} photos)`
                    : "Extract & Cross-Check"}
                </button>
              </div>
            </form>
          )}

          {statusMessage && (
            <div className="mt-4 rounded-lg bg-safe/15 border border-safe/35 p-3 text-sm text-ink">
              {statusMessage}
            </div>
          )}

          {errorState && (
            <div
              role="alert"
              className="mt-4 rounded-lg bg-danger/15 border border-danger/35 p-3 text-sm text-danger space-y-1"
            >
              {errorState.code && (
                <span className="inline-block text-[11px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-danger/20 text-danger mr-2">
                  {errorState.code}
                </span>
              )}
              <span>{errorState.message}</span>
            </div>
          )}

          {analysis && (
            <div className="mt-5 space-y-4 border-t border-border pt-4">
              <div
                className={`rounded-lg p-4 border ${
                  analysis.conflicts.length > 0
                    ? "bg-danger/15 border-danger/35 text-ink"
                    : "bg-safe/15 border-safe/35 text-ink"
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
                        ? `${analysis.conflicts.length} Excipient Conflict(s) Flagged${
                            analysis.doctor_escalation_sent ? " — Escalated to Supervising Doctor via Telegram" : ""
                          }`
                        : "No Excipient Conflicts Detected"}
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
                      className="rounded-lg border border-danger/35 bg-surface p-3 text-sm flex items-start justify-between gap-3"
                    >
                      <div>
                        <span
                          className={`inline-block text-xs font-semibold uppercase px-2 py-0.5 rounded mr-2 ${
                            c.severity === "critical"
                              ? "bg-danger/20 text-danger"
                              : "bg-warn/20 text-warn"
                          }`}
                        >
                          {c.severity} · {c.conflict_type.replaceAll("_", " ")}
                        </span>
                        <span className="font-semibold">{c.excipient_name}</span> ({c.brand_name})
                        <p className="text-xs text-muted mt-1">{c.details}</p>
                      </div>
                      <span className="text-xs text-danger font-medium whitespace-nowrap">Doctor Notified</span>
                    </li>
                  ))}
                </ul>
              )}

              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
                  {analysis.ocr_used ? "OCR-Extracted Drugs & Formulation Breakdown" : "Extracted Formulation Breakdown"}
                </h3>
                {analysis.analyzed_medications.map((med, i) => {
                  const catalogMatch = catalogByBrand.get(med.brand_name.toLowerCase());
                  return (
                    <div key={`${med.prescription_id || med.brand_name}-${i}`} className="rounded-lg border border-border p-3 bg-surface">
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-sm">{med.brand_name}</span>
                          <span className="text-xs text-muted">
                            ({med.active_salt} · {med.strength}
                            {catalogMatch?.dosage_form ? ` · ${catalogMatch.dosage_form}` : ""} · {med.doses_per_day}
                            x/day)
                          </span>
                          {med.is_jan_aushadhi && (
                            <span className="text-xs px-2 py-0.5 rounded bg-primary/15 text-primary font-medium">
                              Jan Aushadhi
                            </span>
                          )}
                          {med.is_nti_drug && (
                            <span className="text-xs px-2 py-0.5 rounded bg-warn/15 text-warn font-medium">
                              NTI Drug
                            </span>
                          )}
                        </div>
                        {med.prescription_id && (
                          <button
                            type="button"
                            disabled={removingId === med.prescription_id}
                            onClick={() => handleRemovePrescription(med.prescription_id, med.brand_name)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-danger/35 bg-card text-xs font-medium text-danger hover:bg-danger/10 disabled:opacity-50"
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
                            className={`text-xs px-2 py-0.5 rounded-full border ${
                              CATEGORY_BADGE[exc.category] || CATEGORY_BADGE.binder
                            }`}
                          >
                            {exc.name} · {exc.mg_per_unit}mg ({exc.category})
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
        <aside className="bg-card border border-border rounded-xl p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-warn" />
            <h3 className="font-semibold text-base">Cumulative Polypharmacy Load</h3>
          </div>

          <div className="space-y-2 text-sm">
            <div className="flex justify-between gap-2">
              <span className="text-muted">Known Allergies</span>
              <span className="font-medium text-danger text-right">
                {patient.allergies.length ? patient.allergies.join(", ") : "None"}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-muted">Conditions</span>
              <span className="font-medium text-right">{patient.chronic_conditions.join(", ")}</span>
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
                <div className="h-2.5 w-full rounded-full bg-surface border border-border overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      poly.sodium_limit_exceeded ? "bg-danger" : "bg-primary"
                    }`}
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
                      <span key={a} className="px-2 py-0.5 rounded bg-danger/15 border border-danger/35 text-danger font-medium">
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
                      <span key={d} className="px-2 py-0.5 rounded bg-purple-500/15 border border-purple-500/35 text-ink font-medium">
                        {d}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="pt-2 border-t border-border space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-ink">Active Conflict Flags</span>
                  <span
                    className={`px-2 py-0.5 rounded-full font-semibold ${
                      unresolvedAlerts.length > 0 ? "bg-danger/20 text-danger" : "bg-safe/20 text-safe"
                    }`}
                  >
                    {unresolvedAlerts.length}
                  </span>
                </div>
                {unresolvedAlerts.length > 0 ? (
                  <ul className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                    {unresolvedAlerts.map((alert) => (
                      <li
                        key={alert.id}
                        className="rounded-lg border border-danger/30 bg-surface p-2.5 text-xs text-ink"
                      >
                        <div className="flex items-center gap-1.5 font-semibold">
                          <span
                            className={`uppercase text-[10px] px-1.5 py-0.5 rounded shrink-0 ${
                              alert.severity === "critical"
                                ? "bg-danger/20 text-danger"
                                : "bg-warn/20 text-warn"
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
                  <p className="text-xs text-muted">No unresolved allergy or chronic condition conflicts.</p>
                )}
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* Active Prescriptions Table */}
      <section className="bg-card border border-border rounded-xl p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h3 className="font-semibold text-base">Active Regimen & Inactive Ingredients</h3>
          <span className="text-xs text-muted">
            {(profile?.active_prescriptions || []).length} active medication(s)
          </span>
        </div>

        {statusMessage && (
          <div className="mb-3 rounded-lg bg-safe/15 border border-safe/35 p-3 text-sm text-ink">
            {statusMessage}
          </div>
        )}

        {errorState && (
          <div
            role="alert"
            className="mb-3 rounded-lg bg-danger/15 border border-danger/35 p-3 text-sm text-danger space-y-1"
          >
            {errorState.code && (
              <span className="inline-block text-[11px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-danger/20 text-danger mr-2">
                {errorState.code}
              </span>
            )}
            <span>{errorState.message}</span>
          </div>
        )}

        {(profile?.active_prescriptions || []).length === 0 ? (
          <p className="text-sm text-muted py-4 text-center border border-dashed border-border rounded-lg">
            No active medications in regimen. Add a medicine manually or scan a prescription photo above.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {(profile?.active_prescriptions || []).map((rx) => {
              const catalogMatch = catalogByBrand.get(rx.brand_name.toLowerCase());
              const isRemoving = removingId === rx.id;
              return (
                <div key={rx.id} className="rounded-lg border border-border p-3.5 bg-surface/60">
                  <div className="flex items-start justify-between gap-2 mb-1.5">
                    <div>
                      <div className="font-semibold text-sm flex flex-wrap items-center gap-1.5">
                        <span>{rx.brand_name}</span>
                        {catalogMatch?.dosage_form && (
                          <span className="text-[11px] font-normal px-1.5 py-0.5 rounded bg-card border border-border text-muted">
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
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-danger/35 bg-card text-xs font-medium text-danger hover:bg-danger/10 disabled:opacity-50 shrink-0"
                    >
                      {isRemoving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                      {isRemoving ? "Removing..." : "Remove"}
                    </button>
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
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
