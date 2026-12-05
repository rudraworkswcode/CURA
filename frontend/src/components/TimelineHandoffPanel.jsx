import React, { useEffect, useState } from "react";
import { ClipboardList, Clock } from "lucide-react";
import { curaApi } from "../api/client";

export default function TimelineHandoffPanel({ patient, view = "timeline", refreshKey = 0, onDataMutated }) {
  const [events, setEvents] = useState([]);
  const [handoff, setHandoff] = useState(null);
  const [nurseName, setNurseName] = useState("");
  const [shiftLabel, setShiftLabel] = useState("");
  const [notes, setNotes] = useState("");
  const [tasksRaw, setTasksRaw] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function load() {
    setError("");
    try {
      if (view === "timeline") {
        const res = await curaApi.getTimeline(patient.id, 14);
        setEvents(res.events || []);
      } else {
        const res = await curaApi.getHandoff(patient.id);
        setHandoff(res);
      }
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    load();
  }, [patient.id, patient.nurse_assisted_mode, view, refreshKey]);

  async function handleHandoffSubmit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const pendingTasks = tasksRaw
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean);
      await curaApi.createHandoff(patient.id, {
        outgoing_nurse_name: nurseName,
        shift_label: shiftLabel,
        handoff_notes: notes,
        pending_tasks: pendingTasks,
      });
      setNotes("");
      setTasksRaw("");
      await load();
      onDataMutated();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (view === "timeline") {
    return (
      <section className="bg-card border-2 border-[#BE5103]/20 rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex items-center gap-2.5">
          <Clock className="w-5 h-5 text-[#BE5103]" />
          <h2 className="text-xl font-bold">Multi-Day Care Timeline</h2>
        </div>
        {error && <div className="text-sm font-semibold text-danger">{error}</div>}
        <div className="space-y-3">
          {events.length === 0 ? (
            <p className="text-sm text-muted py-5 text-center border-2 border-dashed border-[#BE5103]/25 rounded-xl">
              No events yet.
            </p>
          ) : (
            events.map((ev) => (
              <div
                key={ev.id}
                className="rounded-xl border-2 border-[#BE5103]/15 p-4 bg-surface flex flex-col sm:flex-row sm:justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`text-xs uppercase font-bold px-2.5 py-0.5 rounded-lg ${
                        ev.severity === "critical"
                          ? "bg-red-100 text-red-900"
                          : ev.severity === "warning"
                          ? "bg-[#FFF0E4] text-[#9A3F02]"
                          : "bg-orange-50 text-[#6E4E3A] border border-[#BE5103]/20"
                      }`}
                    >
                      {ev.event_type.replaceAll("_", " ")}
                    </span>
                    <span className="font-bold text-sm text-ink">{ev.title}</span>
                  </div>
                  <p className="text-sm text-muted">{ev.summary}</p>
                </div>
                <div className="sm:text-right text-xs text-muted whitespace-nowrap">
                  <div className="capitalize font-semibold text-ink">{ev.actor_role}</div>
                  <div>{new Date(ev.created_at).toLocaleString()}</div>
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <section className="bg-card border-2 border-[#BE5103]/20 rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex items-center gap-2.5">
          <ClipboardList className="w-5 h-5 text-[#BE5103]" />
          <h2 className="text-xl font-bold">Incoming Nurse Shift Handoff Summary</h2>
        </div>
        {error && (
          <div className="rounded-xl bg-red-50 border-2 border-red-300 p-3.5 text-sm font-semibold text-danger">
            {error}
          </div>
        )}
        {handoff?.auto_summary && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
            <div className="rounded-xl border border-border bg-surface p-3.5">
              <div className="text-xs text-muted font-medium">Dosage</div>
              <div className={`font-bold mt-1 ${handoff.auto_summary.dosage_locked ? "text-danger" : "text-safe"}`}>
                {handoff.auto_summary.dosage_locked ? "LOCKED" : "Unlocked"}
              </div>
            </div>
            <div className="rounded-xl border border-border bg-surface p-3.5">
              <div className="text-xs text-muted font-medium">Latest Vitals</div>
              <div className="font-bold mt-1 text-xs">
                {handoff.auto_summary.latest_vitals
                  ? `${handoff.auto_summary.latest_vitals.systolic_bp}/${handoff.auto_summary.latest_vitals.diastolic_bp} · ${handoff.auto_summary.latest_vitals.fasting_glucose_mg_dl}`
                  : "None"}
              </div>
            </div>
            <div className="rounded-xl border border-border bg-surface p-3.5">
              <div className="text-xs text-muted font-medium">Open Flags</div>
              <div className="font-bold mt-1">{handoff.auto_summary.unresolved_excipient_alerts_count}</div>
            </div>
          </div>
        )}

        <div className="space-y-3 pt-1">
          <h3 className="text-xs font-bold uppercase text-muted">Recent Shift Notes</h3>
          {(handoff?.recent_handoffs || []).length === 0 ? (
            <p className="text-sm text-muted">No handoff notes yet.</p>
          ) : (
            (handoff?.recent_handoffs || []).map((h) => (
              <div key={h.id} className="rounded-xl border-2 border-[#BE5103]/20 bg-surface p-4 text-sm space-y-2">
                <div className="flex flex-wrap justify-between gap-2 text-xs">
                  <span className="font-bold text-ink">
                    {h.outgoing_nurse_name} · {h.shift_label}
                  </span>
                  <span className="text-muted">{new Date(h.created_at).toLocaleString()}</span>
                </div>
                <p className="text-sm text-ink">{h.handoff_notes}</p>
                {h.pending_tasks?.length > 0 && (
                  <ul className="list-disc list-inside text-xs text-muted space-y-0.5">
                    {h.pending_tasks.map((t, idx) => (
                      <li key={idx}>{t}</li>
                    ))}
                  </ul>
                )}
              </div>
            ))
          )}
        </div>
      </section>

      <section className="bg-card border-2 border-[#BE5103]/20 rounded-2xl p-5 sm:p-6 shadow-sm">
        <h3 className="font-bold text-lg mb-4">Log Shift Handoff</h3>
        <form onSubmit={handleHandoffSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-semibold text-ink mb-1.5">Nurse Name</label>
            <input
              value={nurseName}
              onChange={(e) => setNurseName(e.target.value)}
              placeholder="Enter outgoing nurse name"
              className="cura-input"
              required
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-ink mb-1.5">Shift</label>
            <input
              value={shiftLabel}
              onChange={(e) => setShiftLabel(e.target.value)}
              placeholder="e.g. Morning Shift (08:00-16:00)"
              className="cura-input"
              required
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-ink mb-1.5">Notes</label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Summarize doses administered, symptoms, and observations..."
              className="cura-input min-h-[88px]"
              required
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-ink mb-1.5">Pending Tasks (one per line)</label>
            <textarea
              rows={2}
              value={tasksRaw}
              onChange={(e) => setTasksRaw(e.target.value)}
              placeholder="Enter pending tasks (one per line)"
              className="cura-input min-h-[72px]"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="cura-btn-primary w-full min-h-[50px] text-base"
          >
            {busy ? "Saving..." : "Submit Shift Handoff"}
          </button>
        </form>
      </section>
    </div>
  );
}
