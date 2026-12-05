import React, { useEffect, useState } from "react";
import { Activity, Lock, ShieldCheck, TrendingUp, Unlock } from "lucide-react";
import { curaApi } from "../api/client";

export default function VitalsDriftPanel({ patient, actorRole, userRole, actorName, onDataMutated }) {
  const effectiveUserRole = userRole || actorRole;
  const [logRole, setLogRole] = useState(actorRole === "nurse" ? "nurse" : "caregiver");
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
        {/* Shared Vitals Logger */}
        <section className="lg:col-span-2 bg-card border border-border rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <Activity className="w-5 h-5 text-primary" />
              <h2 className="text-lg font-semibold">Shared Vitals & Stock Logger</h2>
            </div>
            <span className="text-xs px-2.5 py-1 rounded-full bg-primary-soft text-primary font-medium">
              Deterministic Rules · Zero LLM Math
            </span>
          </div>

          <form onSubmit={handleLogSubmit} className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div>
                <label className="block text-xs font-medium text-muted mb-1">Systolic BP</label>
                <input
                  type="number"
                  value={form.systolic_bp}
                  onChange={(e) => setForm({ ...form, systolic_bp: e.target.value })}
                  placeholder="mmHg"
                  className="w-full rounded-lg border border-border px-2.5 py-2 text-sm"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted mb-1">Diastolic BP</label>
                <input
                  type="number"
                  value={form.diastolic_bp}
                  onChange={(e) => setForm({ ...form, diastolic_bp: e.target.value })}
                  placeholder="mmHg"
                  className="w-full rounded-lg border border-border px-2.5 py-2 text-sm"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted mb-1">Fasting Glucose</label>
                <input
                  type="number"
                  value={form.fasting_glucose_mg_dl}
                  onChange={(e) => setForm({ ...form, fasting_glucose_mg_dl: e.target.value })}
                  placeholder="mg/dL"
                  className="w-full rounded-lg border border-border px-2.5 py-2 text-sm"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted mb-1">SpO2 (%)</label>
                <input
                  type="number"
                  value={form.spo2_percent}
                  onChange={(e) => setForm({ ...form, spo2_percent: e.target.value })}
                  placeholder="%"
                  className="w-full rounded-lg border border-border px-2.5 py-2 text-sm"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted mb-1">Stock (Days)</label>
                <input
                  type="number"
                  value={form.med_stock_days_remaining}
                  onChange={(e) => setForm({ ...form, med_stock_days_remaining: e.target.value })}
                  placeholder="days"
                  className="w-full rounded-lg border border-border px-2.5 py-2 text-sm"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-muted mb-1">Care Notes (optional)</label>
              <input
                type="text"
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="e.g. Taken seated after 5-minute rest"
                className="w-full rounded-lg border border-border px-3 py-2 text-sm"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() =>
                    setForm({
                      systolic_bp: 186,
                      diastolic_bp: 114,
                      fasting_glucose_mg_dl: 215,
                      spo2_percent: 96,
                      med_stock_days_remaining: 2,
                      notes: "Demo danger breach + low stock",
                    })
                  }
                  className="px-2.5 py-1.5 rounded-lg border border-red-200 bg-red-50 text-danger hover:bg-red-100"
                >
                  Prefill Danger Breach + Low Stock
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {effectiveUserRole !== "patient" && (
                  <div
                    className="inline-flex rounded-lg border border-border bg-surface p-0.5 text-xs"
                    role="group"
                    aria-label="Log vitals actor role"
                  >
                    <button
                      type="button"
                      onClick={() => setLogRole("caregiver")}
                      className={`px-2.5 py-1.5 rounded-md font-medium transition-colors ${
                        logRole === "caregiver"
                          ? "bg-card text-ink shadow-sm"
                          : "text-muted hover:text-ink"
                      }`}
                    >
                      Caregiver
                    </button>
                    <button
                      type="button"
                      disabled={!patient.nurse_assisted_mode}
                      title={
                        patient.nurse_assisted_mode
                          ? "Log vitals as Visiting Nurse"
                          : "Enable Nurse-Assisted Mode to log vitals as Nurse"
                      }
                      onClick={() => setLogRole("nurse")}
                      className={`px-2.5 py-1.5 rounded-md font-medium transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                        logRole === "nurse"
                          ? "bg-card text-ink shadow-sm"
                          : "text-muted hover:text-ink"
                      }`}
                    >
                      Visiting Nurse
                    </button>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-lg bg-primary text-white text-sm font-medium hover:opacity-90 disabled:opacity-50"
                >
                  {busy
                    ? "Evaluating..."
                    : `Log Vitals as ${logRole === "nurse" ? "Nurse" : "Caregiver"}`}
                </button>
              </div>
            </div>
          </form>

          {error && (
            <div className="mt-4 rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-danger">
              {error}
            </div>
          )}

          {lastResult && (
            <div
              className={`mt-4 rounded-lg p-4 border text-sm space-y-2 ${
                lastResult.dosage_locked
                  ? "bg-red-50 border-red-300 text-red-900"
                  : "bg-emerald-50 border-emerald-200 text-emerald-900"
              }`}
            >
              <div className="flex items-center gap-2 font-semibold">
                {lastResult.dosage_locked ? <Lock className="w-4 h-4" /> : <ShieldCheck className="w-4 h-4" />}
                <span>{lastResult.vitals_log.matched_rule_label}</span>
              </div>
              <p>{lastResult.vitals_log.dosage_instruction}</p>
              {lastResult.alerts_dispatched.length > 0 && (
                <p className="text-xs font-medium">
                  Instant Telegram danger alerts sent to:{" "}
                  {lastResult.alerts_dispatched.map((a) => a.recipient_role).join(" & ")}.
                </p>
              )}
              {lastResult.auto_refill_dispatch?.triggered && (
                <p className="text-xs font-medium text-teal-900 bg-teal-50 border border-teal-200 rounded p-2">
                  Low stock detected: Verified volunteer{" "}
                  <strong>{lastResult.auto_refill_dispatch.volunteer_name}</strong> (
                  {lastResult.auto_refill_dispatch.distance_km} km) dispatched to{" "}
                  {lastResult.auto_refill_dispatch.kendra_name} via Telegram.
                </p>
              )}
            </div>
          )}
        </section>

        {/* Doctor-Pre-Approved Rules & Drift Trigger */}
        <aside className="space-y-4">
          <div className="bg-card border border-border rounded-xl p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-sm">Doctor-Approved Guardrails</h3>
              <span className="text-xs text-muted">{data?.sliding_scale_rules?.approved_by_doctor}</span>
            </div>
            {danger && (
              <div className="text-xs space-y-1 text-muted bg-surface rounded-lg p-3 border border-border">
                <div>Danger BP: ≥ {danger.max_systolic_bp}/{danger.max_diastolic_bp} or ≤ {danger.min_systolic_bp} sys</div>
                <div>Danger Glucose: ≤ {danger.min_fasting_glucose} or ≥ {danger.max_fasting_glucose} mg/dL</div>
                <div>Danger SpO2: &lt; {danger.min_spo2_percent}%</div>
              </div>
            )}
            {data?.dosage_locked && (
              <button
                type="button"
                onClick={handleDoctorUnlock}
                disabled={busy}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-danger text-white text-xs font-semibold hover:opacity-90"
              >
                <Unlock className="w-3.5 h-3.5" />
                Doctor Override: Clear Dosage Lock
              </button>
            )}
          </div>

          <div className="bg-card border border-border rounded-xl p-5 shadow-sm space-y-3">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-primary" />
              <h3 className="font-semibold text-sm">10-Day Upward Drift (IsolationForest)</h3>
            </div>
            <p className="text-xs text-muted">
              Runs Scikit-learn IsolationForest + upward trend check across trailing vitals and queues async doctor review via Telegram.
            </p>
            <button
              type="button"
              onClick={handleDriftCheck}
              disabled={driftBusy}
              className="w-full px-3 py-2 rounded-lg border border-primary text-primary text-sm font-medium hover:bg-primary-soft disabled:opacity-50"
            >
              {driftBusy ? "Running IsolationForest..." : "Analyze 10-Day Drift"}
            </button>
            {driftResult && (
              <div
                className={`rounded-lg p-3 text-xs border ${
                  driftResult.upward_drift_detected
                    ? "bg-amber-50 border-amber-300 text-amber-950"
                    : "bg-emerald-50 border-emerald-200 text-emerald-900"
                }`}
              >
                <p className="font-semibold mb-1">{driftResult.status.replaceAll("_", " ").toUpperCase()}</p>
                <p>{driftResult.summary}</p>
                {driftResult.metrics && (
                  <p className="mt-1 opacity-80">
                    BP slope: {driftResult.metrics.systolic_bp_slope_per_day}/day · Glucose slope:{" "}
                    {driftResult.metrics.fasting_glucose_slope_per_day}/day · Anomalies (last 3):{" "}
                    {driftResult.metrics.anomaly_count_recent_3}
                  </p>
                )}
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Vitals History Table */}
      <section className="bg-card border border-border rounded-xl p-5 shadow-sm overflow-x-auto">
        <h3 className="font-semibold text-base mb-3">Recent Vitals Log</h3>
        <table className="w-full text-sm text-left border-collapse">
          <thead>
            <tr className="border-b border-border text-xs text-muted uppercase">
              <th className="py-2 pr-3">Date</th>
              <th className="py-2 pr-3">Actor</th>
              <th className="py-2 pr-3">BP (mmHg)</th>
              <th className="py-2 pr-3">Glucose</th>
              <th className="py-2 pr-3">SpO2</th>
              <th className="py-2 pr-3">Stock</th>
              <th className="py-2">Rule Outcome</th>
            </tr>
          </thead>
          <tbody>
            {(data?.logs || []).map((log) => (
              <tr key={log.id} className="border-b border-border/60 last:border-0">
                <td className="py-2 pr-3 text-xs text-muted whitespace-nowrap">
                  {new Date(log.recorded_at).toLocaleDateString()}
                </td>
                <td className="py-2 pr-3 text-xs capitalize">
                  {log.logged_by_name} ({log.logged_by_role})
                </td>
                <td className="py-2 pr-3 font-medium">
                  {log.systolic_bp}/{log.diastolic_bp}
                </td>
                <td className="py-2 pr-3">{log.fasting_glucose_mg_dl} mg/dL</td>
                <td className="py-2 pr-3">{log.spo2_percent}%</td>
                <td className="py-2 pr-3">{log.med_stock_days_remaining}d</td>
                <td className="py-2 text-xs">
                  <span
                    className={`px-2 py-0.5 rounded font-medium ${
                      log.evaluation_status === "danger_locked"
                        ? "bg-red-100 text-red-800"
                        : log.evaluation_status === "adjust_per_scale"
                        ? "bg-amber-100 text-amber-900"
                        : "bg-emerald-100 text-emerald-800"
                    }`}
                  >
                    {log.matched_rule_label}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
