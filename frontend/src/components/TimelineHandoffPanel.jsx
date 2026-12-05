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
      <section className="bg-card border border-border rounded-xl p-5 shadow-sm space-y-4">
        <div className="flex items-center gap-2">
          <Clock className="w-5 h-5 text-primary" />
          <h2 className="text-lg font-semibold">Multi-Day Care Timeline</h2>
        </div>
        {error && <div className="text-sm text-danger">{error}</div>}
        <div className="space-y-3">
          {events.length === 0 ? (
            <p className="text-sm text-muted">No care timeline events recorded yet.</p>
          ) : (
            events.map((ev) => (
              <div key={ev.id} className="rounded-lg border border-border p-3.5 bg-surface/50 flex justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span
                      className={`text-[11px] uppercase font-semibold px-2 py-0.5 rounded ${
                        ev.severity === "critical"
                          ? "bg-red-100 text-red-800"
                          : ev.severity === "warning"
                          ? "bg-amber-100 text-amber-900"
                          : "bg-slate-200 text-slate-800"
                      }`}
                    >
                      {ev.event_type.replaceAll("_", " ")}
                    </span>
                    <span className="font-semibold text-sm">{ev.title}</span>
                  </div>
                  <p className="text-xs text-muted">{ev.summary}</p>
                </div>
                <div className="text-right text-[11px] text-muted whitespace-nowrap">
                  <div className="capitalize font-medium">{ev.actor_role}</div>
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
      <section className="bg-card border border-border rounded-xl p-5 shadow-sm space-y-4">
        <div className="flex items-center gap-2">
          <ClipboardList className="w-5 h-5 text-primary" />
          <h2 className="text-lg font-semibold">Incoming Nurse Shift Handoff Summary</h2>
        </div>
        {error && <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-danger">{error}</div>}
        {handoff?.auto_summary && (
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-lg border border-border bg-surface p-3">
              <div className="text-muted">Dosage Status</div>
              <div className={`font-bold mt-1 ${handoff.auto_summary.dosage_locked ? "text-danger" : "text-safe"}`}>
                {handoff.auto_summary.dosage_locked ? "LOCKED" : "Active / Unlocked"}
              </div>
            </div>
            <div className="rounded-lg border border-border bg-surface p-3">
              <div className="text-muted">Latest Vitals</div>
              <div className="font-bold mt-1">
                {handoff.auto_summary.latest_vitals
                  ? `BP ${handoff.auto_summary.latest_vitals.systolic_bp}/${handoff.auto_summary.latest_vitals.diastolic_bp} · Glu ${handoff.auto_summary.latest_vitals.fasting_glucose_mg_dl}`
                  : "No readings"}
              </div>
            </div>
            <div className="rounded-lg border border-border bg-surface p-3">
              <div className="text-muted">Unresolved Excipient Alerts</div>
              <div className="font-bold mt-1">{handoff.auto_summary.unresolved_excipient_alerts_count}</div>
            </div>
            <div className="rounded-lg border border-border bg-surface p-3">
              <div className="text-muted">Active Refill Dispatches</div>
              <div className="font-bold mt-1">{handoff.auto_summary.active_refill_dispatches_count}</div>
            </div>
          </div>
        )}

        <div className="space-y-3 pt-2">
          <h3 className="text-xs font-semibold uppercase text-muted">Recent Shift Notes</h3>
          {(handoff?.recent_handoffs || []).map((h) => (
            <div key={h.id} className="rounded-lg border border-border p-3.5 text-sm space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="font-semibold">{h.outgoing_nurse_name} · {h.shift_label}</span>
                <span className="text-muted">{new Date(h.created_at).toLocaleString()}</span>
              </div>
              <p className="text-xs text-ink">{h.handoff_notes}</p>
              {h.pending_tasks?.length > 0 && (
                <ul className="list-disc list-inside text-xs text-muted">
                  {h.pending_tasks.map((t, idx) => (
                    <li key={idx}>{t}</li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      </section>

      <section className="bg-card border border-border rounded-xl p-5 shadow-sm">
        <h3 className="font-semibold text-base mb-4">Log Outgoing Shift Handoff</h3>
        <form onSubmit={handleHandoffSubmit} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-muted mb-1">Outgoing Nurse Name</label>
            <input
              value={nurseName}
              onChange={(e) => setNurseName(e.target.value)}
              placeholder="Enter outgoing nurse name"
              className="w-full rounded-lg border border-border px-3 py-2 text-sm"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-muted mb-1">Shift Label</label>
            <input
              value={shiftLabel}
              onChange={(e) => setShiftLabel(e.target.value)}
              placeholder="e.g. Morning Shift (08:00-16:00)"
              className="w-full rounded-lg border border-border px-3 py-2 text-sm"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-muted mb-1">Handoff Notes</label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Summarize doses administered, symptoms, and observations..."
              className="w-full rounded-lg border border-border px-3 py-2 text-sm"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-muted mb-1">Pending Tasks (one per line)</label>
            <textarea
              rows={2}
              value={tasksRaw}
              onChange={(e) => setTasksRaw(e.target.value)}
              placeholder="Enter pending tasks (one per line)"
              className="w-full rounded-lg border border-border px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="px-4 py-2 rounded-lg bg-primary text-white text-sm font-medium hover:opacity-90 disabled:opacity-50"
          >
            {busy ? "Saving..." : "Submit Shift Handoff"}
          </button>
        </form>
      </section>
    </div>
  );
}
