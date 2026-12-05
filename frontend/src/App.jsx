import React, { useEffect, useRef, useState } from "react";
import {
  ExternalLink,
  Lock,
  LogOut,
  Moon,
  Plus,
  Radio,
  Stethoscope,
  Sun,
  UserCheck,
  X,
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
  const [liveBot, setLiveBot] = useState({
    bot_username: "cura1bot",
    bot_link: "https://t.me/cura1bot",
    telegram_mode: "simulated_offline",
    webhook_active: false,
    connected_subscribers: 0,
  });
  const [liveToast, setLiveToast] = useState(null);
  const lastSyncVersionRef = useRef(0);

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

  // Real-time bidirectional sync with @cura1bot across Patient, Caregiver & Nurse profiles
  useEffect(() => {
    if (!authUser) return undefined;
    let cancelled = false;

    async function pollLiveFeed() {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      try {
        const feed = await curaApi.getTelegramLiveFeed(6);
        if (cancelled) return;
        setLiveBot({
          bot_username: feed.bot_username || "cura1bot",
          bot_link: feed.bot_link || "https://t.me/cura1bot",
          telegram_mode: feed.telegram_mode || "simulated_offline",
          webhook_active: Boolean(feed.webhook_active),
          connected_subscribers: feed.connected_subscribers ?? 0,
        });
        const nextVersion = Number(feed.sync_version || 0);
        if (lastSyncVersionRef.current > 0 && nextVersion > lastSyncVersionRef.current) {
          loadPatients(selectedId || authUser?.patientId || null, authUser);
          setRefreshKey((k) => k + 1);
          if (feed.latest_update) {
            setLiveToast(feed.latest_update);
          }
        }
        lastSyncVersionRef.current = nextVersion;
      } catch {
        // ignore transient polling errors
      }
    }

    pollLiveFeed();
    const timer = window.setInterval(pollLiveFeed, 4000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [authUser?.role, selectedId]);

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
    <div className="cura-portal min-h-screen bg-surface text-ink overflow-x-hidden">
      {/* Role-Tailored Workspace Header */}
      <header className="bg-card/95 backdrop-blur-md border-b-2 border-[#BE5103]/20 sticky top-0 z-10 shadow-sm">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <CuraWordmark className="h-[22px] w-auto text-ink" />
            <span className="rounded-xl border border-primary/35 bg-primary-soft px-3 py-1.5 text-xs sm:text-sm font-semibold text-primary">
              {ROLE_LABELS[authUser.role]} · {authUser.name}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 text-sm">
            {patient && authUser.role !== "patient" && selectablePatients.length > 1 && (
              <select
                value={patient.id}
                onChange={(e) => setSelectedId(e.target.value)}
                aria-label="Select patient"
                className="min-h-[44px] rounded-xl border-2 border-[#BE5103]/35 px-3.5 py-2 font-semibold bg-card text-ink focus:border-[#BE5103] focus:outline-none"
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
                className="cura-btn-secondary"
              >
                <Plus className="w-4 h-4 text-[#BE5103]" />
                Add Patient
              </button>
            )}

            {patient && authUser.role === "caregiver" && (
              <button
                type="button"
                onClick={handleToggleNurseMode}
                className={patient.nurse_assisted_mode ? "cura-btn-primary" : "cura-btn-secondary"}
              >
                <Stethoscope className="w-4 h-4" />
                {patient.nurse_assisted_mode ? "Nurse-Assisted: ON" : "Caregiver-Led"}
              </button>
            )}

            <a
              href={liveBot.bot_link}
              target="_blank"
              rel="noreferrer"
              title={`Open @${liveBot.bot_username} on Telegram`}
              className="cura-btn-secondary"
            >
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  liveBot.telegram_mode === "live" ? "bg-emerald-500 animate-pulse" : "bg-[#CC5500]"
                }`}
              />
              <Radio className="w-4 h-4" />
              <span>@{liveBot.bot_username}</span>
              {liveBot.connected_subscribers > 0 && (
                <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-[#BE5103] text-white">
                  {liveBot.connected_subscribers}
                </span>
              )}
            </a>

            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              className="w-11 h-11 rounded-xl border-2 border-[#BE5103]/35 bg-card flex items-center justify-center text-[#9A3F02] hover:bg-[#FFF0E4] hover:border-[#BE5103] transition-colors"
            >
              {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {authUser.role !== "patient" && (
              <a
                href={curaApi.docsUrl}
                target="_blank"
                rel="noreferrer"
                className="hidden sm:inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl border-2 border-[#BE5103]/25 bg-card text-sm font-semibold text-[#9A3F02] hover:bg-[#FFF0E4] hover:border-[#BE5103] transition-colors"
              >
                /docs <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}

            <button
              type="button"
              onClick={handleSignOut}
              className="cura-btn-danger"
            >
              <LogOut className="w-4 h-4" />
              Sign out
            </button>
          </div>
        </div>
      </header>

      {/* Global Dosage Lock Alert */}
      {patient?.dosage_locked && (
        <div className="bg-[#B91C1C] text-white shadow-md">
          <div className="max-w-6xl mx-auto px-5 py-3.5 flex items-center gap-2.5 text-sm font-semibold">
            <Lock className="w-5 h-5 shrink-0" />
            <span>
              DOSAGE LOCKED for {patient.full_name}: {patient.dosage_lock_reason}. Awaiting unlock from{" "}
              {patient.doctor_name}.
            </span>
          </div>
        </div>
      )}

      <main className="max-w-6xl mx-auto px-5 sm:px-8 py-6 space-y-6">
        {apiError && (
          <div className="rounded-2xl border-2 border-red-300 bg-red-50 p-4 text-sm font-medium text-red-800">
            {apiError}
          </div>
        )}

        {liveToast && (
          <div
            role="status"
            className={`rounded-2xl border-2 px-4 py-3.5 text-sm flex items-center justify-between gap-3 ${
              liveToast.severity === "critical"
                ? "border-red-300 bg-red-50 text-red-900"
                : "border-[#BE5103]/35 bg-[#FFF0E4] text-ink"
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className={`w-2.5 h-2.5 rounded-full shrink-0 animate-pulse ${
                  liveToast.severity === "critical" ? "bg-red-600" : "bg-[#CC5500]"
                }`}
              />
              <div className="min-w-0">
                <span className="font-semibold">
                  {liveToast.source === "telegram_bot" ? `@${liveBot.bot_username}: ` : ""}
                  {liveToast.title}
                </span>
                {liveToast.summary && <span className="opacity-85"> — {liveToast.summary}</span>}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setLiveToast(null)}
              aria-label="Dismiss live notification"
              className="w-9 h-9 rounded-lg border border-current/25 flex items-center justify-center hover:bg-black/5 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {nurseBlocked && (
          <div className="rounded-2xl border-2 border-[#BE5103]/40 bg-[#FFF0E4] px-4 py-3.5 text-sm text-ink font-medium">
            <strong className="text-[#BE5103]">Nurse mode off</strong> for {patient.full_name}. Confirm a request in{" "}
            <strong>Care Requests</strong> first.
          </div>
        )}

        {authUser.role === "nurse" && !patient && !apiError && (
          <>
            <div className="rounded-2xl border-2 border-[#BE5103]/35 bg-[#FFF0E4] px-5 py-4 text-sm text-ink font-medium">
              <strong className="text-[#BE5103]">No confirmed patient assignment yet.</strong> Confirm a request below to
              open vitals, excipients, and handoffs.
            </div>
            <nav className="flex flex-wrap gap-2.5 pb-1">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className="cura-btn-primary"
                >
                  <span>{tab.label}</span>
                  {tab.badge && (
                    <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-white text-[#BE5103]">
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
            {/* Compact Role-Aware Patient Strip */}
            <div className="flex flex-wrap items-center justify-between gap-3 text-sm bg-card border-2 border-[#BE5103]/20 rounded-2xl px-5 py-3.5 shadow-sm">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
                <span className="inline-flex items-center gap-2 text-ink font-bold text-base">
                  <UserCheck className="w-4 h-4 text-[#BE5103]" />
                  {authUser.role === "patient"
                    ? patient.full_name
                    : `${patient.full_name} (${patient.age}, ${patient.city})`}
                </span>
                <span className="text-muted">
                  Doctor: <strong className="text-ink">{patient.doctor_name}</strong>
                </span>
                {authUser.role !== "caregiver" && (
                  <span className="text-muted">
                    Caregiver: <strong className="text-ink">{patient.caregiver_name}</strong>
                  </span>
                )}
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg bg-[#FFF0E4] text-[#9A3F02] text-xs font-semibold border border-[#BE5103]/25">
                  {patient.nurse_assisted_mode ? "Nurse-Assisted" : "Caregiver-Led"}
                </span>
              </div>
              {authUser.role === "patient" && (
                <span className="text-xs font-semibold text-[#9A3F02] bg-[#FFF0E4] px-3 py-1 rounded-lg border border-[#BE5103]/25">
                  Read-Only Safety Summary
                </span>
              )}
            </div>

            {/* Large High-Contrast Orange Tab Navigation */}
            <nav className="flex flex-wrap gap-2.5 pb-1" aria-label="Portal sections">
              {tabs.map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-3 rounded-xl text-sm sm:text-[15px] font-semibold border-2 transition-all active:scale-[0.98] ${
                      isActive
                        ? "bg-[#BE5103] border-[#BE5103] text-white shadow-md shadow-[#BE5103]/25"
                        : "bg-card border-[#BE5103]/30 text-ink hover:border-[#BE5103] hover:bg-[#FFF0E4]"
                    }`}
                  >
                    <span>{tab.label}</span>
                    {tab.badge && (
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                          isActive ? "bg-white text-[#BE5103]" : "bg-[#CC5500] text-white"
                        }`}
                      >
                        {tab.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            {/* PATIENT-ONLY PANELS */}
            {authUser.role === "patient" && activeTab === "patient-home" && (
              <PatientHomePanel patient={patient} view="overview" refreshKey={refreshKey} />
            )}
            {authUser.role === "patient" && activeTab === "patient-vitals" && (
              <PatientHomePanel patient={patient} view="vitals" refreshKey={refreshKey} />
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
                refreshKey={refreshKey}
                onDataMutated={handleDataMutated}
              />
            )}
            {authUser.role !== "patient" && activeTab === "vitals" && (
              <VitalsDriftPanel
                patient={patient}
                actorRole={apiActorRole}
                userRole={authUser.role}
                actorName={authUser.name}
                refreshKey={refreshKey}
                onDataMutated={handleDataMutated}
              />
            )}
            {authUser.role === "caregiver" && activeTab === "timeline" && (
              <TimelineHandoffPanel
                patient={patient}
                view="timeline"
                refreshKey={refreshKey}
                onDataMutated={handleDataMutated}
              />
            )}
            {authUser.role === "nurse" && activeTab === "handoff" && patient.nurse_assisted_mode && (
              <TimelineHandoffPanel
                patient={patient}
                view="handoff"
                refreshKey={refreshKey}
                onDataMutated={handleDataMutated}
              />
            )}
            {authUser.role === "caregiver" && activeTab === "telegram" && (
              <TelegramPreviewPanel patient={patient} authUser={authUser} refreshKey={refreshKey} />
            )}
          </>
        )}
      </main>
      {assistantWidget}
    </div>
  );
}
