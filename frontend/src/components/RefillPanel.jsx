import React, { useEffect, useState } from "react";
import { MapPin, Truck } from "lucide-react";
import { curaApi } from "../api/client";

export default function RefillPanel({ patient, refreshKey = 0, onDataMutated }) {
  const [dispatches, setDispatches] = useState([]);
  const [medsText, setMedsText] = useState("");
  const [stockDays, setStockDays] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function loadRefills() {
    try {
      const res = await curaApi.listRefills(patient.id);
      setDispatches(res.dispatches || []);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    loadRefills();
  }, [patient.id, refreshKey]);

  async function handleDispatch(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const meds = medsText
        .split(",")
        .map((m) => m.trim())
        .filter(Boolean);
      await curaApi.dispatchRefill(patient.id, {
        medications_requested: meds,
        stock_days_remaining: Number(stockDays),
      });
      await loadRefills();
      onDataMutated();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <section className="bg-card border border-border rounded-xl p-5 shadow-sm">
        <div className="flex items-center gap-2 mb-3">
          <Truck className="w-5 h-5 text-primary" />
          <h2 className="text-lg font-semibold">Jan Aushadhi Volunteer Refill Dispatch</h2>
        </div>
        <p className="text-xs text-muted mb-4">
          Matches the nearest verified community volunteer via Haversine distance and sends a Telegram pickup request for the nearest PMBJP Jan Aushadhi Kendra.
        </p>

        <form onSubmit={handleDispatch} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-muted mb-1">
              Medications to Refill (comma-separated)
            </label>
            <input
              value={medsText}
              onChange={(e) => setMedsText(e.target.value)}
              placeholder="Enter medications to refill"
              className="w-full rounded-lg border border-border px-3 py-2 text-sm"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-muted mb-1">Stock Days Remaining</label>
            <input
              type="number"
              min={0}
              max={30}
              value={stockDays}
              onChange={(e) => setStockDays(e.target.value)}
              placeholder="Days left"
              className="w-full rounded-lg border border-border px-3 py-2 text-sm"
              required
            />
          </div>
          {error && <div className="text-sm text-danger">{error}</div>}
          <button
            type="submit"
            disabled={busy}
            className="px-4 py-2 rounded-lg bg-primary text-white text-sm font-medium hover:opacity-90 disabled:opacity-50"
          >
            {busy ? "Dispatching..." : "Dispatch Nearest Verified Volunteer"}
          </button>
        </form>
      </section>

      <section className="bg-card border border-border rounded-xl p-5 shadow-sm space-y-3">
        <h3 className="font-semibold text-base">Active & Past Dispatches</h3>
        {dispatches.length === 0 ? (
          <p className="text-sm text-muted">No refill dispatches yet for {patient.full_name}.</p>
        ) : (
          dispatches.map((d) => (
            <div key={d.dispatch_id} className="rounded-lg border border-border p-3.5 bg-surface/60 text-sm space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-semibold">{d.volunteer.full_name} (Verified)</span>
                <span className="text-xs px-2 py-0.5 rounded bg-teal-100 text-teal-800 font-medium">
                  {d.distance_km} km · {d.status}
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-xs text-muted">
                <MapPin className="w-3.5 h-3.5" />
                <span>{d.volunteer.nearest_jan_aushadhi_kendra}</span>
              </div>
              <div className="text-xs">Medications: {d.medications_requested.join(", ")}</div>
            </div>
          ))
        )}
      </section>
    </div>
  );
}
