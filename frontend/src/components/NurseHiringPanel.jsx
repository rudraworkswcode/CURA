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
    badge: "bg-[#FFF0E4] text-[#9A3F02] border-[#BE5103]/35",
    icon: Clock,
  },
  confirmed: {
    label: "Confirmed by Nurse",
    badge: "bg-emerald-100 text-emerald-900 border-emerald-300",
    icon: CheckCircle2,
  },
  declined: {
    label: "Declined by Nurse",
    badge: "bg-red-100 text-red-800 border-red-300",
    icon: XCircle,
  },
  cancelled: {
    label: "Cancelled",
    badge: "bg-stone-100 text-stone-700 border-stone-300",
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
      `BP & glucose checks for ${patient.full_name}; allergies: ${patient.allergies.join(", ") || "none"}.`,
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
      setBanner(`Request sent to ${created.clinic_name} (${created.nurse_name}).`);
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
        response_note: "Cancelled by caregiver.",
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
    <div className="space-y-6">
      {/* Compact Burnt-Orange Assignment Banner */}
      <section className="rounded-2xl bg-gradient-to-r from-[#9A3F02] via-[#BE5103] to-[#CC5500] text-white p-5 sm:p-6 shadow-md">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#FFD2B3]">
              <MapPin className="w-4 h-4" />
              Bengaluru Nursing Clinics
            </div>
            <h2 className="text-2xl font-bold tracking-tight">Hire a Visiting Nurse</h2>
          </div>

          <div className="rounded-xl bg-white/15 backdrop-blur-sm border border-white/25 px-4 py-3.5 min-w-[260px] space-y-2">
            {confirmedRequest ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-sm">{confirmedRequest.nurse_name}</span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/30 text-white text-xs font-bold">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Confirmed
                  </span>
                </div>
                <div className="text-xs text-[#FFE5D1]">
                  {confirmedRequest.clinic_name} · {confirmedRequest.locality}
                </div>
                {onOpenExcipientTab && (
                  <button
                    type="button"
                    onClick={onOpenExcipientTab}
                    className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-white text-[#9A3F02] hover:bg-[#FFF0E4] text-sm font-bold transition-colors"
                  >
                    Open Excipient Engine →
                  </button>
                )}
              </>
            ) : pendingRequest ? (
              <>
                <div className="font-bold text-sm">{pendingRequest.nurse_name}</div>
                <div className="text-xs text-[#FFE5D1]">
                  {pendingRequest.clinic_name} · {pendingRequest.locality}
                </div>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/20 text-white text-xs font-bold">
                  <Clock className="w-3.5 h-3.5" /> Pending Confirmation
                </span>
              </>
            ) : (
              <div className="text-sm font-semibold text-[#FFE5D1]">No active nurse assigned</div>
            )}
          </div>
        </div>
      </section>

      {banner && (
        <div className="rounded-xl border-2 border-emerald-300 bg-emerald-50 p-4 text-sm font-semibold text-emerald-900 flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-safe shrink-0" />
            {banner}
          </span>
          <button
            type="button"
            onClick={() => setBanner("")}
            className="min-h-[38px] px-3 py-1 rounded-lg border border-emerald-400 text-xs font-bold text-emerald-900 hover:bg-emerald-100"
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

      {/* Search & Filter Controls */}
      <section className="bg-card border-2 border-[#BE5103]/20 rounded-2xl p-4 sm:p-5 shadow-sm space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div>
            <label className="block text-xs font-bold text-muted mb-1.5">Search</label>
            <div className="relative">
              <Search className="w-4 h-4 text-[#BE5103] absolute left-3.5 top-3.5 pointer-events-none" />
              <input
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Nightingales, Portea, Anvayaa..."
                className="cura-input pl-10"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-muted mb-1.5">Specialization</label>
            <select
              value={specFilter}
              onChange={(e) => setSpecFilter(e.target.value)}
              className="cura-input"
            >
              <option value="">All Specializations</option>
              {SPECIALIZATIONS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-muted mb-1.5">Shift</label>
            <select
              value={shiftFilter}
              onChange={(e) => setShiftFilter(e.target.value)}
              className="cura-input"
            >
              <option value="">All Shift Modes</option>
              {SHIFT_TYPES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-muted mb-1.5">Locality</label>
            <select
              value={localityFilter}
              onChange={(e) => setLocalityFilter(e.target.value)}
              className="cura-input"
            >
              <option value="">All Localities</option>
              {LOCALITIES.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="text-xs font-semibold text-muted text-right">
          Showing {clinics.length} of 3 verified Bengaluru clinics
        </div>
      </section>

      {/* 3 Bengaluru Clinic Cards */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {clinics.map((clinic) => {
          const isConfirmedProvider = confirmedRequest?.clinic_id === clinic.id;
          const hasPendingForClinic = pendingRequest?.clinic_id === clinic.id;
          return (
            <article
              key={clinic.id}
              className={`rounded-2xl border-2 bg-card p-5 shadow-sm flex flex-col justify-between gap-4 transition-all ${
                isConfirmedProvider
                  ? "border-[#BE5103] ring-2 ring-[#BE5103]/20"
                  : "border-[#BE5103]/20 hover:border-[#BE5103]"
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-lg font-bold text-ink leading-snug">{clinic.name}</h3>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FFF0E4] border border-[#BE5103]/30 text-[#9A3F02] text-xs font-bold shrink-0">
                    <Star className="w-3.5 h-3.5 fill-[#CC5500] text-[#CC5500]" />
                    {clinic.rating}
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {clinic.specializations.map((spec) => (
                    <span
                      key={spec}
                      className="text-xs px-2.5 py-1 rounded-lg bg-[#FFF0E4] text-[#9A3F02] font-semibold"
                    >
                      {spec}
                    </span>
                  ))}
                </div>

                <div className="text-sm text-muted space-y-1">
                  <div>
                    <strong className="text-ink">Areas:</strong> {clinic.localities.join(", ")}
                  </div>
                  <div>
                    <strong className="text-ink">Lead:</strong> {clinic.nurses[0]?.name}
                  </div>
                </div>
              </div>

              <div className="space-y-3 pt-3 border-t border-border">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted">
                    Visit: <strong className="text-ink">₹{clinic.visiting_rate_inr}</strong>
                  </span>
                  <span className="text-muted">
                    24/7: <strong className="text-ink">₹{clinic.live_in_rate_inr}/day</strong>
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => openBookingModal(clinic)}
                  className="cura-btn-primary w-full min-h-[48px]"
                >
                  {isConfirmedProvider
                    ? "Active · Book Another Slot"
                    : hasPendingForClinic
                    ? "Pending · Book Another Slot"
                    : "Select & Configure Request"}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </article>
          );
        })}
      </section>

      {/* Sent Requests List */}
      <section className="bg-card border-2 border-[#BE5103]/20 rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Stethoscope className="w-5 h-5 text-[#BE5103]" />
            <h3 className="font-bold text-lg text-ink">
              Sent Requests · {patient.full_name}
            </h3>
          </div>
          <button
            type="button"
            onClick={loadRequests}
            disabled={loading}
            className="cura-btn-secondary"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            Refresh Status
          </button>
        </div>

        {requests.length === 0 ? (
          <p className="text-sm text-muted py-6 text-center border-2 border-dashed border-[#BE5103]/25 rounded-xl">
            No requests sent yet.
          </p>
        ) : (
          <div className="space-y-3">
            {requests.map((req) => {
              const meta = STATUS_META[req.status] || STATUS_META.pending;
              const StatusIcon = meta.icon;
              return (
                <div
                  key={req.id}
                  className="rounded-xl border-2 border-[#BE5103]/20 bg-surface p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs px-3 py-1 rounded-lg border font-bold ${meta.badge}`}
                      >
                        <StatusIcon className="w-4 h-4" />
                        {meta.label}
                      </span>
                      <span className="font-bold text-base text-ink">{req.nurse_name}</span>
                      <span className="text-sm text-muted">· {req.clinic_name}</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 text-sm text-muted">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-4 h-4 text-[#BE5103]" />
                        {req.locality}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-4 h-4 text-[#BE5103]" />
                        {req.start_date}
                      </span>
                      <span>
                        {req.shift_type} · <strong className="text-ink">₹{req.rate_inr}/{req.rate_unit}</strong>
                      </span>
                    </div>

                    {req.status === "confirmed" && req.response_note && (
                      <div className="rounded-lg bg-emerald-50 border border-emerald-300 px-3 py-2 text-sm text-emerald-900">
                        <strong>{req.responded_by || req.nurse_name}:</strong> {req.response_note}
                      </div>
                    )}

                    {req.status === "declined" && req.response_note && (
                      <div className="rounded-lg bg-red-50 border border-red-300 px-3 py-2 text-sm text-danger">
                        <strong>Note:</strong> {req.response_note}
                      </div>
                    )}
                  </div>

                  {req.status === "pending" && (
                    <button
                      type="button"
                      disabled={cancellingId === req.id}
                      onClick={() => handleCancelRequest(req.id)}
                      className="cura-btn-danger shrink-0"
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

      {/* Configure Request Modal */}
      {activeClinic && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveClinic(null);
          }}
        >
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border-2 border-[#BE5103]/30 bg-card shadow-xl">
            <div className="bg-gradient-to-r from-[#9A3F02] to-[#CC5500] text-white px-6 py-4 flex items-center justify-between gap-3">
              <h3 className="text-lg font-bold flex items-center gap-2">
                <Building2 className="w-5 h-5" />
                {activeClinic.name}
              </h3>
              <button
                type="button"
                onClick={() => setActiveClinic(null)}
                aria-label="Close booking modal"
                className="w-10 h-10 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitRequest} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-ink mb-1.5">Nurse</label>
                  <select
                    value={selectedNurseId}
                    onChange={(e) => setSelectedNurseId(e.target.value)}
                    className="cura-input"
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
                  <label className="block text-sm font-semibold text-ink mb-1.5">Specialization</label>
                  <select
                    value={specialization}
                    onChange={(e) => setSpecialization(e.target.value)}
                    className="cura-input"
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
                  <label className="block text-sm font-semibold text-ink mb-1.5">Shift Type</label>
                  <select
                    value={shiftType}
                    onChange={(e) => setShiftType(e.target.value)}
                    className="cura-input"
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
                  <label className="block text-sm font-semibold text-ink mb-1.5">Locality</label>
                  <select
                    value={locality}
                    onChange={(e) => setLocality(e.target.value)}
                    className="cura-input"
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
                  <label className="block text-sm font-semibold text-ink mb-1.5">Start Date</label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="cura-input"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-ink mb-1.5">Care Notes</label>
                <textarea
                  rows={2}
                  value={careNotes}
                  onChange={(e) => setCareNotes(e.target.value)}
                  className="cura-input min-h-[76px]"
                />
              </div>

              {/* Treating Doctors */}
              <div className="rounded-xl border-2 border-[#BE5103]/20 bg-surface p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-ink">Linked Doctors</span>
                  <span className="text-xs px-2.5 py-0.5 rounded-lg bg-[#FFF0E4] text-[#9A3F02] font-bold">
                    {doctors.length}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {doctors.map((doc, idx) => (
                    <div key={`${doc.name}-${idx}`} className="rounded-lg border border-border bg-card p-2.5 text-xs">
                      <div className="font-bold text-ink">{doc.name}</div>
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
                    className="cura-input min-h-[42px] text-xs"
                  />
                  <input
                    type="text"
                    value={newDocSpec}
                    onChange={(e) => setNewDocSpec(e.target.value)}
                    placeholder="Specialty"
                    className="cura-input min-h-[42px] text-xs"
                  />
                  <input
                    type="text"
                    value={newDocPhone}
                    onChange={(e) => setNewDocPhone(e.target.value)}
                    placeholder="+91 98450..."
                    className="cura-input min-h-[42px] text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleAddDoctor}
                    className="cura-btn-secondary min-h-[42px] px-3 text-xs"
                  >
                    <Plus className="w-4 h-4" /> Add Doctor
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-border">
                <div className="text-base font-bold text-ink">
                  {shiftType.includes("Live-In")
                    ? `₹${activeClinic.live_in_rate_inr} / day`
                    : `₹${activeClinic.visiting_rate_inr} / visit`}
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setActiveClinic(null)}
                    className="cura-btn-secondary"
                  >
                    Cancel
                  </button>
                  <button type="submit" disabled={submitting} className="cura-btn-primary">
                    {submitting ? "Sending..." : "Send Request to Nurse Portal →"}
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
