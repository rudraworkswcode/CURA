import React, { useEffect, useState } from "react";
import {
  ArrowRight,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Inbox,
  MapPin,
  Phone,
  RefreshCw,
  ShieldAlert,
  Stethoscope,
  User,
  XCircle,
} from "lucide-react";
import { curaApi } from "../api/client";

const CLINIC_FILTER_OPTIONS = [
  { id: "", label: "All 3 Bengaluru Clinics" },
  { id: "nightingales-bengaluru", label: "Nightingales Home Health Services" },
  { id: "portea-bengaluru", label: "Portea Medical Care Bengaluru" },
  { id: "anvayaa-bengaluru", label: "Anvayaa Senior & Elder Care" },
];

export default function NurseRequestsPanel({
  nurseName,
  acceptedPatientIds = [],
  refreshKey = 0,
  onDataMutated,
  onOpenPatientRounds,
}) {
  const [requests, setRequests] = useState([]);
  const [statusFilter, setStatusFilter] = useState("all");
  const [clinicFilter, setClinicFilter] = useState("");
  const [noteById, setNoteById] = useState({});
  const [busyId, setBusyId] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function loadRequests() {
    setLoading(true);
    setError("");
    try {
      const res = await curaApi.listNurseRequests({
        status: statusFilter === "all" ? "" : statusFilter,
        clinicId: clinicFilter,
      });
      setRequests(res.requests || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadRequests();
  }, [statusFilter, clinicFilter, refreshKey]);

  async function handleRespond(req, decision) {
    setBusyId(req.id);
    setError("");
    setNotice("");
    try {
      const customNote = (noteById[req.id] || "").trim();
      const updated = await curaApi.respondNurseRequest(req.id, {
        status: decision,
        actor_role: "nurse",
        responder_name: nurseName || req.nurse_name,
        response_note:
          customNote ||
          (decision === "confirmed"
            ? `Confirmed by ${nurseName || req.nurse_name}. Ready for ${req.shift_type} in ${req.locality}.`
            : "Unable to accept this slot; please choose an alternate shift."),
      });
      setNotice(
        decision === "confirmed"
          ? `Confirmed ${updated.patient_name}'s assignment (${updated.clinic_name}). Caregiver portal & Nurse-Assisted Mode updated immediately.`
          : `Declined request for ${updated.patient_name}. Caregiver portal updated.`,
      );
      await loadRequests();
      onDataMutated(updated);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId("");
    }
  }

  const pendingCount = requests.filter((r) => r.status === "pending").length;
  const confirmedCount = requests.filter((r) => r.status === "confirmed").length;

  return (
    <div className="space-y-6">
      {/* Nurse Portal Banner */}
      <section className="rounded-2xl bg-card border border-border p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-tiffany-soft text-primary flex items-center justify-center shrink-0">
            <Inbox className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-ink">Incoming Caregiver Requests (Bengaluru Clinics)</h2>
            <p className="text-xs text-muted mt-0.5">
              Review care requests routed from family caregivers. Confirming an assignment immediately updates the
              Caregiver portal and activates Nurse-Assisted Mode.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="px-3 py-1 rounded-full bg-amber-100 text-amber-900 font-semibold">
            {pendingCount} Pending
          </span>
          <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-900 font-semibold">
            {confirmedCount} Confirmed
          </span>
          <button
            type="button"
            onClick={loadRequests}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-surface text-ink hover:border-tiffany"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </section>

      {notice && (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-3.5 text-sm text-emerald-900 flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-safe shrink-0" />
            {notice}
          </span>
          <button type="button" onClick={() => setNotice("")} className="text-xs text-emerald-700 hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-danger">{error}</div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-full border border-border bg-card p-1 text-xs">
          {[
            { id: "all", label: "All Requests" },
            { id: "pending", label: "Pending" },
            { id: "confirmed", label: "Confirmed" },
            { id: "declined", label: "Declined" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3.5 py-1.5 rounded-full font-medium transition-colors ${
                statusFilter === tab.id ? "bg-primary text-white" : "text-muted hover:text-ink"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <select
          value={clinicFilter}
          onChange={(e) => setClinicFilter(e.target.value)}
          aria-label="Filter requests by Bengaluru clinic"
          className="rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-medium text-ink"
        >
          {CLINIC_FILTER_OPTIONS.map((opt) => (
            <option key={opt.id || "all"} value={opt.id}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      {/* Request Cards */}
      {requests.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center space-y-2">
          <Stethoscope className="w-7 h-7 text-muted mx-auto" />
          <p className="text-sm font-medium text-ink">No matching care requests in this filter.</p>
          <p className="text-xs text-muted">
            When a caregiver submits a Bengaluru nurse booking request, it routes here immediately.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {requests.map((req) => {
            const isPending = req.status === "pending";
            const isConfirmed = req.status === "confirmed";
            const isBusy = busyId === req.id;
            return (
              <article
                key={req.id}
                className={`rounded-2xl border bg-card p-5 shadow-sm space-y-4 ${
                  isPending ? "border-amber-300" : isConfirmed ? "border-emerald-300" : "border-border"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 text-xs px-2.5 py-0.5 rounded-full font-semibold ${
                          isPending
                            ? "bg-amber-100 text-amber-900"
                            : isConfirmed
                            ? "bg-emerald-100 text-emerald-900"
                            : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {isPending ? (
                          <Clock className="w-3.5 h-3.5" />
                        ) : isConfirmed ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <XCircle className="w-3.5 h-3.5" />
                        )}
                        {req.status.toUpperCase()}
                      </span>
                      <h3 className="text-base font-semibold text-ink">{req.patient_name}</h3>
                      <span className="text-xs text-muted">
                        Requested by <strong className="text-ink">{req.caregiver_name}</strong>
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
                      <span className="inline-flex items-center gap-1">
                        <Building2 className="w-3.5 h-3.5 text-primary" />
                        {req.clinic_name}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <User className="w-3.5 h-3.5 text-primary" />
                        {req.nurse_name}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-primary" />
                        {req.locality}, Bengaluru
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-primary" />
                        Starts {req.start_date}
                      </span>
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="text-sm font-bold text-ink">
                      ₹{req.rate_inr} / {req.rate_unit}
                    </div>
                    <div className="text-xs text-muted">
                      {req.shift_type} · {req.specialization}
                    </div>
                  </div>
                </div>

                {/* Patient Clinical Snapshot */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="rounded-xl border border-border bg-surface/60 p-3 space-y-1.5">
                    <div className="font-semibold text-ink">Patient Safety Snapshot</div>
                    <div className="text-muted">
                      Conditions:{" "}
                      <strong className="text-ink">{req.patient_conditions.join(", ") || "None"}</strong>
                    </div>
                    <div className="flex items-center gap-1.5 text-danger font-medium">
                      <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                      Allergies: {req.patient_allergies.length ? req.patient_allergies.join(", ") : "None"}
                    </div>
                    {req.care_notes && <p className="text-muted pt-1">{req.care_notes}</p>}
                  </div>

                  <div className="rounded-xl border border-border bg-surface/60 p-3 space-y-1.5">
                    <div className="font-semibold text-ink">Linked Treating Doctors</div>
                    {(req.treating_doctors || []).length === 0 ? (
                      <p className="text-muted">No treating doctors attached.</p>
                    ) : (
                      <div className="space-y-1.5">
                        {req.treating_doctors.map((doc, idx) => (
                          <div key={`${doc.name}-${idx}`} className="flex items-center justify-between gap-2">
                            <span>
                              <strong className="text-ink">{doc.name}</strong> ·{" "}
                              <span className="text-muted">{doc.specialty}</span>
                            </span>
                            <span className="inline-flex items-center gap-1 text-primary font-medium whitespace-nowrap">
                              <Phone className="w-3 h-3" />
                              {doc.phone}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Nurse Action Bar */}
                {isPending ? (
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-2 border-t border-border">
                    <input
                      type="text"
                      value={noteById[req.id] || ""}
                      onChange={(e) => setNoteById((prev) => ({ ...prev, [req.id]: e.target.value }))}
                      placeholder="Optional arrival / confirmation note for caregiver (e.g. Arriving 08:30 AM)..."
                      className="flex-1 rounded-xl border border-border bg-surface px-3 py-2 text-xs text-ink"
                    />
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleRespond(req, "declined")}
                        className="px-3.5 py-2 rounded-xl border border-red-200 bg-card text-xs font-semibold text-danger hover:bg-red-50 disabled:opacity-50"
                      >
                        Decline
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleRespond(req, "confirmed")}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary text-white text-xs font-semibold hover:opacity-95 disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {isBusy ? "Updating..." : "Confirm Assignment"}
                      </button>
                    </div>
                  </div>
                ) : isConfirmed ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border">
                    <div className="text-xs text-emerald-800">
                      Confirmed by <strong>{req.responded_by || req.nurse_name}</strong>
                      {req.response_note ? ` — "${req.response_note}"` : ""}
                    </div>
                    {onOpenPatientRounds &&
                      ((req.responded_by || "").trim().toLowerCase() === (nurseName || "").trim().toLowerCase() ||
                        acceptedPatientIds.includes(req.patient_id)) && (
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onOpenPatientRounds(req.patient_id, "vitals")}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-tiffany-soft text-ink text-xs font-semibold hover:bg-tiffany/30"
                          >
                            Clinical Vitals &amp; Drift <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenPatientRounds(req.patient_id, "excipients")}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-border bg-surface text-ink text-xs font-medium hover:border-tiffany"
                          >
                            Excipient Audit
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenPatientRounds(req.patient_id, "timeline")}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-border bg-surface text-ink text-xs font-medium hover:border-tiffany"
                          >
                            Care Timeline
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenPatientRounds(req.patient_id, "handoff")}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-border bg-surface text-ink text-xs font-medium hover:border-tiffany"
                          >
                            Shift Handoff
                          </button>
                        </div>
                      )}
                  </div>
                ) : (
                  req.response_note && (
                    <div className="text-xs text-muted pt-2 border-t border-border">
                      Note: {req.response_note}
                    </div>
                  )
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
