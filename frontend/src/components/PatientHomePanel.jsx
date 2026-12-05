import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Camera,
  CheckCircle2,
  Clock,
  FileScan,
  HeartPulse,
  Loader2,
  Lock,
  Pill,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  Upload,
  UserCheck,
  X,
} from "lucide-react";
import { curaApi } from "../api/client";

const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
const ACCEPTED_IMAGE_EXTENSIONS = /\.(jpe?g|png|webp)$/i;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

export default function PatientHomePanel({
  patient,
  view = "overview",
  refreshKey = 0,
  onDataMutated,
}) {
  const [profile, setProfile] = useState(null);
  const [vitals, setVitals] = useState(null);
  const [nurseRequests, setNurseRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // OCR prescription scan & recommendation state
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [ocrBusy, setOcrBusy] = useState(false);
  const [ocrError, setOcrError] = useState("");
  const [ocrResult, setOcrResult] = useState(null);
  const fileInputRef = useRef(null);
  const cameraInputRef = useRef(null);

  // Patient self-vitals logger state
  const [vitalsForm, setVitalsForm] = useState({
    systolic_bp: "",
    diastolic_bp: "",
    fasting_glucose_mg_dl: "",
    spo2_percent: "",
    med_stock_days_remaining: "",
    notes: "",
  });
  const [vitalsBusy, setVitalsBusy] = useState(false);
  const [vitalsError, setVitalsError] = useState("");
  const [vitalsResult, setVitalsResult] = useState(null);

  useEffect(() => {
    if (!selectedFile) {
      setPreviewUrl("");
      return undefined;
    }
    const url = URL.createObjectURL(selectedFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [selectedFile]);

  useEffect(() => {
    setSelectedFile(null);
    setOcrResult(null);
    setOcrError("");
    setVitalsResult(null);
    setVitalsError("");
  }, [patient.id]);

  const loadData = useCallback(
    async (isActiveRef = { current: true }) => {
      setLoading(true);
      setError("");
      try {
        const results = await Promise.allSettled([
          curaApi.getExcipientProfile(patient.id),
          curaApi.getVitals(patient.id, 14),
          curaApi.listNurseRequests({ patientId: patient.id }),
        ]);
        if (!isActiveRef.current) return;
        const [profRes, vitRes, reqsRes] = results;
        if (profRes.status === "fulfilled") setProfile(profRes.value);
        if (vitRes.status === "fulfilled") setVitals(vitRes.value);
        if (reqsRes.status === "fulfilled") setNurseRequests(reqsRes.value.requests || []);
        const firstErr = results.find((r) => r.status === "rejected");
        if (firstErr) setError(firstErr.reason?.message || "Some care details could not be loaded.");
      } finally {
        if (isActiveRef.current) setLoading(false);
      }
    },
    [patient.id]
  );

  useEffect(() => {
    const isActiveRef = { current: true };
    loadData(isActiveRef);
    return () => {
      isActiveRef.current = false;
    };
  }, [loadData, refreshKey]);

  const latestVital = vitals?.logs?.[0] || null;
  const confirmedNurse = nurseRequests.find((r) => r.status === "confirmed") || null;
  const pendingNurse = nurseRequests.find((r) => r.status === "pending") || null;
  const alerts = profile?.unresolved_alerts || [];
  const activeMeds = profile?.active_prescriptions || [];

  function handleSelectFile(file) {
    setOcrError("");
    setOcrResult(null);
    if (!file) {
      setSelectedFile(null);
      return;
    }
    const typeOk =
      ACCEPTED_IMAGE_TYPES.includes((file.type || "").toLowerCase()) ||
      ACCEPTED_IMAGE_EXTENSIONS.test(file.name || "");
    if (!typeOk) {
      setOcrError("Please select a JPG, PNG, or WEBP prescription photo.");
      return;
    }
    if (file.size === 0) {
      setOcrError("Selected image file is empty.");
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setOcrError("Image exceeds the 10 MB size limit.");
      return;
    }
    setSelectedFile(file);
  }

  function clearSelectedFile() {
    setSelectedFile(null);
    setOcrError("");
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (cameraInputRef.current) cameraInputRef.current.value = "";
  }

  async function handleAdvisoryOcrScan(e) {
    e.preventDefault();
    if (!selectedFile) {
      setOcrError("Upload or capture a prescription image first.");
      return;
    }
    setOcrBusy(true);
    setOcrError("");
    try {
      const res = await curaApi.analyzeExcipientImage(patient.id, selectedFile, "caregiver", true);
      setOcrResult(res);
      clearSelectedFile();
      await loadData();
      onDataMutated?.();
    } catch (err) {
      setOcrError(err.message || "Unable to scan prescription image right now.");
    } finally {
      setOcrBusy(false);
    }
  }

  async function handleLogMyVitals(e) {
    e.preventDefault();
    setVitalsBusy(true);
    setVitalsError("");
    try {
      const res = await curaApi.logVitals(patient.id, {
        logged_by_role: "caregiver",
        logged_by_name: `${patient.full_name} (Self)`,
        systolic_bp: Number(vitalsForm.systolic_bp),
        diastolic_bp: Number(vitalsForm.diastolic_bp),
        fasting_glucose_mg_dl: Number(vitalsForm.fasting_glucose_mg_dl),
        spo2_percent: Number(vitalsForm.spo2_percent),
        med_stock_days_remaining: Number(vitalsForm.med_stock_days_remaining),
        notes: vitalsForm.notes.trim() || null,
      });
      setVitalsResult(res);
      setVitalsForm({
        systolic_bp: "",
        diastolic_bp: "",
        fasting_glucose_mg_dl: "",
        spo2_percent: "",
        med_stock_days_remaining: "",
        notes: "",
      });
      await loadData();
      onDataMutated?.();
    } catch (err) {
      setVitalsError(err.message || "Unable to save vitals reading.");
    } finally {
      setVitalsBusy(false);
    }
  }

  if (loading && !profile && !vitals) {
    return (
      <section className="bg-card border border-border rounded-3xl p-10 text-center text-base text-muted shadow-sm">
        Loading {patient.full_name}&apos;s daily care plan...
      </section>
    );
  }

  if (view === "vitals") {
    const danger = vitals?.sliding_scale_rules?.rules_json?.danger_thresholds;
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Patient Self-Vitals Logger */}
          <section className="xl:col-span-5 bg-card border border-border rounded-3xl p-6 sm:p-7 shadow-sm space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <HeartPulse className="w-6 h-6 text-primary" />
                <h2 className="text-xl font-semibold text-ink">Log My Vitals</h2>
              </div>
              <span className="text-xs px-3 py-1 rounded-full bg-tiffany-soft text-primary font-medium">
                Doctor-Checked Rules
              </span>
            </div>

            <form onSubmit={handleLogMyVitals} className="space-y-4">
              <div className="grid grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="patient-sys-bp" className="block text-xs font-medium text-muted mb-1">
                    Systolic BP (mmHg) *
                  </label>
                  <input
                    id="patient-sys-bp"
                    type="number"
                    min={50}
                    max={300}
                    required
                    value={vitalsForm.systolic_bp}
                    onChange={(e) => setVitalsForm({ ...vitalsForm, systolic_bp: e.target.value })}
                    placeholder="e.g. 124"
                    className="w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-sm text-ink"
                  />
                </div>
                <div>
                  <label htmlFor="patient-dia-bp" className="block text-xs font-medium text-muted mb-1">
                    Diastolic BP (mmHg) *
                  </label>
                  <input
                    id="patient-dia-bp"
                    type="number"
                    min={30}
                    max={200}
                    required
                    value={vitalsForm.diastolic_bp}
                    onChange={(e) => setVitalsForm({ ...vitalsForm, diastolic_bp: e.target.value })}
                    placeholder="e.g. 80"
                    className="w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-sm text-ink"
                  />
                </div>
                <div>
                  <label htmlFor="patient-glucose" className="block text-xs font-medium text-muted mb-1">
                    Fasting Sugar (mg/dL) *
                  </label>
                  <input
                    id="patient-glucose"
                    type="number"
                    min={20}
                    max={700}
                    required
                    value={vitalsForm.fasting_glucose_mg_dl}
                    onChange={(e) =>
                      setVitalsForm({ ...vitalsForm, fasting_glucose_mg_dl: e.target.value })
                    }
                    placeholder="e.g. 112"
                    className="w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-sm text-ink"
                  />
                </div>
                <div>
                  <label htmlFor="patient-spo2" className="block text-xs font-medium text-muted mb-1">
                    Oxygen / SpO2 (%) *
                  </label>
                  <input
                    id="patient-spo2"
                    type="number"
                    min={50}
                    max={100}
                    required
                    value={vitalsForm.spo2_percent}
                    onChange={(e) => setVitalsForm({ ...vitalsForm, spo2_percent: e.target.value })}
                    placeholder="e.g. 98"
                    className="w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-sm text-ink"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="patient-stock-days" className="block text-xs font-medium text-muted mb-1">
                    Medicine Stock Left (Days) *
                  </label>
                  <input
                    id="patient-stock-days"
                    type="number"
                    min={0}
                    max={365}
                    required
                    value={vitalsForm.med_stock_days_remaining}
                    onChange={(e) =>
                      setVitalsForm({ ...vitalsForm, med_stock_days_remaining: e.target.value })
                    }
                    placeholder="e.g. 10"
                    className="w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-sm text-ink"
                  />
                </div>
                <div>
                  <label htmlFor="patient-vitals-notes" className="block text-xs font-medium text-muted mb-1">
                    How you feel / Notes (optional)
                  </label>
                  <input
                    id="patient-vitals-notes"
                    type="text"
                    value={vitalsForm.notes}
                    onChange={(e) => setVitalsForm({ ...vitalsForm, notes: e.target.value })}
                    placeholder="e.g. Checked after 5 min rest"
                    className="w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-sm text-ink"
                  />
                </div>
              </div>

              {vitalsError && (
                <div className="rounded-xl border border-burnt/35 bg-burnt-soft px-4 py-2.5 text-sm text-burnt font-medium">
                  {vitalsError}
                </div>
              )}

              <button
                type="submit"
                disabled={vitalsBusy}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-primary text-white px-5 py-3 text-sm font-semibold hover:opacity-95 disabled:opacity-50 transition-opacity"
              >
                {vitalsBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                {vitalsBusy ? "Checking & Saving..." : "Save My Vitals Reading"}
              </button>
            </form>

            {vitalsResult && (
              <div
                className={`rounded-2xl p-4 border text-sm space-y-1.5 ${
                  vitalsResult.dosage_locked
                    ? "bg-red-50 border-red-300 text-red-900"
                    : vitalsResult.vitals_log?.evaluation_status === "adjust_per_scale"
                    ? "bg-amber-50 border-amber-300 text-amber-900"
                    : "bg-emerald-50 border-emerald-200 text-emerald-900"
                }`}
              >
                <div className="font-semibold flex items-center gap-2">
                  {vitalsResult.dosage_locked ? (
                    <Lock className="w-4 h-4 text-danger shrink-0" />
                  ) : (
                    <ShieldCheck className="w-4 h-4 text-safe shrink-0" />
                  )}
                  <span>
                    {vitalsResult.dosage_locked
                      ? "Safety Alert — Doctor & Caregiver Notified"
                      : "Reading Saved & Checked"}
                  </span>
                </div>
                <p className="text-xs sm:text-sm opacity-90">
                  {vitalsResult.vitals_log?.dosage_instruction}
                </p>
              </div>
            )}
          </section>

          {/* Doctor Safe Ranges + Vitals History */}
          <section className="xl:col-span-7 bg-card border border-border rounded-3xl p-6 sm:p-7 shadow-sm space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Activity className="w-6 h-6 text-primary" />
                <h2 className="text-xl font-semibold text-ink">My Recent Readings</h2>
              </div>
              <span className="text-sm text-muted">
                Supervised by <strong className="text-ink">{patient.doctor_name}</strong>
              </span>
            </div>

            {danger && (
              <div className="rounded-2xl bg-tiffany-soft/60 border border-tiffany/50 p-5 text-sm text-ink space-y-1.5">
                <p className="font-semibold text-base">Doctor&apos;s Safe Home Ranges</p>
                <p className="text-muted">
                  Blood Pressure: below {danger.max_systolic_bp}/{danger.max_diastolic_bp} mmHg · Fasting Sugar:{" "}
                  {danger.min_fasting_glucose}–{danger.max_fasting_glucose} mg/dL · Oxygen (SpO2):{" "}
                  {danger.min_spo2_percent}% or higher.
                </p>
              </div>
            )}

            {error && <div className="text-sm text-danger">{error}</div>}

            {(vitals?.logs || []).length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border bg-surface/50 p-8 text-center text-sm text-muted">
                No readings logged yet. Use the form on the left to record your first blood pressure, sugar, and SpO2 check.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm sm:text-base text-left border-collapse">
                  <thead>
                    <tr className="border-b border-border text-xs sm:text-sm text-muted uppercase">
                      <th className="py-3 pr-4">Date</th>
                      <th className="py-3 pr-4">Blood Pressure</th>
                      <th className="py-3 pr-4">Fasting Sugar</th>
                      <th className="py-3 pr-4">SpO2</th>
                      <th className="py-3">Doctor Guidance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(vitals?.logs || []).slice(0, 12).map((log) => (
                      <tr key={log.id} className="border-b border-border/60 last:border-0">
                        <td className="py-3 pr-4 text-xs sm:text-sm text-muted whitespace-nowrap">
                          {new Date(log.recorded_at).toLocaleDateString()}
                        </td>
                        <td className="py-3 pr-4 font-semibold text-ink">
                          {log.systolic_bp}/{log.diastolic_bp} mmHg
                        </td>
                        <td className="py-3 pr-4">{log.fasting_glucose_mg_dl} mg/dL</td>
                        <td className="py-3 pr-4">{log.spo2_percent}%</td>
                        <td className="py-3 text-xs sm:text-sm text-muted">{log.dosage_instruction}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-7">
      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-danger">{error}</div>
      )}

      {/* Patient Calm Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 lg:gap-6">
        <div className="bg-card border border-border rounded-3xl p-6 sm:p-7 shadow-sm space-y-3">
          <div className="flex items-center gap-2 text-sm font-medium text-muted">
            <HeartPulse className="w-5 h-5 text-primary" />
            Latest Vitals Check
          </div>
          {latestVital ? (
            <>
              <div className="text-3xl sm:text-4xl font-bold text-ink">
                {latestVital.systolic_bp}/{latestVital.diastolic_bp}{" "}
                <span className="text-sm font-normal text-muted">mmHg</span>
              </div>
              <div className="text-sm text-muted">
                Sugar: <strong className="text-ink">{latestVital.fasting_glucose_mg_dl} mg/dL</strong> · SpO2:{" "}
                <strong className="text-ink">{latestVital.spo2_percent}%</strong>
              </div>
              <p className="text-sm text-primary pt-1">{latestVital.dosage_instruction}</p>
            </>
          ) : (
            <p className="text-base text-muted pt-1">No vitals logged yet.</p>
          )}
        </div>

        <div className="bg-card border border-border rounded-3xl p-6 sm:p-7 shadow-sm space-y-3">
          <div className="flex items-center gap-2 text-sm font-medium text-muted">
            <Pill className="w-5 h-5 text-primary" />
            Daily Medicines
          </div>
          <div className="text-3xl sm:text-4xl font-bold text-ink">
            {activeMeds.length} <span className="text-sm font-normal text-muted">active</span>
          </div>
          <div className="text-sm text-muted">
            Known allergies:{" "}
            <strong className="text-danger">
              {patient.allergies.length ? patient.allergies.join(", ") : "None"}
            </strong>
          </div>
          {alerts.length > 0 ? (
            <p className="text-sm text-danger font-medium pt-1">
              {alerts.length} ingredient note(s) sent to {patient.doctor_name}. Do not alter doses on your own.
            </p>
          ) : (
            <p className="text-sm text-safe font-medium pt-1">All listed medicines cleared for your profile.</p>
          )}
        </div>

        <div className="bg-card border border-border rounded-3xl p-6 sm:p-7 shadow-sm space-y-3">
          <div className="flex items-center gap-2 text-sm font-medium text-muted">
            <Stethoscope className="w-5 h-5 text-primary" />
            My Care Team
          </div>
          <div className="text-sm space-y-1.5 text-muted">
            <div>
              Doctor: <strong className="text-ink">{patient.doctor_name}</strong>
            </div>
            <div>
              Caregiver: <strong className="text-ink">{patient.caregiver_name}</strong>
            </div>
          </div>
          {confirmedNurse ? (
            <div className="mt-2 rounded-2xl bg-emerald-50 border border-emerald-200 p-3 text-sm text-emerald-900">
              <div className="font-semibold flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-safe" />
                {confirmedNurse.nurse_name}
              </div>
              <div className="opacity-85 text-xs sm:text-sm">
                {confirmedNurse.clinic_name} · {confirmedNurse.shift_type}
              </div>
            </div>
          ) : pendingNurse ? (
            <div className="mt-2 rounded-2xl bg-amber-50 border border-amber-200 p-3 text-sm text-amber-900">
              <div className="font-semibold flex items-center gap-1.5">
                <Clock className="w-4 h-4" />
                Nurse Request Pending
              </div>
              <div className="opacity-85 text-xs sm:text-sm">
                {pendingNurse.nurse_name} ({pendingNurse.clinic_name})
              </div>
            </div>
          ) : (
            <div className="mt-2 rounded-2xl bg-surface border border-border p-3 text-sm text-muted flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-primary shrink-0" />
              {patient.nurse_assisted_mode ? "Visiting Nurse care active" : "Caregiver-Led home care"}
            </div>
          )}
        </div>
      </div>

      {/* 1. Compact Full-Width Prescription OCR Scanner & Results */}
      <section className="bg-card border border-border rounded-3xl p-5 sm:p-6 shadow-sm space-y-4">
        <form
          onSubmit={handleAdvisoryOcrScan}
          className="flex flex-col lg:flex-row lg:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-tiffany-soft text-primary flex items-center justify-center shrink-0">
              <FileScan className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg sm:text-xl font-semibold text-ink">
                  Prescription Check &amp; Medicine Guide
                </h2>
                <span className="inline-flex items-center rounded-full border border-burnt/30 bg-burnt-soft px-2.5 py-0.5 text-[11px] font-semibold text-burnt">
                  Consult {patient.doctor_name} Before Use
                </span>
              </div>
              <p className="text-xs sm:text-sm text-muted mt-0.5">
                Upload or capture a prescription photo (JPG, PNG, WEBP) to inspect recommended
                medicines &amp; inactive ingredients against your profile and update your schedule.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <label className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-border bg-surface text-sm font-medium text-ink cursor-pointer hover:border-tiffany transition-colors">
              <Upload className="w-4 h-4 text-primary" />
              Choose Photo
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => handleSelectFile(e.target.files?.[0] || null)}
                className="hidden"
              />
            </label>

            <label className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-primary/35 bg-primary-soft/50 text-sm font-medium text-primary cursor-pointer hover:bg-primary-soft transition-colors">
              <Camera className="w-4 h-4" />
              Camera
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                capture="environment"
                onChange={(e) => handleSelectFile(e.target.files?.[0] || null)}
                className="hidden"
              />
            </label>

            <button
              type="submit"
              disabled={ocrBusy || !selectedFile}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary text-white text-sm font-semibold hover:opacity-95 disabled:opacity-45 transition-opacity"
            >
              {ocrBusy && <Loader2 className="w-4 h-4 animate-spin" />}
              {ocrBusy ? "Analyzing..." : "Analyze Prescription"}
            </button>
          </div>
        </form>

        {selectedFile && (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-surface/65 px-4 py-2.5">
            <div className="flex items-center gap-3 min-w-0">
              {previewUrl && (
                <img
                  src={previewUrl}
                  alt="Prescription preview"
                  className="w-10 h-10 rounded-lg object-cover border border-border shrink-0"
                />
              )}
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ink truncate">{selectedFile.name}</p>
                <p className="text-xs text-muted">
                  {(selectedFile.size / 1024).toFixed(1)} KB · Click &ldquo;Analyze Prescription&rdquo; to scan
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={clearSelectedFile}
              disabled={ocrBusy}
              aria-label="Clear selected prescription image"
              className="inline-flex items-center gap-1 text-xs text-muted hover:text-danger px-2.5 py-1 rounded-lg"
            >
              <X className="w-3.5 h-3.5" />
              Remove
            </button>
          </div>
        )}

        {ocrError && (
          <div className="rounded-xl border border-burnt/35 bg-burnt-soft px-4 py-3 text-sm text-burnt font-medium">
            {ocrError}
          </div>
        )}

        {ocrResult && (
          <div className="space-y-4 pt-3 border-t border-border">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-burnt/30 bg-burnt-soft/65 px-4 py-3 text-sm text-ink">
              <div className="flex items-start gap-2.5 min-w-0">
                <AlertTriangle className="w-4 h-4 text-burnt shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-burnt">
                    Consult {patient.doctor_name} Once Before Actually Using Any Listed Medicine.
                  </span>{" "}
                  <span className="text-xs sm:text-sm text-ink/85">{ocrResult.clinical_notice}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOcrResult(null)}
                className="text-xs font-medium text-muted hover:text-ink px-2.5 py-1 rounded-full border border-border bg-card shrink-0"
              >
                Dismiss
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {(ocrResult.analyzed_medications || []).map((med, idx) => {
                const medConflicts = (ocrResult.conflicts || []).filter(
                  (c) => c.brand_name === med.brand_name
                );
                const hasWarning = medConflicts.length > 0;
                return (
                  <div
                    key={`${med.brand_name}-${idx}`}
                    className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 ${
                      hasWarning
                        ? "border-burnt/45 bg-burnt-soft/30"
                        : "border-tiffany/60 bg-surface/60"
                    }`}
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-semibold text-base text-ink">{med.brand_name}</div>
                          <div className="text-xs sm:text-sm text-muted">
                            {med.active_salt} ({med.strength})
                          </div>
                        </div>
                        <span
                          className={`text-[11px] font-semibold px-2.5 py-1 rounded-full shrink-0 ${
                            hasWarning
                              ? "bg-burnt text-white"
                              : "bg-tiffany-soft text-primary border border-tiffany/50"
                          }`}
                        >
                          {hasWarning ? "Consult Doctor First" : "Suited · Consult First"}
                        </span>
                      </div>

                      {hasWarning ? (
                        <ul className="space-y-1 text-xs text-burnt">
                          {medConflicts.map((c) => (
                            <li key={c.id} className="leading-snug">
                              • <strong>{c.excipient_name}:</strong> {c.details}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-xs text-safe font-medium">
                          No documented allergy or condition conflicts — confirm once with{" "}
                          {patient.doctor_name} before starting.
                        </p>
                      )}
                    </div>

                    {med.excipients?.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-2 border-t border-border/50">
                        {med.excipients.map((exc) => (
                          <span
                            key={exc.name}
                            className="text-[11px] px-2 py-0.5 rounded-full border border-border bg-card text-muted"
                          >
                            {exc.name}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* 2. Balanced Full-Width Active Read-Only Medicines Grid */}
      <section className="bg-card border border-border rounded-3xl p-6 sm:p-7 shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold text-ink">My Current Medicines</h2>
            <p className="text-sm text-muted mt-0.5">
              Your active schedule synced across your care team — read-only safety view.
            </p>
          </div>
          {alerts.length > 0 && (
            <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-red-50 border border-red-200 text-xs sm:text-sm font-medium text-danger">
              <ShieldAlert className="w-4 h-4" />
              Doctor reviewing {alerts.length} ingredient flag(s)
            </span>
          )}
        </div>

        {activeMeds.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-surface/50 p-8 text-sm sm:text-base text-muted text-center">
            No active medicines in your daily schedule yet. Upload a prescription above or ask your caregiver to add medicines.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {activeMeds.map((rx) => {
              const medAlerts = alerts.filter((a) => a.brand_name === rx.brand_name);
              const flagged = medAlerts.length > 0;
              return (
                <div
                  key={rx.id}
                  className={`rounded-2xl border p-5 flex flex-col justify-between gap-3 ${
                    flagged
                      ? "border-burnt/40 bg-burnt-soft/20"
                      : "border-border bg-surface/60"
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-lg text-ink">{rx.brand_name}</span>
                      <span className="text-xs px-3 py-1 rounded-full bg-tiffany-soft text-ink font-medium shrink-0">
                        {rx.doses_per_day}x daily
                      </span>
                    </div>
                    <div className="text-sm text-muted">
                      Active ingredient: <strong className="text-ink">{rx.active_salt}</strong> ({rx.strength})
                    </div>
                  </div>

                  <div className="pt-2.5 border-t border-border/60 flex items-center justify-between gap-2 text-xs">
                    {flagged ? (
                      <span className="inline-flex items-center gap-1.5 text-burnt font-semibold">
                        <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                        Consult Dr. · {medAlerts[0].excipient_name}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-safe font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        Profile Cleared
                      </span>
                    )}
                    <span className="text-[11px] text-muted capitalize">{rx.source || "schedule"}</span>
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
