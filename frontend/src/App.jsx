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
  caregiver: "excipients",
  nurse: "nurse-inbox",
};

function defaultTabForRole(role) {
  return DEFAULT_TAB_BY_ROLE[role] || "excipients";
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
      return list;
    } catch (err) {
      setApiError(`Backend unreachable at ${curaApi.baseUrl}: ${err.message}`);
      return [];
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
              { id: "timeline", label: "Care Timeline" },
              ...(activePatient.nurse_assisted_mode
                ? [{ id: "handoff", label: "Shift Handoff" }]
                : []),
            ]
          : []),
      ];
    }
    // Caregiver portal
    return [
      { id: "excipients", label: "Excipient Engine" },
      { id: "hire-nurse", label: "Hire a Nurse (Bengaluru)" },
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

  async function handleOpenPatientRounds(targetPatientId, targetTab = "vitals") {
    let nextUser = authUser;
    if (targetPatientId && authUser?.role === "nurse") {
      const existing = Array.isArray(authUser.acceptedPatientIds) ? authUser.acceptedPatientIds : [];
      if (!existing.includes(targetPatientId)) {
        const nextAccepted = [...existing, targetPatientId];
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
    }
    if (targetPatientId) {
      setSelectedId(targetPatientId);
    }
    const list = await loadPatients(targetPatientId || patient?.id, nextUser);
    if (targetPatientId && !list.some((p) => p.id === targetPatientId)) {
      setLiveToast({
        severity: "critical",
        title: "Patient record not found",
        summary: "This care request references a patient record that is no longer in the database. Open an active patient's request to view rounds.",
      });
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    setActiveTab(targetTab);
    setRefreshKey((k) => k + 1);
    window.scrollTo({ top: 0, behavior: "smooth" });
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
    <div className="min-h-screen bg-surface text-ink overflow-x-hidden">
      {/* Role-Tailored Workspace Header */}
      <header className="bg-card/85 backdrop-blur-md border-b border-border sticky top-0 z-10">
        <div className="max-w-[1440px] mx-auto px-6 sm:px-10 lg:px-14 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <CuraWordmark className="h-8 w-auto text-ink" />
            <span className="rounded-full border border-tiffany/60 bg-tiffany-soft px-3 py-1 text-xs font-medium text-ink">
              {ROLE_LABELS[authUser.role]} · {authUser.name}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 text-xs sm:text-sm">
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

            <a
              href={liveBot.bot_link}
              target="_blank"
              rel="noreferrer"
              title={`Open @${liveBot.bot_username} on Telegram (${liveBot.connected_subscribers} chat connected)`}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 font-medium transition-colors ${
                liveBot.telegram_mode === "live"
                  ? "border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100"
                  : "border-tiffany/60 bg-tiffany-soft text-ink hover:bg-tiffany/30"
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  liveBot.telegram_mode === "live" ? "bg-emerald-500 animate-pulse" : "bg-primary"
                }`}
              />
              <Radio className="w-3 h-3" />
              <span>@{liveBot.bot_username}</span>
              {liveBot.connected_subscribers > 0 && (
                <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-emerald-600 text-white">
                  {liveBot.connected_subscribers}
                </span>
              )}
            </a>

            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              className="w-8 h-8 rounded-full border border-border bg-surface flex items-center justify-center text-muted hover:text-ink hover:border-tiffany transition-colors"
            >
              {theme === "dark" ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>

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
          <div className="max-w-[1440px] mx-auto px-6 sm:px-10 lg:px-14 py-3 flex items-center gap-2.5 text-sm font-medium">
            <Lock className="w-4 h-4 shrink-0" />
            <span>
              DOSAGE LOCKED for {patient.full_name}: {patient.dosage_lock_reason}. Awaiting unlock from{" "}
              {patient.doctor_name}.
            </span>
          </div>
        </div>
      )}

      <main className="max-w-[1440px] mx-auto px-6 sm:px-10 lg:px-14 py-8 space-y-7">
        {apiError && (
          <div className="rounded-2xl border border-burnt/40 bg-burnt-soft p-4 text-sm text-burnt">
            {apiError}
          </div>
        )}

        {liveToast && (
          <div
            role="status"
            className={`rounded-2xl border px-4 py-3 text-xs sm:text-sm flex items-center justify-between gap-3 ${
              liveToast.severity === "critical"
                ? "border-red-300 bg-red-50 text-red-900"
                : "border-emerald-300 bg-emerald-50 text-emerald-900"
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className={`w-2 h-2 rounded-full shrink-0 animate-pulse ${
                  liveToast.severity === "critical" ? "bg-red-600" : "bg-emerald-600"
                }`}
              />
              <div className="min-w-0">
                <span className="font-semibold">
                  {liveToast.source === "telegram_bot" ? `Live from @${liveBot.bot_username}: ` : "Live Sync: "}
                  {liveToast.title}
                </span>
                {liveToast.summary && <span className="opacity-85"> — {liveToast.summary}</span>}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setLiveToast(null)}
              aria-label="Dismiss live notification"
              className="p-1 rounded hover:bg-black/5 shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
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
            <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted bg-card border border-border rounded-2xl px-5 py-3.5 shadow-sm">
              <div className="flex flex-wrap items-center gap-5">
                <span className="inline-flex items-center gap-2 text-ink font-semibold text-base">
                  <UserCheck className="w-4 h-4 text-primary" />
                  {authUser.role === "patient"
                    ? `Welcome, ${patient.full_name}`
                    : `${patient.full_name} (${patient.age}, ${patient.city})`}
                </span>
                <span>Doctor: <strong className="text-ink font-medium">{patient.doctor_name}</strong></span>
                {authUser.role !== "caregiver" && (
                  <span>Caregiver: <strong className="text-ink font-medium">{patient.caregiver_name}</strong></span>
                )}
                <span>
                  Care Plan: <strong className="text-ink font-medium">{patient.nurse_assisted_mode ? "Nurse-Assisted" : "Caregiver-Led"}</strong>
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
            <nav className="flex flex-wrap gap-2 pb-1">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-medium transition-colors ${
                    activeTab === tab.id
                      ? "bg-primary text-white shadow-sm"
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
              <PatientHomePanel
                patient={patient}
                view="overview"
                refreshKey={refreshKey}
                onDataMutated={handleDataMutated}
              />
            )}
            {authUser.role === "patient" && activeTab === "patient-vitals" && (
              <PatientHomePanel
                patient={patient}
                view="vitals"
                refreshKey={refreshKey}
                onDataMutated={handleDataMutated}
              />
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
            {authUser.role !== "patient" && activeTab === "timeline" && (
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
