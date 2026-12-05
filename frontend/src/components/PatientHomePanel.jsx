import React, { useEffect, useState } from "react";
import {
  Activity,
  CheckCircle2,
  Clock,
  HeartPulse,
  MapPin,
  Pill,
  ShieldAlert,
  Stethoscope,
  Truck,
  UserCheck,
} from "lucide-react";
import { curaApi } from "../api/client";

export default function PatientHomePanel({ patient, view = "overview", refreshKey = 0 }) {
  const [profile, setProfile] = useState(null);
  const [vitals, setVitals] = useState(null);
  const [refills, setRefills] = useState([]);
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
          curaApi.listRefills(patient.id),
          curaApi.listNurseRequests({ patientId: patient.id }),
        ]);
        if (!active) return;
        const [profRes, vitRes, refRes, reqsRes] = results;
        if (profRes.status === "fulfilled") setProfile(profRes.value);
        if (vitRes.status === "fulfilled") setVitals(vitRes.value);
        if (refRes.status === "fulfilled") setRefills(refRes.value.dispatches || []);
        if (reqsRes.status === "fulfilled") setNurseRequests(reqsRes.value.requests || []);
        const firstErr = results.find((r) => r.status === "rejected");
        if (firstErr) setError(firstErr.reason?.message || "Some care details could not be loaded.");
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
      <section className="bg-card border border-border rounded-2xl p-8 text-center text-sm text-muted shadow-sm">
        Loading {patient.full_name}&apos;s daily care plan...
      </section>
    );
  }

  if (view === "vitals") {
    const danger = vitals?.sliding_scale_rules?.rules_json?.danger_thresholds;
    return (
      <div className="space-y-6">
        <section className="bg-card border border-border rounded-2xl p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Activity className="w-5 h-5 text-primary" />
              <h2 className="text-lg font-semibold text-ink">My Recent Readings</h2>
            </div>
            <span className="text-xs text-muted">
              Supervised by <strong className="text-ink">{patient.doctor_name}</strong>
            </span>
          </div>

          {danger && (
            <div className="rounded-xl bg-tiffany-soft/60 border border-tiffany/50 p-4 text-xs sm:text-sm text-ink space-y-1">
              <p className="font-semibold">Doctor's Safe Home Ranges</p>
              <p className="text-muted">
                Blood Pressure: below {danger.max_systolic_bp}/{danger.max_diastolic_bp} mmHg · Fasting Sugar:{" "}
                {danger.min_fasting_glucose}–{danger.max_fasting_glucose} mg/dL · Oxygen (SpO2):{" "}
                {danger.min_spo2_percent}% or higher.
              </p>
            </div>
          )}

          {error && <div className="text-sm text-danger">{error}</div>}

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left border-collapse">
              <thead>
                <tr className="border-b border-border text-xs text-muted uppercase">
                  <th className="py-2.5 pr-3">Date</th>
                  <th className="py-2.5 pr-3">Blood Pressure</th>
                  <th className="py-2.5 pr-3">Fasting Sugar</th>
                  <th className="py-2.5 pr-3">SpO2</th>
                  <th className="py-2.5">Doctor Guidance</th>
                </tr>
              </thead>
              <tbody>
                {(vitals?.logs || []).slice(0, 10).map((log) => (
                  <tr key={log.id} className="border-b border-border/60 last:border-0">
                    <td className="py-2.5 pr-3 text-xs text-muted whitespace-nowrap">
                      {new Date(log.recorded_at).toLocaleDateString()}
                    </td>
                    <td className="py-2.5 pr-3 font-semibold text-ink">
                      {log.systolic_bp}/{log.diastolic_bp} mmHg
                    </td>
                    <td className="py-2.5 pr-3">{log.fasting_glucose_mg_dl} mg/dL</td>
                    <td className="py-2.5 pr-3">{log.spo2_percent}%</td>
                    <td className="py-2.5 text-xs text-muted">{log.dosage_instruction}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    );
  }

  if (view === "refills") {
    return (
      <section className="bg-card border border-border rounded-2xl p-6 shadow-sm space-y-4">
        <div className="flex items-center gap-2">
          <Truck className="w-5 h-5 text-primary" />
          <div>
            <h2 className="text-lg font-semibold text-ink">My Medicine Refill Status</h2>
            <p className="text-xs text-muted">
              Coordinated by {patient.caregiver_name} with verified PMBJP Jan Aushadhi volunteers.
            </p>
          </div>
        </div>

        {latestVital && (
          <div className="rounded-xl border border-border bg-surface p-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs text-muted">Estimated Home Medicine Stock</div>
              <div className="text-xl font-bold text-ink mt-0.5">
                {latestVital.med_stock_days_remaining} day(s) remaining
              </div>
            </div>
            <span
              className={`text-xs px-3 py-1 rounded-full font-medium ${
                latestVital.med_stock_days_remaining <= 3
                  ? "bg-amber-100 text-amber-900"
                  : "bg-emerald-100 text-emerald-800"
              }`}
            >
              {latestVital.med_stock_days_remaining <= 3 ? "Refill Due Soon" : "Stock Healthy"}
            </span>
          </div>
        )}

        {refills.length === 0 ? (
          <p className="text-sm text-muted py-6 text-center border border-dashed border-border rounded-xl">
            No refill deliveries are currently in transit. Your caregiver will dispatch a verified volunteer whenever
            stock runs low.
          </p>
        ) : (
          <div className="space-y-3">
            {refills.map((d) => (
              <div key={d.dispatch_id} className="rounded-xl border border-border bg-surface/60 p-4 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-sm text-ink">{d.volunteer.full_name} (Verified Volunteer)</span>
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-teal-100 text-teal-800 font-medium capitalize">
                    {d.status} · {d.distance_km} km away
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-xs text-muted">
                  <MapPin className="w-3.5 h-3.5 text-primary" />
                  <span>{d.volunteer.nearest_jan_aushadhi_kendra}</span>
                </div>
                <div className="text-xs text-ink">Medicines: {d.medications_requested.join(", ")}</div>
              </div>
            ))}
          </div>
        )}
      </section>
    );
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-danger">{error}</div>
      )}

      {/* Patient Calm Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-card border border-border rounded-2xl p-5 shadow-sm space-y-2">
          <div className="flex items-center gap-2 text-xs font-medium text-muted">
            <HeartPulse className="w-4 h-4 text-primary" />
            Latest Vitals Check
          </div>
          {latestVital ? (
            <>
              <div className="text-2xl font-bold text-ink">
                {latestVital.systolic_bp}/{latestVital.diastolic_bp}{" "}
                <span className="text-xs font-normal text-muted">mmHg</span>
              </div>
              <div className="text-xs text-muted">
                Sugar: <strong className="text-ink">{latestVital.fasting_glucose_mg_dl} mg/dL</strong> · SpO2:{" "}
                <strong className="text-ink">{latestVital.spo2_percent}%</strong>
              </div>
              <p className="text-xs text-primary pt-1">{latestVital.dosage_instruction}</p>
            </>
          ) : (
            <p className="text-sm text-muted">No vitals logged yet.</p>
          )}
        </div>

        <div className="bg-card border border-border rounded-2xl p-5 shadow-sm space-y-2">
          <div className="flex items-center gap-2 text-xs font-medium text-muted">
            <Pill className="w-4 h-4 text-primary" />
            Daily Medicines
          </div>
          <div className="text-2xl font-bold text-ink">
            {activeMeds.length} <span className="text-xs font-normal text-muted">active</span>
          </div>
          <div className="text-xs text-muted">
            Known allergies:{" "}
            <strong className="text-danger">
              {patient.allergies.length ? patient.allergies.join(", ") : "None"}
            </strong>
          </div>
          {alerts.length > 0 ? (
            <p className="text-xs text-danger font-medium pt-1">
              {alerts.length} ingredient note(s) sent to {patient.doctor_name}. Do not alter doses on your own.
            </p>
          ) : (
            <p className="text-xs text-safe font-medium pt-1">All listed medicines cleared for your profile.</p>
          )}
        </div>

        <div className="bg-card border border-border rounded-2xl p-5 shadow-sm space-y-2">
          <div className="flex items-center gap-2 text-xs font-medium text-muted">
            <Stethoscope className="w-4 h-4 text-primary" />
            My Care Team
          </div>
          <div className="text-xs space-y-1 text-muted">
            <div>
              Doctor: <strong className="text-ink">{patient.doctor_name}</strong>
            </div>
            <div>
              Caregiver: <strong className="text-ink">{patient.caregiver_name}</strong>
            </div>
          </div>
          {confirmedNurse ? (
            <div className="mt-2 rounded-xl bg-emerald-50 border border-emerald-200 p-2.5 text-xs text-emerald-900">
              <div className="font-semibold flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5 text-safe" />
                {confirmedNurse.nurse_name}
              </div>
              <div className="opacity-85">
                {confirmedNurse.clinic_name} · {confirmedNurse.shift_type}
              </div>
            </div>
          ) : pendingNurse ? (
            <div className="mt-2 rounded-xl bg-amber-50 border border-amber-200 p-2.5 text-xs text-amber-900">
              <div className="font-semibold flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                Nurse Request Pending
              </div>
              <div className="opacity-85">
                {pendingNurse.nurse_name} ({pendingNurse.clinic_name})
              </div>
            </div>
          ) : (
            <div className="mt-2 rounded-xl bg-surface border border-border p-2.5 text-xs text-muted flex items-center gap-1.5">
              <UserCheck className="w-3.5 h-3.5 text-primary" />
              {patient.nurse_assisted_mode ? "Visiting Nurse care active" : "Caregiver-Led home care"}
            </div>
          )}
        </div>
      </div>

      {/* Patient Read-Only Medication Schedule */}
      <section className="bg-card border border-border rounded-2xl p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold text-ink">My Current Medicines</h2>
            <p className="text-xs text-muted">
              Read-only schedule maintained by your caregiver and supervising doctor.
            </p>
          </div>
          {alerts.length > 0 && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-50 border border-red-200 text-xs font-medium text-danger">
              <ShieldAlert className="w-3.5 h-3.5" />
              Doctor reviewing {alerts.length} ingredient flag(s)
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {activeMeds.map((rx) => (
            <div key={rx.id} className="rounded-xl border border-border bg-surface/60 p-4 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-base text-ink">{rx.brand_name}</span>
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-tiffany-soft text-ink font-medium">
                  {rx.doses_per_day}x daily
                </span>
              </div>
              <div className="text-xs text-muted">
                Active ingredient: <strong className="text-ink">{rx.active_salt}</strong> ({rx.strength})
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
