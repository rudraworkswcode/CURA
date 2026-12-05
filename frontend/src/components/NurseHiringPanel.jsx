import React, { useEffect, useState } from "react";
import {
  ArrowRight,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  MapPin,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Star,
  Stethoscope,
  X,
  XCircle,
} from "lucide-react";
import { curaApi } from "../api/client";

const SPECIALIZATIONS = ["Elderly Care", "Chronic Care", "Post-Op Recovery", "Palliative Care"];
const SHIFT_TYPES = ["Scheduled Visiting Nurse", "24/7 Live-In Nurse"];
const LOCALITIES = ["Indiranagar", "Koramangala", "Jayanagar", "HSR Layout", "Malleswaram"];

const STATUS_META = {
  pending: {
    label: "Pending Nurse Confirmation",
    badge: "bg-amber-100 text-amber-900 border-amber-200",
    icon: Clock,
  },
  confirmed: {
    label: "Confirmed by Nurse",
    badge: "bg-emerald-100 text-emerald-900 border-emerald-200",
    icon: CheckCircle2,
  },
  declined: {
    label: "Declined by Nurse",
    badge: "bg-red-100 text-red-800 border-red-200",
    icon: XCircle,
  },
  cancelled: {
    label: "Cancelled",
    badge: "bg-slate-100 text-slate-700 border-slate-200",
    icon: XCircle,
  },
};

