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
import CuraAssistantWidget from "./components/CuraAssistantWidget";
import { CuraWordmark } from "./components/CuraLogoMark";
import ExcipientPanel from "./components/ExcipientPanel";
import LandingPage from "./components/LandingPage";
import NurseHiringPanel from "./components/NurseHiringPanel";
import NurseRequestsPanel from "./components/NurseRequestsPanel";
import PatientHomePanel from "./components/PatientHomePanel";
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

const DEFAULT_TAB_BY_ROLE = {
  patient: "patient-home",
  caregiver: "hire-nurse",
  nurse: "nurse-inbox",
};

function defaultTabForRole(role) {
  return DEFAULT_TAB_BY_ROLE[role] || "hire-nurse";
}

function getCaregiverAddedPatientIds(user) {
  if (!user || user.role !== "caregiver") return new Set();
  if (Array.isArray(user.patientIds)) {
    return new Set(user.patientIds);
  }
  return user.patientId ? new Set([user.patientId]) : new Set();
}

function getNurseAcceptedPatientIds(user, confirmedReqs) {
  if (!user || user.role !== "nurse") return new Set();
  const ids = new Set(Array.isArray(user.acceptedPatientIds) ? user.acceptedPatientIds : []);
  const userNameNorm = (user.name || "").trim().toLowerCase();
  for (const req of confirmedReqs || []) {
    const responderNorm = (req.responded_by || "").trim().toLowerCase();
    if (userNameNorm && responderNorm === userNameNorm && req.patient_id) {
      ids.add(req.patient_id);
    }
  }
  return ids;
}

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
  const [activeTab, setActiveTab] = useState(() =>
    defaultTabForRole(readInitialSession()?.role || "caregiver"),
  );
  const [pendingNurseRequests, setPendingNurseRequests] = useState(0);
  const [confirmedNurseRequests, setConfirmedNurseRequests] = useState([]);
  const [refreshKey, setRefreshKey] = useState(0);
  const [apiError, setApiError] = useState("");

  async function loadPatients(keepId = null, userOverride = null) {
    try {
      setApiError("");
      const [patientsRes, allReqsRes] = await Promise.all([
        curaApi.listPatients(),
        curaApi.listNurseRequests().catch(() => ({ requests: [] })),
      ]);
      const list = patientsRes.patients || [];
      const allReqs = allReqsRes.requests || [];
      const confirmedReqs = allReqs.filter((r) => r.status === "confirmed");

      setPatients(list);
      setPatientsLoaded(true);
      setPendingNurseRequests(allReqs.filter((r) => r.status === "pending").length);
      setConfirmedNurseRequests(confirmedReqs);

      const activeUser = userOverride || authUser;
      const effectiveRole = activeUser?.role;
      let allowedIds = new Set();
      if (effectiveRole === "nurse") {
        allowedIds = getNurseAcceptedPatientIds(activeUser, confirmedReqs);
      } else if (effectiveRole === "caregiver") {
        allowedIds = getCaregiverAddedPatientIds(activeUser);
      } else if (effectiveRole === "patient" && activeUser?.patientId) {
        allowedIds = new Set([activeUser.patientId]);
      }

      const preferredId = keepId || selectedId || activeUser?.patientId;
      if (preferredId && allowedIds.has(preferredId) && list.some((p) => p.id === preferredId)) {
        setSelectedId(preferredId);
      } else {
        const firstAllowed = list.find((p) => allowedIds.has(p.id));
        setSelectedId(firstAllowed?.id || "");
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

  const caregiverAddedIds = getCaregiverAddedPatientIds(authUser);
  const caregiverSelectablePatients = patients.filter((p) => caregiverAddedIds.has(p.id));
  const nurseAcceptedIds = getNurseAcceptedPatientIds(authUser, confirmedNurseRequests);
  const nurseSelectablePatients = patients.filter((p) => nurseAcceptedIds.has(p.id));
  const selectablePatients =
    authUser?.role === "nurse"
      ? nurseSelectablePatients
      : authUser?.role === "caregiver"
      ? caregiverSelectablePatients
      : authUser?.patientId
      ? patients.filter((p) => p.id === authUser.patientId)
      : [];
  const patient = selectablePatients.find((p) => p.id === selectedId) || selectablePatients[0] || null;
  const apiActorRole = authUser?.role === "nurse" ? "nurse" : "caregiver";

  function getTabsForRole(role, activePatient = patient) {
    if (role === "patient") {
      return [
        { id: "patient-home", label: "My Daily Plan" },
        { id: "patient-vitals", label: "My Vitals" },
        { id: "patient-refills", label: "Refill Status" },
      ];
    }
    if (role === "nurse") {
      return [
        {
          id: "nurse-inbox",
          label: "Care Requests",
          badge: pendingNurseRequests > 0 ? pendingNurseRequests : null,
        },
        ...(activePatient
          ? [
              { id: "vitals", label: "Clinical Vitals & Drift" },
              { id: "excipients", label: "Excipient Audit" },
              ...(activePatient.nurse_assisted_mode
                ? [{ id: "handoff", label: "Shift Handoff" }]
                : []),
            ]
          : []),
      ];
    }
    // Caregiver portal
    return [
      { id: "hire-nurse", label: "Hire a Nurse (Bengaluru)" },
      { id: "excipients", label: "Excipient Engine" },
      { id: "refills", label: "Jan Aushadhi Refills" },
      { id: "vitals", label: "Home Vitals" },
      { id: "timeline", label: "Care Timeline" },
      { id: "telegram", label: "Telegram Alerts" },
    ];
  }

  const tabs = authUser ? getTabsForRole(authUser.role, patient) : [];

  useEffect(() => {
    if (!authUser) return;
    const validIds = tabs.map((t) => t.id);
    if (validIds.length > 0 && !validIds.includes(activeTab)) {
      setActiveTab(defaultTabForRole(authUser.role));
    }
  }, [authUser?.role, patient?.id, patient?.nurse_assisted_mode, activeTab]);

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
    setActiveTab(defaultTabForRole(user.role));
    setAuthModal((m) => ({ ...m, open: false }));
    loadPatients(user.patientId || null, user);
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
    await loadPatients(created.id, updatedUser);
    setActiveTab(defaultTabForRole(updatedUser.role));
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
    setActiveTab("hire-nurse");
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

  function handleDataMutated(updatedRequest = null) {
    const confirmedPatientId =
      updatedRequest?.status === "confirmed" ? updatedRequest.patient_id : null;
    let nextUser = authUser;
    if (confirmedPatientId && authUser?.role === "nurse") {
      const nextAccepted = Array.from(
        new Set([...(authUser.acceptedPatientIds || []), confirmedPatientId]),
      );
      nextUser = { ...authUser, acceptedPatientIds: nextAccepted };
      setAuthUser(nextUser);
      try {
        window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(nextUser));
      } catch {
        // ignore storage errors
      }
      if (authUser.id) {
        updateRegisteredProfile(authUser.id, { acceptedPatientIds: nextAccepted });
      }
    }
    if (confirmedPatientId) {
      setSelectedId(confirmedPatientId);
    }
    loadPatients(confirmedPatientId || patient?.id, nextUser);
    setRefreshKey((k) => k + 1);
  }

  function handleOpenPatientRounds(targetPatientId, targetTab = "vitals") {
    if (targetPatientId) {
      setSelectedId(targetPatientId);
    }
    setActiveTab(targetTab);
    loadPatients(targetPatientId || patient?.id);
    setRefreshKey((k) => k + 1);
  }

  const requiresPatientIntake = Boolean(
    authUser &&
      (authUser.role === "caregiver" || authUser.role === "patient") &&
      (addingPatient || !authUser.patientId || (patientsLoaded && !apiError && !patient))
  );

  const assistantWidget = (
    <CuraAssistantWidget
      userRole={authUser ? authUser.role : "visitor"}
      patient={authUser && !requiresPatientIntake ? patient : null}
      currentPage={!authUser ? "landing" : requiresPatientIntake ? "onboarding" : activeTab}
    />
  );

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
        {assistantWidget}
      </>
    );
  }

  if (requiresPatientIntake) {
    return (
      <>
        <PatientOnboarding
          authUser={authUser}
          onPatientCreated={handlePatientCreated}
          onSignOut={handleSignOut}
          onCancel={addingPatient && patient ? () => setAddingPatient(false) : null}
        />
        {assistantWidget}
      </>
    );
  }

  const nurseBlocked =
    authUser.role === "nurse" &&
    patient &&
    !patient.nurse_assisted_mode &&
    activeTab !== "nurse-inbox";

  return (
    <div className="min-h-screen bg-surface text-ink overflow-x-hidden">
      {/* Role-Tailored Workspace Header */}
      <header className="bg-card/85 backdrop-blur-md border-b border-border sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <CuraWordmark className="h-[20px] w-auto text-ink" />
            <span className="rounded-full border border-tiffany/60 bg-tiffany-soft px-2.5 py-0.5 text-[11px] font-medium text-ink">
              {ROLE_LABELS[authUser.role]} · {authUser.name}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            {patient && authUser.role !== "patient" && selectablePatients.length > 1 && (
              <select
                value={patient.id}
                onChange={(e) => setSelectedId(e.target.value)}
                aria-label="Select patient"
                className="rounded-full border border-border px-3 py-1.5 font-medium bg-surface text-ink"
              >
                {selectablePatients.map((p) => (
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

            {authUser.role !== "patient" && (
              <a
                href={curaApi.docsUrl}
                target="_blank"
                rel="noreferrer"
                className="hidden sm:inline-flex items-center gap-1 text-primary hover:underline font-medium px-1.5"
              >
                /docs <ExternalLink className="w-3 h-3" />
              </a>
            )}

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
            {patient.caregiver_name} has not enabled Visiting Nurse mode for {patient.full_name} yet. Confirm a
            pending care request in <strong>Care Requests</strong> to unlock rounds and shift handoffs.
          </div>
        )}

        {authUser.role === "nurse" && !patient && !apiError && (
          <>
            <div className="rounded-2xl border border-tiffany/50 bg-tiffany-soft/60 px-4 py-3 text-xs sm:text-sm text-ink">
              <strong className="text-primary">No confirmed patient assignment yet:</strong>{" "}
              Confirm an incoming care request below to unlock that patient&apos;s{" "}
              <strong>Clinical Vitals &amp; Drift</strong>, <strong>Excipient Audit</strong>, and{" "}
              <strong>Shift Handoff</strong> details.
            </div>
            <nav className="flex flex-wrap gap-1.5 pb-1">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs sm:text-sm font-medium bg-primary text-white"
                >
                  <span>{tab.label}</span>
                  {tab.badge && (
                    <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-white text-primary">
                      {tab.badge}
                    </span>
                  )}
                </button>
              ))}
            </nav>
            <NurseRequestsPanel
              nurseName={authUser.name}
              acceptedPatientIds={Array.from(nurseAcceptedIds)}
              refreshKey={refreshKey}
              onDataMutated={handleDataMutated}
              onOpenPatientRounds={handleOpenPatientRounds}
            />
          </>
        )}

        {patient && (
          <>
            {/* Role-Aware Context Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted bg-card border border-border rounded-2xl px-4 py-3">
              <div className="flex flex-wrap items-center gap-4">
                <span className="inline-flex items-center gap-1.5 text-ink font-semibold">
                  <UserCheck className="w-3.5 h-3.5 text-primary" />
                  {authUser.role === "patient"
                    ? `Welcome, ${patient.full_name}`
                    : `${patient.full_name} (${patient.age}, ${patient.city})`}
                </span>
                <span>Doctor: {patient.doctor_name}</span>
                {authUser.role !== "caregiver" && <span>Caregiver: {patient.caregiver_name}</span>}
                <span>
                  Care Plan: {patient.nurse_assisted_mode ? "Nurse-Assisted" : "Caregiver-Led"}
                </span>
              </div>
              <span className="font-medium text-primary">
                {authUser.role === "patient"
                  ? "Patient View · Read-Only Safety Summary"
                  : authUser.role === "nurse"
                  ? "Visiting Nurse Co-Pilot Portal"
                  : "Family Caregiver Coordination Hub"}
                {authUser.city ? ` · ${authUser.city}` : ""}
              </span>
            </div>

            {/* Role-Specific Pill Navigation */}
            <nav className="flex flex-wrap gap-1.5 pb-1">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs sm:text-sm font-medium transition-colors ${
                    activeTab === tab.id
                      ? "bg-primary text-white"
                      : "bg-card border border-border text-muted hover:text-ink hover:border-tiffany"
                  }`}
                >
                  <span>{tab.label}</span>
                  {tab.badge && (
                    <span
                      className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                        activeTab === tab.id ? "bg-white text-primary" : "bg-burnt text-white"
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              ))}
            </nav>

            {/* PATIENT-ONLY PANELS */}
            {authUser.role === "patient" && activeTab === "patient-home" && (
              <PatientHomePanel patient={patient} view="overview" refreshKey={refreshKey} />
            )}
            {authUser.role === "patient" && activeTab === "patient-vitals" && (
              <PatientHomePanel patient={patient} view="vitals" refreshKey={refreshKey} />
            )}
            {authUser.role === "patient" && activeTab === "patient-refills" && (
              <PatientHomePanel patient={patient} view="refills" refreshKey={refreshKey} />
            )}

            {/* CAREGIVER-ONLY NURSE HIRING PANEL */}
            {authUser.role === "caregiver" && activeTab === "hire-nurse" && (
              <NurseHiringPanel
                patient={patient}
                caregiverName={authUser.name}
                refreshKey={refreshKey}
                onDataMutated={handleDataMutated}
                onOpenExcipientTab={() => setActiveTab("excipients")}
              />
            )}

            {/* NURSE-ONLY CARE REQUESTS INBOX */}
            {authUser.role === "nurse" && activeTab === "nurse-inbox" && (
              <NurseRequestsPanel
                nurseName={authUser.name}
                acceptedPatientIds={Array.from(nurseAcceptedIds)}
                refreshKey={refreshKey}
                onDataMutated={handleDataMutated}
                onOpenPatientRounds={handleOpenPatientRounds}
              />
            )}

            {/* SHARED CLINICAL TOOLS (ROLE-TAILORED, NEVER SHOWN TO PATIENT) */}
            {authUser.role !== "patient" && activeTab === "excipients" && (
              <ExcipientPanel
                patient={patient}
                actorRole={apiActorRole}
                onDataMutated={handleDataMutated}
              />
            )}
            {authUser.role !== "patient" && activeTab === "vitals" && (
              <VitalsDriftPanel
                patient={patient}
                actorRole={apiActorRole}
                userRole={authUser.role}
                actorName={authUser.name}
                onDataMutated={handleDataMutated}
              />
            )}
            {authUser.role === "caregiver" && activeTab === "timeline" && (
              <TimelineHandoffPanel
                patient={patient}
                view="timeline"
                onDataMutated={handleDataMutated}
              />
            )}
            {authUser.role === "nurse" && activeTab === "handoff" && patient.nurse_assisted_mode && (
              <TimelineHandoffPanel
                patient={patient}
                view="handoff"
                onDataMutated={handleDataMutated}
              />
            )}
            {authUser.role === "caregiver" && activeTab === "refills" && (
              <RefillPanel patient={patient} onDataMutated={handleDataMutated} />
            )}
            {authUser.role === "caregiver" && activeTab === "telegram" && (
              <TelegramPreviewPanel refreshKey={refreshKey} />
            )}
          </>
        )}
      </main>
      {assistantWidget}
    </div>
  );
}
