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
  { id: "", label: "All 3 Clinics" },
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
            ? `Confirmed by ${nurseName || req.nurse_name}.`
            : "Slot unavailable."),
      });
      setNotice(
        decision === "confirmed"
          ? `Confirmed ${updated.patient_name} (${updated.clinic_name}).`
          : `Declined ${updated.patient_name}.`,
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
    <div className="space-y-5">
      {/* Compact Header */}
      <section className="rounded-2xl bg-card border-2 border-[#BE5103]/20 p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-[#FFF0E4] text-[#BE5103] flex items-center justify-center shrink-0">
            <Inbox className="w-5 h-5" />
          </div>
          <h2 className="text-xl font-bold text-ink">Care Requests</h2>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-sm">
          <span className="px-3.5 py-2 rounded-xl bg-[#FFF0E4] border border-[#BE5103]/30 text-[#9A3F02] font-bold">
            {pendingCount} Pending
          </span>
          <span className="px-3.5 py-2 rounded-xl bg-emerald-100 border border-emerald-300 text-emerald-900 font-bold">
            {confirmedCount} Confirmed
          </span>
          <button
            type="button"
            onClick={loadRequests}
            disabled={loading}
            className="cura-btn-secondary"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </section>

      {notice && (
        <div className="rounded-xl border-2 border-emerald-300 bg-emerald-50 p-4 text-sm font-semibold text-emerald-900 flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-safe shrink-0" />
            {notice}
          </span>
          <button
            type="button"
            onClick={() => setNotice("")}
            className="min-h-[38px] px-3 py-1 rounded-lg border border-emerald-400 text-xs font-bold hover:bg-emerald-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-xl border-2 border-red-300 bg-red-50 p-4 text-sm font-semibold text-danger">
          {error}
        </div>
      )}

      {/* Large Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {[
            { id: "all", label: "All Requests" },
            { id: "pending", label: "Pending" },
            { id: "confirmed", label: "Confirmed" },
            { id: "declined", label: "Declined" },
          ].map((tab) => {
            const active = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold border-2 transition-all active:scale-[0.98] ${
                  active
                    ? "bg-[#BE5103] border-[#BE5103] text-white shadow-sm"
                    : "bg-card border-[#BE5103]/30 text-ink hover:border-[#BE5103] hover:bg-[#FFF0E4]"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <select
          value={clinicFilter}
          onChange={(e) => setClinicFilter(e.target.value)}
          aria-label="Filter requests by Bengaluru clinic"
          className="cura-input w-auto min-w-[230px]"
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
        <div className="rounded-2xl border-2 border-dashed border-[#BE5103]/25 bg-card p-10 text-center space-y-2">
          <Stethoscope className="w-7 h-7 text-[#BE5103] mx-auto" />
          <p className="text-base font-semibold text-ink">No matching requests.</p>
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
                className={`rounded-2xl border-2 bg-card p-5 shadow-sm space-y-4 ${
                  isPending
                    ? "border-[#BE5103]/55"
                    : isConfirmed
                    ? "border-emerald-400"
                    : "border-[#BE5103]/20"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs px-3 py-1 rounded-lg font-bold ${
                          isPending
                            ? "bg-[#FFF0E4] text-[#9A3F02] border border-[#BE5103]/30"
                            : isConfirmed
                            ? "bg-emerald-100 text-emerald-900 border border-emerald-300"
                            : "bg-stone-100 text-stone-700 border border-stone-300"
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
                      <h3 className="text-lg font-bold text-ink">{req.patient_name}</h3>
                      <span className="text-sm text-muted">
                        by <strong className="text-ink">{req.caregiver_name}</strong>
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 text-sm text-muted">
                      <span className="inline-flex items-center gap-1.5">
                        <Building2 className="w-4 h-4 text-[#BE5103]" />
                        {req.clinic_name}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <User className="w-4 h-4 text-[#BE5103]" />
                        {req.nurse_name}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="w-4 h-4 text-[#BE5103]" />
                        {req.locality}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar className="w-4 h-4 text-[#BE5103]" />
                        {req.start_date}
                      </span>
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="text-base font-bold text-ink">
                      ₹{req.rate_inr} / {req.rate_unit}
                    </div>
                    <div className="text-xs text-muted">
                      {req.shift_type} · {req.specialization}
                    </div>
                  </div>
                </div>

                {/* Compact Clinical Snapshot */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                  <div className="rounded-xl border border-border bg-surface p-3.5 space-y-1">
                    <div className="text-muted">
                      Conditions:{" "}
                      <strong className="text-ink">{req.patient_conditions.join(", ") || "None"}</strong>
                    </div>
                    <div className="flex items-center gap-1.5 text-danger font-semibold">
                      <ShieldAlert className="w-4 h-4 shrink-0" />
                      Allergies: {req.patient_allergies.length ? req.patient_allergies.join(", ") : "None"}
                    </div>
                    {req.care_notes && <p className="text-xs text-muted pt-1">{req.care_notes}</p>}
                  </div>

                  <div className="rounded-xl border border-border bg-surface p-3.5 space-y-1.5">
                    <div className="text-xs font-bold uppercase text-muted">Doctors</div>
                    {(req.treating_doctors || []).length === 0 ? (
                      <p className="text-xs text-muted">None linked.</p>
                    ) : (
                      req.treating_doctors.map((doc, idx) => (
                        <div key={`${doc.name}-${idx}`} className="flex items-center justify-between gap-2 text-xs">
                          <span>
                            <strong className="text-ink">{doc.name}</strong> · {doc.specialty}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[#9A3F02] font-semibold whitespace-nowrap">
                            <Phone className="w-3.5 h-3.5" />
                            {doc.phone}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* Large Nurse Action Bar */}
                {isPending ? (
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-3 border-t border-border">
                    <input
                      type="text"
                      value={noteById[req.id] || ""}
                      onChange={(e) => setNoteById((prev) => ({ ...prev, [req.id]: e.target.value }))}
                      placeholder="Optional arrival / confirmation note..."
                      className="cura-input flex-1"
                    />
                    <div className="flex items-center gap-2.5 shrink-0">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleRespond(req, "declined")}
                        className="cura-btn-danger min-h-[48px] px-5"
                      >
                        Decline
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleRespond(req, "confirmed")}
                        className="cura-btn-primary min-h-[48px] px-6"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        {isBusy ? "Updating..." : "Confirm Assignment"}
                      </button>
                    </div>
                  </div>
                ) : isConfirmed ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-border">
                    <div className="text-sm text-emerald-900 font-medium">
                      Confirmed by <strong>{req.responded_by || req.nurse_name}</strong>
                      {req.response_note ? ` — "${req.response_note}"` : ""}
                    </div>
                    {onOpenPatientRounds &&
                      ((req.responded_by || "").trim().toLowerCase() === (nurseName || "").trim().toLowerCase() ||
                        acceptedPatientIds.includes(req.patient_id)) && (
                        <div className="flex flex-wrap items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => onOpenPatientRounds(req.patient_id, "vitals")}
                            className="cura-btn-primary"
                          >
                            Clinical Vitals &amp; Drift <ArrowRight className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenPatientRounds(req.patient_id, "excipients")}
                            className="cura-btn-secondary"
                          >
                            Excipient Audit
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenPatientRounds(req.patient_id, "handoff")}
                            className="cura-btn-secondary"
                          >
                            Shift Handoff
                          </button>
                        </div>
                      )}
                  </div>
                ) : (
                  req.response_note && (
                    <div className="text-sm text-muted pt-2 border-t border-border">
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
