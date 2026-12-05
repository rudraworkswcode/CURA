import React, { useEffect, useState } from "react";
import { ExternalLink, HeartPulse, Lock, Stethoscope, UserCheck } from "lucide-react";
import { curaApi } from "./api/client";
import ExcipientPanel from "./components/ExcipientPanel";
import RefillPanel from "./components/RefillPanel";
import TelegramPreviewPanel from "./components/TelegramPreviewPanel";
import TimelineHandoffPanel from "./components/TimelineHandoffPanel";
import VitalsDriftPanel from "./components/VitalsDriftPanel";

export default function App() {
  const [patients, setPatients] = useState([]);
  const [selectedId, setSelectedId] = useState("");
  const [actorRole, setActorRole] = useState("caregiver");
  const [activeTab, setActiveTab] = useState("excipients");
  const [refreshKey, setRefreshKey] = useState(0);
  const [apiError, setApiError] = useState("");

  async function loadPatients(keepId = null) {
    try {
      setApiError("");
      const res = await curaApi.listPatients();
      const list = res.patients || [];
      setPatients(list);
      const nextId = keepId || selectedId || list[0]?.id || "";
      setSelectedId(nextId);
    } catch (err) {
      setApiError(`Backend unreachable at ${curaApi.baseUrl}: ${err.message}`);
    }
  }

  useEffect(() => {
    loadPatients();
  }, []);

  const patient = patients.find((p) => p.id === selectedId) || null;

  useEffect(() => {
    if (patient && !patient.nurse_assisted_mode) {
      if (actorRole === "nurse") setActorRole("caregiver");
      if (activeTab === "handoff") setActiveTab("excipients");
    }
  }, [patient?.id, patient?.nurse_assisted_mode]);

  async function handleToggleNurseMode() {
    if (!patient) return;
    await curaApi.updateCareMode(patient.id, !patient.nurse_assisted_mode, "caregiver");
    await loadPatients(patient.id);
    setRefreshKey((k) => k + 1);
  }

  function handleDataMutated() {
    loadPatients(patient?.id);
    setRefreshKey((k) => k + 1);
  }

  const tabs = [
    { id: "excipients", label: "Excipient Engine" },
    { id: "vitals", label: "Vitals & Drift" },
    { id: "timeline", label: "Care Timeline" },
    ...(patient?.nurse_assisted_mode ? [{ id: "handoff", label: "Shift Handoff" }] : []),
    { id: "refills", label: "Jan Aushadhi Refills" },
    { id: "telegram", label: "Telegram Preview" },
  ];

  return (
    <div className="min-h-screen bg-surface text-ink">
      {/* Top Bar */}
      <header className="bg-card border-b border-border sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-primary text-white flex items-center justify-center">
              <HeartPulse className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base font-bold leading-tight">CURA</h1>
              <p className="text-xs text-muted">Excipient-First Elder Care Co-Pilot</p>
            </div>
          </div>

          {patient && (
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <select
                value={patient.id}
                onChange={(e) => setSelectedId(e.target.value)}
                className="rounded-lg border border-border px-2.5 py-1.5 font-medium bg-white"
              >
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.full_name} ({p.age}, {p.city})
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={handleToggleNurseMode}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-medium ${
                  patient.nurse_assisted_mode
                    ? "bg-primary-soft border-primary text-primary"
                    : "bg-surface border-border text-muted"
                }`}
              >
                <Stethoscope className="w-3.5 h-3.5" />
                {patient.nurse_assisted_mode ? "Nurse-Assisted Mode: ON" : "Caregiver-Led Mode"}
              </button>

              <div className="inline-flex rounded-lg border border-border bg-surface p-0.5">
                <button
                  type="button"
                  onClick={() => setActorRole("caregiver")}
                  className={`px-2.5 py-1 rounded-md font-medium ${
                    actorRole === "caregiver" ? "bg-card text-ink shadow-sm" : "text-muted"
                  }`}
                >
                  Caregiver
                </button>
                <button
                  type="button"
                  disabled={!patient.nurse_assisted_mode}
                  onClick={() => setActorRole("nurse")}
                  className={`px-2.5 py-1 rounded-md font-medium disabled:opacity-40 ${
                    actorRole === "nurse" ? "bg-card text-ink shadow-sm" : "text-muted"
                  }`}
                >
                  Visiting Nurse
                </button>
              </div>

              <a
                href={curaApi.docsUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-primary hover:underline font-medium"
              >
                OpenAPI /docs <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          )}
        </div>
      </header>

      {/* Global Dosage Lock Alert */}
      {patient?.dosage_locked && (
        <div className="bg-danger text-white">
          <div className="max-w-6xl mx-auto px-4 py-2.5 flex items-center gap-2 text-sm font-medium">
            <Lock className="w-4 h-4 shrink-0" />
            <span>
              DOSAGE LOCKED for {patient.full_name}: {patient.dosage_lock_reason}. Awaiting unlock from{" "}
              {patient.doctor_name}.
            </span>
          </div>
        </div>
      )}

      <main className="max-w-6xl mx-auto px-4 py-6 space-y-5">
        {apiError && (
          <div className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-danger">
            {apiError}
          </div>
        )}

        {patient && (
          <>
            {/* Patient Quick Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted bg-card border border-border rounded-xl px-4 py-2.5">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1 text-ink font-semibold">
                  <UserCheck className="w-3.5 h-3.5 text-primary" />
                  {patient.full_name}
                </span>
                <span>Doctor: {patient.doctor_name}</span>
                <span>Caregiver: {patient.caregiver_name}</span>
              </div>
              <span>Synthetic Demo Profile · Zero Real PII</span>
            </div>

            {/* Navigation Tabs */}
            <nav className="flex flex-wrap gap-1.5 border-b border-border pb-2">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                    activeTab === tab.id
                      ? "bg-primary text-white"
                      : "text-muted hover:bg-card hover:text-ink"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </nav>

            {activeTab === "excipients" && (
              <ExcipientPanel patient={patient} actorRole={actorRole} onDataMutated={handleDataMutated} />
            )}
            {activeTab === "vitals" && (
              <VitalsDriftPanel patient={patient} actorRole={actorRole} onDataMutated={handleDataMutated} />
            )}
            {activeTab === "timeline" && (
              <TimelineHandoffPanel patient={patient} view="timeline" onDataMutated={handleDataMutated} />
            )}
            {activeTab === "handoff" && patient.nurse_assisted_mode && (
              <TimelineHandoffPanel patient={patient} view="handoff" onDataMutated={handleDataMutated} />
            )}
            {activeTab === "refills" && (
              <RefillPanel patient={patient} onDataMutated={handleDataMutated} />
            )}
            {activeTab === "telegram" && <TelegramPreviewPanel refreshKey={refreshKey} />}
          </>
        )}
      </main>
    </div>
  );
}