export default function NurseHiringPanel({
  patient,
  caregiverName,
  refreshKey = 0,
  onDataMutated,
  onOpenExcipientTab,
}) {
  const [clinics, setClinics] = useState([]);
  const [requests, setRequests] = useState([]);
  const [searchText, setSearchText] = useState("");
  const [specFilter, setSpecFilter] = useState("");
  const [shiftFilter, setShiftFilter] = useState("");
  const [localityFilter, setLocalityFilter] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [banner, setBanner] = useState("");

  // Booking Modal State
  const [activeClinic, setActiveClinic] = useState(null);
  const [selectedNurseId, setSelectedNurseId] = useState("");
  const [specialization, setSpecialization] = useState("Elderly Care");
  const [shiftType, setShiftType] = useState("Scheduled Visiting Nurse");
  const [locality, setLocality] = useState("Indiranagar");
  const [startDate, setStartDate] = useState("2026-12-07");
  const [careNotes, setCareNotes] = useState("");
  const [doctors, setDoctors] = useState([]);
  const [newDocName, setNewDocName] = useState("");
  const [newDocSpec, setNewDocSpec] = useState("");
  const [newDocPhone, setNewDocPhone] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [cancellingId, setCancellingId] = useState("");

  async function loadClinics() {
    try {
      const res = await curaApi.listBengaluruClinics({
        q: searchText,
        specialization: specFilter,
        shiftType: shiftFilter,
        locality: localityFilter,
      });
      setClinics(res.clinics || []);
    } catch (err) {
      setError(err.message);
    }
  }

  async function loadRequests() {
    setLoading(true);
    try {
      const res = await curaApi.listNurseRequests({ patientId: patient.id });
      setRequests(res.requests || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadClinics();
  }, [searchText, specFilter, shiftFilter, localityFilter]);

  useEffect(() => {
    setError("");
    loadRequests();
  }, [patient.id, refreshKey]);

  function openBookingModal(clinic) {
    setActiveClinic(clinic);
    setSelectedNurseId(clinic.nurses[0]?.id || "");
    setSpecialization(clinic.specializations[0] || "Elderly Care");
    setShiftType(clinic.shift_types[0] || "Scheduled Visiting Nurse");
    setLocality(clinic.localities[0] || "Indiranagar");
    setStartDate(new Date(Date.now() + 86400000).toISOString().slice(0, 10));
    setCareNotes(
      `Monitor morning BP & fasting glucose for ${patient.full_name}, audit excipient allergies (${
        patient.allergies.join(", ") || "none"
      }), and coordinate escalations with ${patient.doctor_name}.`,
    );
    setDoctors([
      {
        name: patient.doctor_name,
        specialty: "Supervising Physician",
        phone: "+91 98450 44110",
      },
    ]);
    setNewDocName("");
    setNewDocSpec("");
    setNewDocPhone("");
    setError("");
  }

  function handleAddDoctor() {
    if (!newDocName.trim() || !newDocSpec.trim() || !newDocPhone.trim()) return;
    setDoctors((prev) => [
      ...prev,
      { name: newDocName.trim(), specialty: newDocSpec.trim(), phone: newDocPhone.trim() },
    ]);
    setNewDocName("");
    setNewDocSpec("");
    setNewDocPhone("");
  }

  async function handleSubmitRequest(e) {
    e.preventDefault();
    if (!activeClinic || !selectedNurseId) return;
    setSubmitting(true);
    setError("");
    setBanner("");
    try {
      const created = await curaApi.createNurseRequest({
        patient_id: patient.id,
        clinic_id: activeClinic.id,
        nurse_id: selectedNurseId,
        caregiver_name: caregiverName || patient.caregiver_name,
        specialization,
        shift_type: shiftType,
        locality,
        start_date: startDate,
        care_notes: careNotes,
        treating_doctors: doctors,
      });
      setActiveClinic(null);
      setBanner(
        `Request sent to ${created.clinic_name} (${created.nurse_name}). Routed to the Visiting Nurse portal for confirmation.`,
      );
      await loadRequests();
      onDataMutated();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCancelRequest(requestId) {
    setCancellingId(requestId);
    setError("");
    try {
      await curaApi.respondNurseRequest(requestId, {
        status: "cancelled",
        actor_role: "caregiver",
        responder_name: caregiverName || patient.caregiver_name,
        response_note: "Cancelled by caregiver before nurse confirmation.",
      });
      await loadRequests();
      onDataMutated();
    } catch (err) {
      setError(err.message);
    } finally {
      setCancellingId("");
    }
  }

  const confirmedRequest = requests.find((r) => r.status === "confirmed") || null;
  const pendingRequest = requests.find((r) => r.status === "pending") || null;

  return (
    <div className="space-y-5">
      {/* Compact Header + Assignment Status */}
      <section className="rounded-2xl border border-border bg-card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-0.5">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-primary">
            <MapPin className="w-3.5 h-3.5" />
            Bengaluru Home Nursing ({clinics.length})
          </div>
          <h2 className="text-xl font-semibold text-ink">Hire a Visiting Nurse</h2>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          {confirmedRequest ? (
            <div className="inline-flex items-center gap-2 rounded-full border border-safe/35 bg-safe/15 px-3.5 py-1.5 text-ink font-medium">
              <CheckCircle2 className="w-3.5 h-3.5 text-safe" />
              <span>
                Active: <strong>{confirmedRequest.nurse_name}</strong> ({confirmedRequest.clinic_name.split(" ")[0]})
              </span>
              {onOpenExcipientTab && (
                <button
                  type="button"
                  onClick={onOpenExcipientTab}
                  className="ml-1 font-semibold text-primary hover:underline"
                >
                  Open Care →
                </button>
              )}
            </div>
          ) : pendingRequest ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-warn/35 bg-warn/15 px-3.5 py-1.5 text-warn font-semibold">
              <Clock className="w-3.5 h-3.5" />
              Pending: {pendingRequest.nurse_name}
            </span>
          ) : (
            <span className="rounded-full border border-border bg-surface px-3.5 py-1.5 text-muted">
              No active nurse assigned
            </span>
          )}
        </div>
      </section>

      {banner && (
        <div className="rounded-xl border border-safe/35 bg-safe/15 p-3.5 text-sm text-ink flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-safe shrink-0" />
            {banner}
          </span>
          <button type="button" onClick={() => setBanner("")} className="text-xs text-primary hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-danger/35 bg-danger/15 p-3 text-sm text-danger">{error}</div>
      )}

      {/* Compact Filter Bar */}
      <section className="bg-card border border-border rounded-2xl p-3.5 shadow-sm">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-muted absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Search provider or nurse..."
              className="w-full rounded-lg border border-border pl-8 pr-3 py-1.5 text-sm bg-surface text-ink"
            />
          </div>

          <select
            value={specFilter}
            onChange={(e) => setSpecFilter(e.target.value)}
            aria-label="Care specialization"
            className="w-full rounded-lg border border-border px-3 py-1.5 text-sm bg-surface text-ink"
          >
            <option value="">All Specializations</option>
            {SPECIALIZATIONS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            value={shiftFilter}
            onChange={(e) => setShiftFilter(e.target.value)}
            aria-label="Shift type"
            className="w-full rounded-lg border border-border px-3 py-1.5 text-sm bg-surface text-ink"
          >
            <option value="">All Shift Modes</option>
            {SHIFT_TYPES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            value={localityFilter}
            onChange={(e) => setLocalityFilter(e.target.value)}
            aria-label="Bengaluru locality"
            className="w-full rounded-lg border border-border px-3 py-1.5 text-sm bg-surface text-ink"
          >
            <option value="">All Localities</option>
            {LOCALITIES.map((loc) => (
              <option key={loc} value={loc}>
                {loc}
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* Bengaluru Nursing Provider Cards */}
      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {clinics.map((clinic) => {
          const isConfirmedProvider = confirmedRequest?.clinic_id === clinic.id;
          const hasPendingForClinic = pendingRequest?.clinic_id === clinic.id;
          return (
            <article
              key={clinic.id}
              className={`rounded-2xl border bg-card p-4 sm:p-5 shadow-sm flex flex-col justify-between gap-4 transition-all ${
                isConfirmedProvider
                  ? "border-primary ring-2 ring-primary/20"
                  : "border-border hover:border-tiffany"
              }`}
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-base font-semibold text-ink leading-snug">{clinic.name}</h3>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-warn/15 border border-warn/30 text-warn text-xs font-semibold shrink-0">
                    <Star className="w-3 h-3 fill-current" />
                    {clinic.rating}
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {clinic.specializations.map((spec) => (
                    <span
                      key={spec}
                      className="text-[11px] px-2 py-0.5 rounded-md bg-tiffany-soft text-ink font-medium"
                    >
                      {spec}
                    </span>
                  ))}
                </div>

                <div className="text-xs text-muted space-y-1">
                  <div>{clinic.localities.join(" · ")}</div>
                  <div>
                    Lead: <span className="text-ink font-medium">{clinic.nurses[0]?.name}</span>
                  </div>
                </div>
              </div>

              <div className="space-y-2.5 pt-2.5 border-t border-border">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted">
                    Visit: <strong className="text-ink">₹{clinic.visiting_rate_inr}</strong>
                  </span>
                  <span className="text-muted">
                    24/7 Live-In: <strong className="text-ink">₹{clinic.live_in_rate_inr}/d</strong>
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => openBookingModal(clinic)}
                  className={`w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition-opacity hover:opacity-95 ${
                    isConfirmedProvider
                      ? "bg-safe text-white"
                      : "bg-primary text-white"
                  }`}
                >
                  {isConfirmedProvider
                    ? "Active · Book Another Shift"
                    : hasPendingForClinic
                    ? "Pending · Book Another"
                    : "Request Nurse"}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </article>
          );
        })}
      </section>

      {/* Sent Requests */}
      <section className="bg-card border border-border rounded-2xl p-4 sm:p-5 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Stethoscope className="w-4 h-4 text-primary" />
            <h3 className="font-semibold text-sm text-ink">
              Requests for {patient.full_name}
            </h3>
          </div>
          <button
            type="button"
            onClick={loadRequests}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-border text-xs font-medium text-ink hover:bg-surface"
          >
            <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>

        {requests.length === 0 ? (
          <p className="text-xs text-muted py-3 text-center">
            No nurse requests sent yet for {patient.full_name}.
          </p>
        ) : (
          <div className="space-y-3">
            {requests.map((req) => {
              const meta = STATUS_META[req.status] || STATUS_META.pending;
              const StatusIcon = meta.icon;
              return (
                <div
                  key={req.id}
                  className="rounded-xl border border-border bg-surface/60 p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 text-xs px-2.5 py-0.5 rounded-full border font-semibold ${meta.badge}`}
                      >
                        <StatusIcon className="w-3.5 h-3.5" />
                        {meta.label}
                      </span>
                      <span className="font-semibold text-sm text-ink">{req.nurse_name}</span>
                      <span className="text-xs text-muted">· {req.clinic_name}</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-primary" />
                        {req.locality}, Bengaluru
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-primary" />
                        Starts {req.start_date}
                      </span>
                      <span>
                        {req.shift_type} · <strong className="text-ink">₹{req.rate_inr}/{req.rate_unit}</strong>
                      </span>
                    </div>

                    {req.care_notes && <p className="text-xs text-muted">{req.care_notes}</p>}

                    {req.status === "confirmed" && (
                      <div className="mt-2 rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-900">
                        <strong>Confirmed by {req.responded_by || req.nurse_name}:</strong>{" "}
                        {req.response_note || "Assignment confirmed. Nurse-Assisted Mode is now active."}
                      </div>
                    )}

                    {req.status === "declined" && req.response_note && (
                      <div className="mt-2 rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-danger">
                        <strong>Nurse note:</strong> {req.response_note}
                      </div>
                    )}
                  </div>

                  {req.status === "pending" && (
                    <button
                      type="button"
                      disabled={cancellingId === req.id}
                      onClick={() => handleCancelRequest(req.id)}
                      className="px-3 py-1.5 rounded-lg border border-red-200 bg-card text-xs font-medium text-danger hover:bg-red-50 disabled:opacity-50 shrink-0"
                    >
                      {cancellingId === req.id ? "Cancelling..." : "Cancel Request"}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Configure Home-Care Assignment Modal (modeled on Screenshot #3) */}
      {activeClinic && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveClinic(null);
          }}
        >
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-border bg-card shadow-calm">
            <div className="bg-gradient-to-r from-[#0d6363] to-[#0a8782] text-white px-6 py-4 flex items-start justify-between gap-3">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-teal-100">
                  Configure Home-Care Assignment & Doctor Onboarding
                </div>
                <h3 className="text-lg font-semibold mt-0.5 flex items-center gap-2">
                  <Building2 className="w-4 h-4" />
                  {activeClinic.name}
                </h3>
                <p className="text-xs text-teal-50/90 mt-0.5">
                  {activeClinic.localities.join(", ")} (Bengaluru) · INC-Registered & Police Verified
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveClinic(null)}
                aria-label="Close booking modal"
                className="p-1 rounded-full hover:bg-white/20 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitRequest} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">Select Nurse from Clinic</label>
                  <select
                    value={selectedNurseId}
                    onChange={(e) => setSelectedNurseId(e.target.value)}
                    className="w-full rounded-xl border border-border px-3 py-2 text-sm bg-surface"
                    required
                  >
                    {activeClinic.nurses.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.name} ({n.credentials})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">Care Specialization</label>
                  <select
                    value={specialization}
                    onChange={(e) => setSpecialization(e.target.value)}
                    className="w-full rounded-xl border border-border px-3 py-2 text-sm bg-surface"
                    required
                  >
                    {activeClinic.specializations.map((spec) => (
                      <option key={spec} value={spec}>
                        {spec}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">Shift Type</label>
                  <select
                    value={shiftType}
                    onChange={(e) => setShiftType(e.target.value)}
                    className="w-full rounded-xl border border-border px-3 py-2 text-sm bg-surface"
                    required
                  >
                    {activeClinic.shift_types.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">Bengaluru Locality</label>
                  <select
                    value={locality}
                    onChange={(e) => setLocality(e.target.value)}
                    className="w-full rounded-xl border border-border px-3 py-2 text-sm bg-surface"
                    required
                  >
                    {activeClinic.localities.map((loc) => (
                      <option key={loc} value={loc}>
                        {loc}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-ink mb-1">Start Date</label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full rounded-xl border border-border px-3 py-2 text-sm bg-surface"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink mb-1">Care Notes & Clinical Priorities</label>
                <textarea
                  rows={3}
                  value={careNotes}
                  onChange={(e) => setCareNotes(e.target.value)}
                  className="w-full rounded-xl border border-border px-3 py-2 text-sm bg-surface"
                />
              </div>

              {/* Treating Doctors Directory */}
              <div className="rounded-xl border border-border bg-surface/60 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-ink">
                      Treating Doctors Directory (Synced to Nurse Portal)
                    </div>
                    <p className="text-[11px] text-muted">
                      Routed with your request so the nurse has one-tap contact details for clinical escalations.
                    </p>
                  </div>
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-semibold">
                    {doctors.length} Linked
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {doctors.map((doc, idx) => (
                    <div key={`${doc.name}-${idx}`} className="rounded-lg border border-border bg-card p-2.5 text-xs">
                      <div className="font-semibold text-ink">{doc.name}</div>
                      <div className="text-muted">
                        {doc.specialty} · {doc.phone}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-1">
                  <input
                    type="text"
                    value={newDocName}
                    onChange={(e) => setNewDocName(e.target.value)}
                    placeholder="Dr. Name"
                    className="rounded-lg border border-border px-2.5 py-1.5 text-xs bg-card"
                  />
                  <input
                    type="text"
                    value={newDocSpec}
                    onChange={(e) => setNewDocSpec(e.target.value)}
                    placeholder="Specialty"
                    className="rounded-lg border border-border px-2.5 py-1.5 text-xs bg-card"
                  />
                  <input
                    type="text"
                    value={newDocPhone}
                    onChange={(e) => setNewDocPhone(e.target.value)}
                    placeholder="+91 98450..."
                    className="rounded-lg border border-border px-2.5 py-1.5 text-xs bg-card"
                  />
                  <button
                    type="button"
                    onClick={handleAddDoctor}
                    className="inline-flex items-center justify-center gap-1 rounded-lg border border-primary text-primary text-xs font-medium px-2.5 py-1.5 hover:bg-primary-soft"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Doctor
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-border">
                <div className="text-xs text-muted flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-primary" />
                  Rate:{" "}
                  <strong className="text-ink">
                    {shiftType.includes("Live-In")
                      ? `₹${activeClinic.live_in_rate_inr} / day`
                      : `₹${activeClinic.visiting_rate_inr} / visit`}
                  </strong>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveClinic(null)}
                    className="px-4 py-2 rounded-xl border border-border text-xs font-medium text-muted hover:text-ink"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-primary text-white text-xs font-semibold hover:opacity-95 disabled:opacity-50"
                  >
                    {submitting ? "Sending Request..." : "Send Request to Nurse Portal →"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
