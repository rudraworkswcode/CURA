import React, { useEffect, useMemo, useState } from "react";
import {
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Languages,
  MapPin,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Stethoscope,
  X,
} from "lucide-react";
import { curaApi } from "../api/client";

const SPECIALTY_FILTERS = [
  { id: "", label: "All Specialties" },
  { id: "Diabetes", label: "Diabetes & Hypertension" },
  { id: "Post-Hospitalization", label: "Post-Hospitalization" },
  { id: "Polypharmacy", label: "Polypharmacy & NTI" },
  { id: "Live-in", label: "24-Hour Live-in" },
];

function computeEstimate(nurse, shiftType, durationDays) {
  if (!nurse) return 0;
  const days = Math.max(1, Number(durationDays) || 1);
  const s = (shiftType || "").toLowerCase();
  if (s.includes("single") || s.includes("visit")) {
    return nurse.visit_rate_inr * days;
  }
  if (s.includes("24") || s.includes("live-in")) {
    return Math.round(nurse.rate_per_shift_inr * 2.2) * days;
  }
  return nurse.rate_per_shift_inr * days;
}

export default function NurseMarketplacePanel({ patient, caregiverName, onDataMutated, onOpenHandoff }) {
  const [homes, setHomes] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [cityFilter, setCityFilter] = useState(patient.city || "");
  const [specialtyFilter, setSpecialtyFilter] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [statusNotice, setStatusNotice] = useState("");

  // Booking modal state
  const [bookingTarget, setBookingTarget] = useState(null); // { home, nurse }
  const [shiftType, setShiftType] = useState("Morning Shift (08:00-16:00)");
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [durationDays, setDurationDays] = useState(7);
  const [notes, setNotes] = useState("");
  const [enableNurseMode, setEnableNurseMode] = useState(!patient.nurse_assisted_mode);
  const [bookingBusy, setBookingBusy] = useState(false);
  const [cancellingId, setCancellingId] = useState("");

  async function loadMarketplace() {
    setLoading(true);
    setError("");
    try {
      const [homesRes, bookingsRes] = await Promise.all([
        curaApi.listNursingHomes(),
        curaApi.listNurseBookings(patient.id),
      ]);
      setHomes(homesRes.nursing_homes || []);
      setBookings(bookingsRes.bookings || []);
    } catch (err) {
      setError(err.message || "Could not load nursing home marketplace.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setCityFilter(patient.city || "");
    setEnableNurseMode(!patient.nurse_assisted_mode);
    setStatusNotice("");
    loadMarketplace();
  }, [patient.id]);

  const cities = useMemo(() => {
    const unique = Array.from(new Set(homes.map((h) => h.city)));
    return unique;
  }, [homes]);

  const filteredHomes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const spec = specialtyFilter.trim().toLowerCase();
    const city = cityFilter.trim().toLowerCase();

    return homes.filter((home) => {
      if (city && home.city.toLowerCase() !== city) return false;
      if (spec) {
        const specHaystack = [
          ...home.specialties,
          ...home.nurses.flatMap((n) => n.specialties),
        ]
          .join(" ")
          .toLowerCase();
        if (!specHaystack.includes(spec)) return false;
      }
      if (q) {
        const haystack = [
          home.name,
          home.city,
          home.locality,
          home.accreditation,
          ...home.specialties,
          ...home.nurses.map((n) => `${n.full_name} ${n.qualification} ${n.specialties.join(" ")}`),
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [homes, cityFilter, specialtyFilter, searchQuery]);

  function openBookingModal(home, nurse) {
    setBookingTarget({ home, nurse });
    setShiftType(nurse.shift_options?.[0] || "Morning Shift (08:00-16:00)");
    setDurationDays(nurse.shift_options?.[0]?.toLowerCase().includes("visit") ? 1 : 7);
    setNotes("");
    setEnableNurseMode(!patient.nurse_assisted_mode);
    setError("");
  }

  async function handleConfirmBooking(e) {
    e.preventDefault();
    if (!bookingTarget) return;
    setBookingBusy(true);
    setError("");
    setStatusNotice("");
    try {
      const created = await curaApi.createNurseBooking(patient.id, {
        nursing_home_id: bookingTarget.home.id,
        nurse_id: bookingTarget.nurse.id,
        caregiver_name: caregiverName || patient.caregiver_name,
        shift_type: shiftType,
        start_date: startDate,
        duration_days: Number(durationDays),
        notes: notes.trim() || null,
        enable_nurse_assisted_mode: enableNurseMode,
      });
      setBookings((prev) => [created, ...prev]);
      setBookingTarget(null);
      setStatusNotice(
        `Booked ${created.nurse_name} from ${created.nursing_home_name} (${created.shift_type}, starting ${created.start_date}).`,
      );
      onDataMutated();
    } catch (err) {
      setError(err.message || "Could not complete nurse booking.");
    } finally {
      setBookingBusy(false);
    }
  }

  async function handleCancelBooking(bookingId) {
    setCancellingId(bookingId);
    setError("");
    try {
      const updated = await curaApi.cancelNurseBooking(patient.id, bookingId);
      setBookings((prev) => prev.map((b) => (b.id === bookingId ? updated : b)));
      setStatusNotice(`Booking for ${updated.nurse_name} has been cancelled.`);
    } catch (err) {
      setError(err.message || "Failed to cancel booking.");
    } finally {
      setCancellingId("");
    }
  }

  const activeBookings = bookings.filter((b) => b.status === "confirmed");

  return (
    <div className="space-y-6">
      {/* Marketplace Header + Filters */}
      <section className="bg-card border border-border rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.14em] font-semibold text-burnt">
              <Sparkles className="w-3.5 h-3.5" /> Verified Nursing Home Network
            </div>
            <h2 className="text-xl font-semibold text-ink">
              Nursing Homes &amp; Visiting Nurse Marketplace
            </h2>
            <p className="text-xs sm:text-sm text-muted max-w-2xl">
              Compare accredited elder-care nursing homes, review verified nurses’ clinical specialties and shift
              rates, and book home care directly into {patient.full_name}’s care plan.
            </p>
          </div>
          <div className="rounded-xl border border-border bg-surface px-3.5 py-2.5 text-xs space-y-0.5">
            <div className="text-muted">Booking for Patient</div>
            <div className="font-semibold text-ink">
              {patient.full_name} · {patient.city} ({patient.pincode})
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-1">
          <div className="md:col-span-6 relative">
            <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search nursing home, locality, nurse name, or specialty..."
              className="w-full rounded-xl border border-border bg-surface pl-9 pr-3 py-2 text-sm text-ink focus:outline-none focus:border-tiffany-deep"
            />
          </div>

          <div className="md:col-span-3">
            <select
              value={cityFilter}
              onChange={(e) => setCityFilter(e.target.value)}
              aria-label="Filter by city"
              className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-ink"
            >
              <option value="">All Cities ({homes.length})</option>
              {cities.map((c) => (
                <option key={c} value={c}>
                  {c} {c === patient.city ? "(Patient City)" : ""}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3">
            <select
              value={specialtyFilter}
              onChange={(e) => setSpecialtyFilter(e.target.value)}
              aria-label="Filter by specialty"
              className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-ink"
            >
              {SPECIALTY_FILTERS.map((sf) => (
                <option key={sf.id || "all"} value={sf.id}>
                  {sf.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {statusNotice && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-900 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{statusNotice}</span>
            </div>
            {patient.nurse_assisted_mode && onOpenHandoff && (
              <button
                type="button"
                onClick={onOpenHandoff}
                className="text-xs font-semibold underline hover:opacity-80"
              >
                Open Shift Handoff
              </button>
            )}
          </div>
        )}

        {error && (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-danger">
            {error}
          </div>
        )}
      </section>

      {/* Active Nurse Bookings Strip */}
      {bookings.length > 0 && (
        <section className="bg-card border border-border rounded-2xl p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-primary" />
              <h3 className="font-semibold text-base text-ink">
                Booked Nurses for {patient.full_name}
              </h3>
            </div>
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-tiffany-soft text-ink font-medium">
              {activeBookings.length} active
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {bookings.map((b) => (
              <div
                key={b.id}
                className="rounded-xl border border-border bg-surface/65 p-3.5 flex flex-col justify-between gap-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-sm text-ink">{b.nurse_name}</div>
                    <div className="text-xs text-muted">{b.nursing_home_name}</div>
                  </div>
                  <span
                    className={`text-[11px] uppercase font-semibold px-2 py-0.5 rounded-full ${
                      b.status === "confirmed"
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-slate-200 text-slate-700"
                    }`}
                  >
                    {b.status}
                  </span>
                </div>

                <div className="text-xs text-muted flex flex-wrap gap-x-3 gap-y-1">
                  <span>{b.shift_type}</span>
                  <span>· Starts {b.start_date}</span>
                  <span>· {b.duration_days} day(s)</span>
                  <span className="font-semibold text-ink">
                    · ₹{b.estimated_total_inr.toLocaleString("en-IN")}
                  </span>
                </div>

                {b.notes && <p className="text-xs text-muted italic">"{b.notes}"</p>}

                {b.status === "confirmed" && (
                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      disabled={cancellingId === b.id}
                      onClick={() => handleCancelBooking(b.id)}
                      className="text-xs px-2.5 py-1 rounded-lg border border-red-200 bg-card text-danger hover:bg-red-50 disabled:opacity-50"
                    >
                      {cancellingId === b.id ? "Cancelling..." : "Cancel Booking"}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Nursing Homes Grid */}
      {loading ? (
        <div className="bg-card border border-border rounded-2xl p-8 text-center text-sm text-muted">
          Loading verified nursing homes and visiting nurses...
        </div>
      ) : filteredHomes.length === 0 ? (
        <div className="bg-card border border-dashed border-border rounded-2xl p-8 text-center space-y-2">
          <p className="text-sm font-medium text-ink">No nursing homes matched your filters.</p>
          <button
            type="button"
            onClick={() => {
              setCityFilter("");
              setSpecialtyFilter("");
              setSearchQuery("");
            }}
            className="text-xs font-semibold text-primary hover:underline"
          >
            Reset filters to view all nursing homes
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {filteredHomes.map((home) => (
            <article
              key={home.id}
              className="bg-card border border-border rounded-2xl p-5 sm:p-6 shadow-sm space-y-4"
            >
              {/* Nursing Home Header */}
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 text-base sm:text-lg font-semibold text-ink">
                      <Building2 className="w-4 h-4 text-primary shrink-0" />
                      {home.name}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-tiffany-soft text-ink border border-tiffany/50">
                      <ShieldCheck className="w-3 h-3 text-primary" />
                      {home.accreditation}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-primary" />
                      {home.locality}, {home.city} ({home.pincode}) · {home.distance_km} km away
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-primary" />
                      {home.response_sla}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {home.specialties.map((spec) => (
                      <span
                        key={spec}
                        className="text-[11px] px-2.5 py-0.5 rounded-full bg-surface border border-border text-muted font-medium"
                      >
                        {spec}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="flex sm:flex-col items-center sm:items-end justify-between w-full sm:w-auto gap-1">
                  <div className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-1 text-xs font-semibold text-amber-900">
                    <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                    {home.rating} <span className="font-normal text-amber-800">({home.review_count})</span>
                  </div>
                  <div className="text-right">
                    <span className="text-xs text-muted">From </span>
                    <span className="text-sm font-bold text-ink">₹{home.starting_rate_inr}</span>
                    <span className="text-xs text-muted"> / shift</span>
                  </div>
                </div>
              </div>

              {/* Facility Highlights */}
              <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted">
                {home.highlights.map((hl) => (
                  <span key={hl} className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-primary shrink-0" />
                    {hl}
                  </span>
                ))}
              </div>

              {/* Nurses Roster inside this Nursing Home */}
              <div className="space-y-2.5">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-muted">
                  Available Verified Nurses ({home.nurses.length})
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {home.nurses.map((nurse) => (
                    <div
                      key={nurse.id}
                      className="rounded-xl border border-border bg-surface/65 p-4 flex flex-col justify-between gap-3 hover:border-tiffany transition-colors"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <div className="w-9 h-9 rounded-full bg-tiffany-soft text-primary flex items-center justify-center shrink-0">
                              <Stethoscope className="w-4 h-4" />
                            </div>
                            <div>
                              <div className="font-semibold text-sm text-ink">{nurse.full_name}</div>
                              <div className="text-xs text-muted">{nurse.qualification}</div>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="text-sm font-bold text-ink">₹{nurse.rate_per_shift_inr}</div>
                            <div className="text-[11px] text-muted">per 8h shift</div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
                          <span>{nurse.experience_years} yrs exp</span>
                          <span className="inline-flex items-center gap-1">
                            <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                            {nurse.rating}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Languages className="w-3 h-3 text-primary" />
                            {nurse.languages.join(", ")}
                          </span>
                        </div>

                        <div className="flex flex-wrap gap-1">
                          {nurse.specialties.map((sp) => (
                            <span
                              key={sp}
                              className="text-[11px] px-2 py-0.5 rounded-full bg-card border border-border text-ink"
                            >
                              {sp}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/70">
                        <span className="text-[11px] text-muted">
                          Single visit: ₹{nurse.visit_rate_inr} · {nurse.shift_options.length} shift options
                        </span>
                        <button
                          type="button"
                          onClick={() => openBookingModal(home, nurse)}
                          className="px-3.5 py-1.5 rounded-full bg-burnt text-white text-xs font-semibold hover:opacity-95 transition-opacity"
                        >
                          Book Nurse
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Booking Modal */}
      {bookingTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="nurse-booking-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setBookingTarget(null);
          }}
        >
          <div className="w-full max-w-lg rounded-3xl border border-border bg-card p-6 shadow-calm space-y-5 relative">
            <button
              type="button"
              onClick={() => setBookingTarget(null)}
              aria-label="Close booking dialog"
              className="absolute top-5 right-5 w-8 h-8 rounded-full border border-border flex items-center justify-center text-muted hover:text-ink"
            >
              <X className="w-4 h-4" />
            </button>

            <div>
              <div className="text-[11px] uppercase tracking-[0.14em] text-burnt font-semibold">
                {bookingTarget.home.name}
              </div>
              <h3 id="nurse-booking-title" className="text-xl font-semibold text-ink mt-1">
                Book {bookingTarget.nurse.full_name}
              </h3>
              <p className="text-xs text-muted mt-0.5">
                {bookingTarget.nurse.qualification} · {bookingTarget.home.locality}, {bookingTarget.home.city}
              </p>
            </div>

            <form onSubmit={handleConfirmBooking} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-muted mb-1">Shift / Visit Type</label>
                <select
                  value={shiftType}
                  onChange={(e) => setShiftType(e.target.value)}
                  className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-ink"
                >
                  {bookingTarget.nurse.shift_options.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">Start Date</label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-ink"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted mb-1">Duration (Days / Visits)</label>
                  <input
                    type="number"
                    min={1}
                    max={90}
                    value={durationDays}
                    onChange={(e) => setDurationDays(e.target.value)}
                    className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-ink"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-muted mb-1">
                  Care Instructions (optional)
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Check fasting glucose at 7:30 AM and verify Thyronorm timing..."
                  className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-ink"
                />
              </div>

              <label className="flex items-start gap-2.5 rounded-xl border border-border bg-surface/70 p-3 text-xs text-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={enableNurseMode}
                  onChange={(e) => setEnableNurseMode(e.target.checked)}
                  className="mt-0.5 rounded border-border"
                />
                <span>
                  Enable <strong>Nurse-Assisted Mode</strong> for {patient.full_name} so{" "}
                  {bookingTarget.nurse.full_name} can log shift vitals and write Shift Handoffs.
                </span>
              </label>

              <div className="flex items-center justify-between rounded-xl bg-tiffany-soft/60 border border-tiffany/50 px-4 py-3">
                <span className="text-xs text-muted">Estimated Total</span>
                <span className="text-lg font-bold text-ink">
                  ₹{computeEstimate(bookingTarget.nurse, shiftType, durationDays).toLocaleString("en-IN")}
                </span>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setBookingTarget(null)}
                  className="px-4 py-2 rounded-full border border-border text-xs font-medium text-muted hover:text-ink"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={bookingBusy}
                  className="px-5 py-2 rounded-full bg-burnt text-white text-xs font-semibold hover:opacity-95 disabled:opacity-50"
                >
                  {bookingBusy ? "Confirming..." : "Confirm Nurse Booking"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
