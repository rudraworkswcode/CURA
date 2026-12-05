import React, { useEffect, useState } from "react";
import { Activity, Lock, ShieldCheck, TrendingUp, Unlock } from "lucide-react";
import { curaApi } from "../api/client";

export default function VitalsDriftPanel({
  patient,
  actorRole,
  userRole = "caregiver",
  actorName,
  refreshKey = 0,
  onDataMutated,
}) {
  const effectiveUserRole = userRole || actorRole;
  const isNurseView = effectiveUserRole === "nurse";
  const [logRole, setLogRole] = useState(isNurseView ? "nurse" : "caregiver");
  const [data, setData] = useState(null);
  const [form, setForm] = useState({
    systolic_bp: "",
    diastolic_bp: "",
    fasting_glucose_mg_dl: "",
    spo2_percent: "",
    med_stock_days_remaining: "",
    notes: "",
  });
  const [lastResult, setLastResult] = useState(null);
  const [driftResult, setDriftResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [driftBusy, setDriftBusy] = useState(false);
  const [error, setError] = useState("");

  async function loadVitals() {
    try {
      const res = await curaApi.getVitals(patient.id, 14);
      setData(res);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    setLogRole(actorRole === "nurse" ? "nurse" : "caregiver");
  }, [actorRole]);

  useEffect(() => {
    if (!patient.nurse_assisted_mode && effectiveUserRole !== "nurse" && logRole === "nurse") {
      setLogRole("caregiver");
    }
  }, [patient.id, patient.nurse_assisted_mode, effectiveUserRole, logRole]);

  useEffect(() => {
    setLastResult(null);
    setDriftResult(null);
    setError("");
    loadVitals();
  }, [patient.id]);

  useEffect(() => {
    if (refreshKey > 0) {
      loadVitals();
    }
  }, [refreshKey]);

  async function handleLogSubmit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const resolvedName =
        logRole === "nurse"
          ? effectiveUserRole === "nurse" && actorName
            ? actorName
            : "Nurse Kavita Rao"
          : patient.caregiver_name;
      const res = await curaApi.logVitals(patient.id, {
        logged_by_role: logRole,
        logged_by_name: resolvedName,
        systolic_bp: Number(form.systolic_bp),
        diastolic_bp: Number(form.diastolic_bp),
        fasting_glucose_mg_dl: Number(form.fasting_glucose_mg_dl),
        spo2_percent: Number(form.spo2_percent),
        med_stock_days_remaining: Number(form.med_stock_days_remaining),
        notes: form.notes || null,
      });
      setLastResult(res);
      await loadVitals();
      onDataMutated();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleDoctorUnlock() {
    if (!data?.sliding_scale_rules) return;
    setBusy(true);
    setError("");
    try {
      await curaApi.updateSlidingScale(patient.id, {
        approved_by_doctor: patient.doctor_name,
        unlock_dosage: true,
        rules_json: data.sliding_scale_rules.rules_json,
      });
      await loadVitals();
      onDataMutated();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleDriftCheck() {
    setDriftBusy(true);
    setError("");
    try {
      const res = await curaApi.evaluateDrift(patient.id, 10);
      setDriftResult(res);
      onDataMutated();
    } catch (err) {
      setError(err.message);
    } finally {
      setDriftBusy(false);
    }
  }

  const danger = data?.sliding_scale_rules?.rules_json?.danger_thresholds;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Vitals Logger */}
        <section className="lg:col-span-2 bg-card border-2 border-[#BE5103]/20 rounded-2xl p-5 sm:p-6 shadow-sm space-y-5">
          <div className="flex items-center gap-2.5">
            <Activity className="w-5 h-5 text-[#BE5103]" />
            <h2 className="text-xl font-bold">
              {isNurseView ? "Clinical Vitals" : "Home Vitals"}
            </h2>
          </div>

          <form onSubmit={handleLogSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-semibold text-ink mb-1.5">Systolic BP</label>
                <input
                  type="number"
                  value={form.systolic_bp}
                  onChange={(e) => setForm({ ...form, systolic_bp: e.target.value })}
                  placeholder="mmHg"
                  className="cura-input"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-ink mb-1.5">Diastolic BP</label>
                <input
                  type="number"
                  value={form.diastolic_bp}
                  onChange={(e) => setForm({ ...form, diastolic_bp: e.target.value })}
                  placeholder="mmHg"
                  className="cura-input"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-ink mb-1.5">Fasting Glucose</label>
                <input
                  type="number"
                  value={form.fasting_glucose_mg_dl}
                  onChange={(e) => setForm({ ...form, fasting_glucose_mg_dl: e.target.value })}
                  placeholder="mg/dL"
                  className="cura-input"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-ink mb-1.5">SpO2 (%)</label>
                <input
                  type="number"
                  value={form.spo2_percent}
                  onChange={(e) => setForm({ ...form, spo2_percent: e.target.value })}
                  placeholder="%"
                  className="cura-input"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-ink mb-1.5">Stock (Days)</label>
                <input
                  type="number"
                  value={form.med_stock_days_remaining}
                  onChange={(e) => setForm({ ...form, med_stock_days_remaining: e.target.value })}
                  placeholder="days"
                  className="cura-input"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-ink mb-1.5">Care Notes (optional)</label>
                <input
                  type="text"
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Optional note"
                  className="cura-input"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div>
                {isNurseView && (
                  <button
                    type="button"
                    onClick={() =>
                      setForm({
                        systolic_bp: 186,
                        diastolic_bp: 114,
                        fasting_glucose_mg_dl: 215,
                        spo2_percent: 96,
                        med_stock_days_remaining: 2,
                        notes: "Danger breach + low stock",
                      })
                    }
                    className="cura-btn-danger"
                  >
                    Prefill Danger Breach
                  </button>
                )}
              </div>

              <button
                type="submit"
                disabled={busy}
                className="cura-btn-primary w-full sm:w-auto min-h-[50px] px-7 text-base"
              >
                {busy ? "Evaluating..." : isNurseView ? "Log Clinical Round Vitals" : "Log Home Vitals"}
              </button>
            </div>
          </form>

          {error && (
            <div className="rounded-xl bg-red-50 border-2 border-red-300 p-3.5 text-sm font-semibold text-danger">
              {error}
            </div>
          )}

          {lastResult && (
            <div
              className={`rounded-xl p-4 border-2 text-sm space-y-1.5 ${
                lastResult.dosage_locked
                  ? "bg-red-50 border-red-300 text-red-900"
                  : "bg-emerald-50 border-emerald-300 text-emerald-900"
              }`}
            >
              <div className="flex items-center gap-2 font-bold">
                {lastResult.dosage_locked ? <Lock className="w-4 h-4" /> : <ShieldCheck className="w-4 h-4" />}
                <span>{lastResult.vitals_log.matched_rule_label}</span>
              </div>
              <p>{lastResult.vitals_log.dosage_instruction}</p>
              {lastResult.alerts_dispatched.length > 0 && (
                <p className="text-xs font-bold">
                  Telegram alerts sent: {lastResult.alerts_dispatched.map((a) => a.recipient_role).join(", ")}.
                </p>
              )}
            </div>
          )}
        </section>

        {/* Guardrails & Drift */}
        <aside className="space-y-4">
          <div className="bg-card border-2 border-[#BE5103]/20 rounded-2xl p-5 shadow-sm space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-bold text-base">Danger Limits</h3>
              <span className="text-xs font-semibold text-[#9A3F02] bg-[#FFF0E4] px-2.5 py-1 rounded-lg">
                {data?.sliding_scale_rules?.approved_by_doctor}
              </span>
            </div>
            {danger && (
              <div className="text-sm space-y-1.5 text-ink bg-surface rounded-xl p-3.5 border border-border font-medium">
                <div>
                  BP: ≥ {danger.max_systolic_bp}/{danger.max_diastolic_bp} or ≤ {danger.min_systolic_bp}
                </div>
                <div>
                  Glucose: ≤ {danger.min_fasting_glucose} or ≥ {danger.max_fasting_glucose} mg/dL
                </div>
                <div>SpO2: &lt; {danger.min_spo2_percent}%</div>
              </div>
            )}
            {data?.dosage_locked && (
              <button
                type="button"
                onClick={handleDoctorUnlock}
                disabled={busy}
                className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-4 py-3 rounded-xl bg-[#B91C1C] hover:bg-red-800 text-white text-sm font-bold shadow-md transition-all active:scale-[0.98]"
              >
                <Unlock className="w-4 h-4" />
                Doctor Override: Clear Dosage Lock
              </button>
            )}
          </div>

          {isNurseView && (
            <div className="bg-card border-2 border-[#BE5103]/20 rounded-2xl p-5 shadow-sm space-y-3.5">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-[#BE5103]" />
                <h3 className="font-bold text-base">10-Day Upward Drift</h3>
              </div>
              <button
                type="button"
                onClick={handleDriftCheck}
                disabled={driftBusy}
                className="cura-btn-primary w-full min-h-[48px]"
              >
                {driftBusy ? "Analyzing..." : "Analyze 10-Day Drift"}
              </button>
              {driftResult && (
                <div
                  className={`rounded-xl p-3.5 text-xs border-2 space-y-1 ${
                    driftResult.upward_drift_detected
                      ? "bg-[#FFF0E4] border-[#BE5103]/45 text-ink"
                      : "bg-emerald-50 border-emerald-300 text-emerald-900"
                  }`}
                >
                  <p className="font-bold text-sm">{driftResult.status.replaceAll("_", " ").toUpperCase()}</p>
                  <p>{driftResult.summary}</p>
                  {driftResult.metrics && (
                    <p className="font-semibold opacity-90">
                      BP: {driftResult.metrics.systolic_bp_slope_per_day}/day · Glucose:{" "}
                      {driftResult.metrics.fasting_glucose_slope_per_day}/day · Anomalies:{" "}
                      {driftResult.metrics.anomaly_count_recent_3}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </aside>
      </div>

      {/* Vitals History Table */}
      <section className="bg-card border-2 border-[#BE5103]/20 rounded-2xl p-5 sm:p-6 shadow-sm overflow-x-auto">
        <h3 className="font-bold text-lg mb-4">Recent Vitals Log</h3>
        <table className="w-full text-sm text-left border-collapse">
          <thead>
            <tr className="border-b-2 border-[#BE5103]/20 text-xs text-muted uppercase">
              <th className="py-2.5 pr-3">Date</th>
              <th className="py-2.5 pr-3">Logged By</th>
              <th className="py-2.5 pr-3">BP</th>
              <th className="py-2.5 pr-3">Glucose</th>
              <th className="py-2.5 pr-3">SpO2</th>
              <th className="py-2.5 pr-3">Stock</th>
              <th className="py-2.5">Rule</th>
            </tr>
          </thead>
          <tbody>
            {(data?.logs || []).length === 0 ? (
              <tr>
                <td colSpan={7} className="py-6 text-center text-muted">
                  No vitals logged yet.
                </td>
              </tr>
            ) : (
              (data?.logs || []).map((log) => (
                <tr key={log.id} className="border-b border-border/70 last:border-0">
                  <td className="py-3 pr-3 text-xs text-muted whitespace-nowrap">
                    {new Date(log.recorded_at).toLocaleDateString()}
                  </td>
                  <td className="py-3 pr-3 text-xs capitalize">
                    {log.logged_by_name} ({log.logged_by_role})
                  </td>
                  <td className="py-3 pr-3 font-bold">
                    {log.systolic_bp}/{log.diastolic_bp}
                  </td>
                  <td className="py-3 pr-3">{log.fasting_glucose_mg_dl} mg/dL</td>
                  <td className="py-3 pr-3">{log.spo2_percent}%</td>
                  <td className="py-3 pr-3">{log.med_stock_days_remaining}d</td>
                  <td className="py-3 text-xs">
                    <span
                      className={`px-2.5 py-1 rounded-lg font-semibold ${
                        log.evaluation_status === "danger_locked"
                          ? "bg-red-100 text-red-900"
                          : log.evaluation_status === "adjust_per_scale"
                          ? "bg-[#FFF0E4] text-[#9A3F02]"
                          : "bg-emerald-100 text-emerald-900"
                      }`}
                    >
                      {log.matched_rule_label}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}
