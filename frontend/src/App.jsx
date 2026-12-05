import React, { useEffect, useState } from "react";
import {
  ExternalLink,
  Lock,
  LogOut,
  Moon,
  Plus,
  Stethoscope,
  Sun,
  UserCheck,
} from "lucide-react";
import { curaApi } from "./api/client";
import AuthModal, { updateRegisteredProfile } from "./components/AuthModal";
import { CuraWordmark } from "./components/CuraLogoMark";
import ExcipientPanel from "./components/ExcipientPanel";
import LandingPage from "./components/LandingPage";
import NurseMarketplacePanel from "./components/NurseMarketplacePanel";
import PatientOnboarding from "./components/PatientOnboarding";
import RefillPanel from "./components/RefillPanel";
import TelegramPreviewPanel from "./components/TelegramPreviewPanel";
import TimelineHandoffPanel from "./components/TimelineHandoffPanel";
import VitalsDriftPanel from "./components/VitalsDriftPanel";

const SESSION_STORAGE_KEY = "cura_auth_session";

const ROLE_LABELS = {
  patient: "Patient",
  caregiver: "Caregiver",
  nurse: "Visiting Nurse",
};

function readInitialSession() {
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export default function App() {
  const [authUser, setAuthUser] = useState(readInitialSession);
  const [introSeen, setIntroSeen] = useState(() => Boolean(readInitialSession()));
  const [authModal, setAuthModal] = useState({
    open: false,
    mode: "login",
    role: "caregiver",
  });
  const [theme, setTheme] = useState("light");
  const [patients, setPatients] = useState([]);
  const [patientsLoaded, setPatientsLoaded] = useState(false);
  const [selectedId, setSelectedId] = useState(() => readInitialSession()?.patientId || "");
  const [addingPatient, setAddingPatient] = useState(false);
  const [activeTab, setActiveTab] = useState("excipients");
  const [refreshKey, setRefreshKey] = useState(0);
  const [apiError, setApiError] = useState("");

  async function loadPatients(keepId = null, roleOverride = null, userPatientId = null) {
    try {
      setApiError("");
      const res = await curaApi.listPatients();
      const list = res.patients || [];
      setPatients(list);
      setPatientsLoaded(true);
      const effectiveRole = roleOverride || authUser?.role;
      const preferredId = keepId || userPatientId || selectedId || authUser?.patientId;
      if (preferredId && list.some((p) => p.id === preferredId)) {
        setSelectedId(preferredId);
      } else if (effectiveRole === "nurse") {
        setSelectedId(list[0]?.id || "");
      } else {
        setSelectedId("");
      }
    } catch (err) {
      setApiError(`Backend unreachable at ${curaApi.baseUrl}: ${err.message}`);
    }
  }

  useEffect(() => {
    loadPatients();
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  const patient = patients.find((p) => p.id === selectedId) || null;
  const apiActorRole = authUser?.role === "nurse" ? "nurse" : "caregiver";

  useEffect(() => {
    if (patient && !patient.nurse_assisted_mode && activeTab === "handoff") {
      setActiveTab("excipients");
    }
  }, [patient?.id, patient?.nurse_assisted_mode, activeTab]);

  function handleOpenAuth(mode = "login", role = "caregiver") {
    setAuthModal({ open: true, mode, role });
  }

  function handleAuthenticate(user) {
    setIntroSeen(true);
    setAuthUser(user);
    setAddingPatient(false);
    try {
      window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(user));
    } catch {
      // ignore storage errors
    }
    setSelectedId(user.patientId || "");
    loadPatients(user.patientId || null, user.role, user.patientId || null);
    setActiveTab("excipients");
    setAuthModal((m) => ({ ...m, open: false }));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handlePatientCreated(created) {
    const nextIds = Array.from(new Set([...(authUser?.patientIds || []), created.id]));
    const updatedUser = {
      ...authUser,
      patientId: created.id,
      patientIds: nextIds,
    };
    setAuthUser(updatedUser);
    setAddingPatient(false);
    setSelectedId(created.id);
    try {
      window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(updatedUser));
    } catch {
      // ignore storage errors
    }
    if (authUser?.id) {
      updateRegisteredProfile(authUser.id, {
        patientId: created.id,
        patientIds: nextIds,
      });
    }
    await loadPatients(created.id, updatedUser.role, created.id);
    setActiveTab("excipients");
    setRefreshKey((k) => k + 1);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleSignOut() {
    setAuthUser(null);
    setAddingPatient(false);
    setSelectedId("");
    try {
      window.localStorage.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
    setActiveTab("excipients");
  }

  function handleToggleTheme() {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  }

  async function handleToggleNurseMode() {
    if (!patient || authUser?.role !== "caregiver") return;
    await curaApi.updateCareMode(patient.id, !patient.nurse_assisted_mode, "caregiver");
    await loadPatients(patient.id);
    setRefreshKey((k) => k + 1);
  }

  function handleDataMutated() {
    loadPatients(patient?.id);
    setRefreshKey((k) => k + 1);
  }

  if (!authUser) {
    return (
      <>
        <LandingPage
          onOpenAuth={handleOpenAuth}
          theme={theme}
          onToggleTheme={handleToggleTheme}
          skipInitialIntro={introSeen}
          onIntroComplete={() => setIntroSeen(true)}
        />
        <AuthModal
          isOpen={authModal.open}
          initialMode={authModal.mode}
          initialRole={authModal.role}
          onClose={() => setAuthModal((m) => ({ ...m, open: false }))}
          onAuthenticate={handleAuthenticate}
        />
      </>
    );
  }

  const requiresPatientIntake =
    (authUser.role === "caregiver" || authUser.role === "patient") &&
    (addingPatient || !authUser.patientId || (patientsLoaded && !apiError && !patient));

  if (requiresPatientIntake) {
    return (
      <PatientOnboarding
        authUser={authUser}
        onPatientCreated={handlePatientCreated}
        onSignOut={handleSignOut}
        onCancel={addingPatient && patient ? () => setAddingPatient(false) : null}
      />
    );
  }

  const tabs =
    authUser.role === "patient"
      ? [
          { id: "excipients", label: "My Medications" },
          { id: "vitals", label: "My Vitals" },
          { id: "timeline", label: "Care Timeline" },
          { id: "refills", label: "Refills" },
        ]
      : authUser.role === "nurse"
      ? [
          { id: "excipients", label: "Excipient Engine" },
          { id: "vitals", label: "Vitals & Drift" },
          { id: "timeline", label: "Care Timeline" },
          ...(patient?.nurse_assisted_mode ? [{ id: "handoff", label: "Shift Handoff" }] : []),
          { id: "telegram", label: "Telegram Preview" },
        ]
      : [
          { id: "excipients", label: "Excipient Engine" },
          { id: "vitals", label: "Vitals & Drift" },
          { id: "timeline", label: "Care Timeline" },
          ...(patient?.nurse_assisted_mode ? [{ id: "handoff", label: "Shift Handoff" }] : []),
          { id: "marketplace", label: "Nurse Marketplace" },
          { id: "refills", label: "Jan Aushadhi Refills" },
          { id: "telegram", label: "Telegram Preview" },
        ];

  const nurseBlocked = authUser.role === "nurse" && patient && !patient.nurse_assisted_mode;

  return (
    <div className="min-h-screen bg-surface text-ink overflow-x-hidden">
      {/* Minimalist Workspace Header */}
      <header className="bg-card/85 backdrop-blur-md border-b border-border sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <CuraWordmark className="h-[20px] w-auto text-ink" />
            <span className="rounded-full border border-tiffany/60 bg-tiffany-soft px-2.5 py-0.5 text-[11px] font-medium text-ink">
              {ROLE_LABELS[authUser.role]} · {authUser.name}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            {patient && authUser.role !== "patient" && (
              <select
                value={patient.id}
                onChange={(e) => setSelectedId(e.target.value)}
                aria-label="Select patient"
                className="rounded-full border border-border px-3 py-1.5 font-medium bg-surface text-ink"
              >
                {(authUser.role === "caregiver" && authUser.patientIds?.length
                  ? patients.filter((p) => authUser.patientIds.includes(p.id))
                  : patients
                ).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.full_name} ({p.age}, {p.city})
                  </option>
                ))}
              </select>
            )}

            {patient && authUser.role === "caregiver" && (
              <button
                type="button"
                onClick={() => setAddingPatient(true)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-border bg-surface font-medium text-ink hover:border-tiffany transition-colors"
              >
                <Plus className="w-3.5 h-3.5 text-primary" />
                Add Patient
              </button>
            )}

            {patient && authUser.role === "caregiver" && (
              <button
                type="button"
                onClick={handleToggleNurseMode}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border font-medium transition-colors ${
                  patient.nurse_assisted_mode
                    ? "bg-tiffany-soft border-tiffany text-ink"
                    : "bg-surface border-border text-muted hover:text-ink"
                }`}
              >
                <Stethoscope className="w-3.5 h-3.5 text-primary" />
                {patient.nurse_assisted_mode ? "Nurse-Assisted: ON" : "Caregiver-Led"}
              </button>
            )}

            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              className="w-8 h-8 rounded-full border border-border bg-surface flex items-center justify-center text-muted hover:text-ink hover:border-tiffany transition-colors"
            >
              {theme === "dark" ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>

            <a
              href={curaApi.docsUrl}
              target="_blank"
              rel="noreferrer"
              className="hidden sm:inline-flex items-center gap-1 text-primary hover:underline font-medium px-1.5"
            >
              /docs <ExternalLink className="w-3 h-3" />
            </a>

            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1.5 font-medium text-muted hover:text-burnt hover:border-burnt/40 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign out
            </button>
          </div>
        </div>
      </header>

      {/* Global Dosage Lock Alert */}
      {patient?.dosage_locked && (
        <div className="bg-burnt text-white">
          <div className="max-w-6xl mx-auto px-5 py-2.5 flex items-center gap-2 text-xs sm:text-sm font-medium">
            <Lock className="w-4 h-4 shrink-0" />
            <span>
              DOSAGE LOCKED for {patient.full_name}: {patient.dosage_lock_reason}. Awaiting unlock from{" "}
              {patient.doctor_name}.
            </span>
          </div>
        </div>
      )}

      <main className="max-w-6xl mx-auto px-5 sm:px-8 py-7 space-y-6">
        {apiError && (
          <div className="rounded-2xl border border-burnt/40 bg-burnt-soft p-4 text-sm text-burnt">
            {apiError}
          </div>
        )}

        {nurseBlocked && (
          <div className="rounded-2xl border border-burnt/30 bg-burnt-soft px-4 py-3 text-xs sm:text-sm text-ink">
            <strong className="text-burnt">Caregiver-Led Mode active:</strong>{" "}
            {patient.caregiver_name} has paused Visiting Nurse mode for {patient.full_name}. Nurse
            vitals logging and Shift Handoff are restricted until Nurse-Assisted Mode is enabled.
          </div>
        )}

        {patient && (
          <>
            {/* Minimal Patient Context Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted bg-card border border-border rounded-2xl px-4 py-3">
              <div className="flex flex-wrap items-center gap-4">
                <span className="inline-flex items-center gap-1.5 text-ink font-semibold">
                  <UserCheck className="w-3.5 h-3.5 text-primary" />
                  {patient.full_name}
                </span>
                <span>Doctor: {patient.doctor_name}</span>
                <span>Caregiver: {patient.caregiver_name}</span>
                <span>
                  Plan: {patient.nurse_assisted_mode ? "Nurse-Assisted" : "Caregiver-Led"}
                </span>
              </div>
              <span>
                Profile: {authUser.name}
                {authUser.age ? `, ${authUser.age} yrs` : ""}
                {authUser.city ? ` · ${authUser.city}` : ""}
                {authUser.licenseId ? ` · ${authUser.licenseId}` : ""}
              </span>
            </div>

            {/* Minimal Pill Navigation */}
            <nav className="flex flex-wrap gap-1.5 pb-1">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-4 py-2 rounded-full text-xs sm:text-sm font-medium transition-colors ${
                    activeTab === tab.id
                      ? "bg-primary text-white"
                      : "bg-card border border-border text-muted hover:text-ink hover:border-tiffany"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </nav>

            {activeTab === "excipients" && (
              <ExcipientPanel
                patient={patient}
                actorRole={apiActorRole}
                onDataMutated={handleDataMutated}
              />
            )}
            {activeTab === "vitals" && (
              <VitalsDriftPanel
                patient={patient}
                actorRole={apiActorRole}
                userRole={authUser.role}
                actorName={authUser.name}
                onDataMutated={handleDataMutated}
              />
            )}
            {activeTab === "timeline" && (
              <TimelineHandoffPanel
                patient={patient}
                view="timeline"
                onDataMutated={handleDataMutated}
              />
            )}
            {activeTab === "handoff" && patient.nurse_assisted_mode && (
              <TimelineHandoffPanel
                patient={patient}
                view="handoff"
                onDataMutated={handleDataMutated}
              />
            )}
            {activeTab === "marketplace" && authUser.role === "caregiver" && (
              <NurseMarketplacePanel
                patient={patient}
                caregiverName={authUser.name}
                onDataMutated={handleDataMutated}
                onOpenHandoff={() => setActiveTab("handoff")}
              />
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
