import React, { useEffect, useState } from "react";
import {
  Activity,
  CheckCircle2,
  Clock,
  HeartPulse,
  Pill,
  ShieldAlert,
  Stethoscope,
  UserCheck,
} from "lucide-react";
import { curaApi } from "../api/client";

export default function PatientHomePanel({ patient, view = "overview", refreshKey = 0 }) {
  const [profile, setProfile] = useState(null);
  const [vitals, setVitals] = useState(null);
  const [nurseRequests, setNurseRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const results = await Promise.allSettled([
          curaApi.getExcipientProfile(patient.id),
          curaApi.getVitals(patient.id, 14),
          curaApi.listNurseRequests({ patientId: patient.id }),
        ]);
        if (!active) return;
        const [profRes, vitRes, reqsRes] = results;
        if (profRes.status === "fulfilled") setProfile(profRes.value);
        if (vitRes.status === "fulfilled") setVitals(vitRes.value);
        if (reqsRes.status === "fulfilled") setNurseRequests(reqsRes.value.requests || []);
        const firstErr = results.find((r) => r.status === "rejected");
        if (firstErr) setError(firstErr.reason?.message || "Failed to load data.");
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [patient.id, refreshKey]);

  const latestVital = vitals?.logs?.[0] || null;
  const confirmedNurse = nurseRequests.find((r) => r.status === "confirmed") || null;
  const pendingNurse = nurseRequests.find((r) => r.status === "pending") || null;
  const alerts = profile?.unresolved_alerts || [];
  const activeMeds = profile?.active_prescriptions || [];

  if (loading && !profile && !vitals) {
    return (
      <section className="bg-card border-2 border-[#BE5103]/20 rounded-2xl p-8 text-center text-base font-medium text-muted shadow-sm">
        Loading...
      </section>
    );
  }

  if (view === "vitals") {
    const danger = vitals?.sliding_scale_rules?.rules_json?.danger_thresholds;
    return (
      <section className="bg-card border-2 border-[#BE5103]/20 rounded-2xl p-6 shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Activity className="w-5 h-5 text-[#BE5103]" />
            <h2 className="text-xl font-bold text-ink">My Recent Readings</h2>
          </div>
          <span className="text-sm font-semibold text-[#9A3F02] bg-[#FFF0E4] px-3 py-1 rounded-xl border border-[#BE5103]/25">
            {patient.doctor_name}
          </span>
        </div>

        {danger && (
          <div className="rounded-xl bg-[#FFF0E4] border-2 border-[#BE5103]/25 px-4 py-3.5 text-sm text-ink font-medium flex flex-wrap gap-x-6 gap-y-1">
            <span>
              BP &lt; <strong>{danger.max_systolic_bp}/{danger.max_diastolic_bp}</strong> mmHg
            </span>
            <span>
              Sugar <strong>{danger.min_fasting_glucose}–{danger.max_fasting_glucose}</strong> mg/dL
            </span>
            <span>
              SpO2 ≥ <strong>{danger.min_spo2_percent}%</strong>
            </span>
          </div>
        )}

        {error && <div className="text-sm font-medium text-danger">{error}</div>}

        <div className="overflow-x-auto">
          <table className="w-full text-sm sm:text-base text-left border-collapse">
            <thead>
              <tr className="border-b-2 border-[#BE5103]/20 text-xs text-muted uppercase">
                <th className="py-3 pr-4">Date</th>
                <th className="py-3 pr-4">BP</th>
                <th className="py-3 pr-4">Sugar</th>
                <th className="py-3 pr-4">SpO2</th>
                <th className="py-3">Guidance</th>
              </tr>
            </thead>
            <tbody>
              {(vitals?.logs || []).length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-muted">
                    No readings yet.
                  </td>
                </tr>
              ) : (
                (vitals?.logs || []).slice(0, 10).map((log) => (
                  <tr key={log.id} className="border-b border-border/70 last:border-0">
                    <td className="py-3 pr-4 text-sm text-muted whitespace-nowrap">
                      {new Date(log.recorded_at).toLocaleDateString()}
                    </td>
                    <td className="py-3 pr-4 font-bold text-ink">
                      {log.systolic_bp}/{log.diastolic_bp} mmHg
                    </td>
                    <td className="py-3 pr-4">{log.fasting_glucose_mg_dl} mg/dL</td>
                    <td className="py-3 pr-4">{log.spo2_percent}%</td>
                    <td className="py-3 text-sm text-muted">{log.dosage_instruction}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-xl border-2 border-red-300 bg-red-50 p-3.5 text-sm font-medium text-danger">
          {error}
        </div>
      )}

      {/* Clean Senior-Friendly Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-card border-2 border-[#BE5103]/20 rounded-2xl p-5 shadow-sm space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#9A3F02]">
            <HeartPulse className="w-5 h-5 text-[#BE5103]" />
            Latest Vitals
          </div>
          {latestVital ? (
            <>
              <div className="text-3xl font-bold text-ink">
                {latestVital.systolic_bp}/{latestVital.diastolic_bp}{" "}
                <span className="text-sm font-normal text-muted">mmHg</span>
              </div>
              <div className="text-sm text-muted">
                Sugar: <strong className="text-ink">{latestVital.fasting_glucose_mg_dl}</strong> · SpO2:{" "}
                <strong className="text-ink">{latestVital.spo2_percent}%</strong>
              </div>
            </>
          ) : (
            <p className="text-base text-muted">No readings yet.</p>
          )}
        </div>

        <div className="bg-card border-2 border-[#BE5103]/20 rounded-2xl p-5 shadow-sm space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#9A3F02]">
            <Pill className="w-5 h-5 text-[#BE5103]" />
            Daily Medicines
          </div>
          <div className="text-3xl font-bold text-ink">
            {activeMeds.length} <span className="text-sm font-normal text-muted">active</span>
          </div>
          <div className="text-sm text-muted">
            Allergies:{" "}
            <strong className="text-danger">
              {patient.allergies.length ? patient.allergies.join(", ") : "None"}
            </strong>
          </div>
          {alerts.length > 0 && (
            <p className="text-sm text-danger font-semibold">
              {alerts.length} flag(s) sent to {patient.doctor_name}.
            </p>
          )}
        </div>

        <div className="bg-card border-2 border-[#BE5103]/20 rounded-2xl p-5 shadow-sm space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#9A3F02]">
            <Stethoscope className="w-5 h-5 text-[#BE5103]" />
            Care Team
          </div>
          <div className="text-sm space-y-1 text-muted">
            <div>
              Doctor: <strong className="text-ink">{patient.doctor_name}</strong>
            </div>
            <div>
              Caregiver: <strong className="text-ink">{patient.caregiver_name}</strong>
            </div>
          </div>
          {confirmedNurse ? (
            <div className="rounded-xl bg-emerald-50 border border-emerald-300 px-3 py-2 text-sm text-emerald-900 font-medium">
              <div className="font-bold flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-safe" />
                {confirmedNurse.nurse_name}
              </div>
              <div className="text-xs opacity-85">{confirmedNurse.clinic_name}</div>
            </div>
          ) : pendingNurse ? (
            <div className="rounded-xl bg-[#FFF0E4] border border-[#BE5103]/30 px-3 py-2 text-sm text-[#9A3F02] font-medium">
              <div className="font-bold flex items-center gap-1.5">
                <Clock className="w-4 h-4" />
                Nurse Pending
              </div>
              <div className="text-xs">{pendingNurse.nurse_name}</div>
            </div>
          ) : (
            <div className="rounded-xl bg-surface border border-border px-3 py-2 text-sm text-ink font-medium flex items-center gap-1.5">
              <UserCheck className="w-4 h-4 text-[#BE5103]" />
              {patient.nurse_assisted_mode ? "Nurse-Assisted" : "Caregiver-Led"}
            </div>
          )}
        </div>
      </div>

      {/* Patient Read-Only Medication Schedule */}
      <section className="bg-card border-2 border-[#BE5103]/20 rounded-2xl p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-bold text-ink">My Current Medicines</h2>
          {alerts.length > 0 && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-50 border border-red-300 text-xs font-semibold text-danger">
              <ShieldAlert className="w-4 h-4" />
              {alerts.length} doctor review flag(s)
            </span>
          )}
        </div>

        {activeMeds.length === 0 ? (
          <p className="text-base text-muted py-4">No active medicines listed.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {activeMeds.map((rx) => (
              <div key={rx.id} className="rounded-xl border-2 border-[#BE5103]/20 bg-surface p-4 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-base text-ink">{rx.brand_name}</span>
                  <span className="text-xs px-3 py-1 rounded-lg bg-[#FFF0E4] border border-[#BE5103]/30 text-[#9A3F02] font-bold">
                    {rx.doses_per_day}x / day
                  </span>
                </div>
                <div className="text-sm text-muted">
                  <strong className="text-ink">{rx.active_salt}</strong> · {rx.strength}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
