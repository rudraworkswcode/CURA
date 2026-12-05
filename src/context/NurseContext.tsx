import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AppState } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  clearApiUrlOverride,
  curaApi,
  ENV_DEFAULT_API_URL,
  getActiveApiBaseUrl,
  hydrateStoredApiUrl,
  normalizeApiBaseUrl,
  persistApiUrlOverride,
} from "../api/client";
import { PREMADE_NURSE_PROFILES } from "../data/nurseProfiles";
import { HealthResponse, NurseProfile, PatientSummary } from "../types/cura";

const NURSE_SESSION_STORAGE_KEY = "cura_nurse_auth_session_v2";
const SELECTED_PATIENT_STORAGE_KEY = "cura_nurse_selected_patient_id";
const DOCTOR_TG_STORAGE_KEY = "cura_nurse_doctor_tg_username";
const DOCTOR_PHONE_STORAGE_KEY = "cura_nurse_doctor_phone";
const SOS_ACTIVE_STORAGE_KEY = "cura_nurse_sos_active_v1";
const POLL_INTERVAL_MS = 15000;

export const ENV_DEFAULT_DOCTOR_TG = (
  process.env.EXPO_PUBLIC_DOCTOR_TELEGRAM_USERNAME || "cura1bot"
)
  .trim()
  .replace(/^@+/, "");

export const ENV_DEFAULT_DOCTOR_PHONE = (
  process.env.EXPO_PUBLIC_DOCTOR_PHONE || "+919845044110"
).trim();

export interface SosActionOutcome {
  id: string;
  label: string;
  ok: boolean;
  detail: string;
}

export interface SosTriggerReceipt {
  triggeredAt: string;
  patientId: string;
  patientName: string;
  doctorName: string;
  callChannel: string;
  outcomes: SosActionOutcome[];
}

interface NurseContextValue {
  hydrated: boolean;
  apiBaseUrl: string;
  envDefaultApiUrl: string;
  doctorTelegramUsername: string;
  doctorPhone: string;
  health: HealthResponse | null;
  activeNurse: NurseProfile | null;
  patients: PatientSummary[];
  selectedPatientId: string;
  selectedPatient: PatientSummary | null;
  patientsLoading: boolean;
  pendingNurseRequests: number;
  refreshKey: number;
  apiError: string;
  patientPickerOpen: boolean;
  settingsOpen: boolean;
  sosTriggered: boolean;
  sosReceipt: SosTriggerReceipt | null;
  isEmergencyLocked: boolean;
  setPatientPickerOpen: (open: boolean) => void;
  setSettingsOpen: (open: boolean) => void;
  signIn: (profile: NurseProfile) => Promise<void>;
  signOut: () => Promise<void>;
  selectPatient: (patientId: string) => void;
  refreshPatients: (keepId?: string | null, silent?: boolean) => Promise<void>;
  notifyDataMutated: (keepId?: string | null) => void;
  testAndSaveApiUrl: (rawUrl: string) => Promise<{ url: string; health: HealthResponse }>;
  saveApiUrlWithoutTest: (rawUrl: string) => Promise<string>;
  resetApiUrl: () => Promise<string>;
  updateDoctorContact: (next: { telegramUsername: string; phone: string }) => Promise<void>;
  activateSosLock: (receipt: SosTriggerReceipt) => Promise<void>;
  markPatientDosageLocked: (patientId: string, reason?: string | null) => void;
  unlockEmergencyLock: () => Promise<void>;
}

const NurseContext = createContext<NurseContextValue | null>(null);

export function NurseProvider({ children }: { children: React.ReactNode }) {
  const [hydrated, setHydrated] = useState(false);
  const [apiBaseUrl, setApiBaseUrl] = useState<string>(getActiveApiBaseUrl());
  const [doctorTelegramUsername, setDoctorTelegramUsername] =
    useState<string>(ENV_DEFAULT_DOCTOR_TG);
  const [doctorPhone, setDoctorPhone] = useState<string>(ENV_DEFAULT_DOCTOR_PHONE);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [activeNurse, setActiveNurse] = useState<NurseProfile | null>(null);
  const [patients, setPatients] = useState<PatientSummary[]>([]);
  const [selectedPatientId, setSelectedPatientId] = useState<string>("");
  const [patientsLoading, setPatientsLoading] = useState<boolean>(false);
  const [pendingNurseRequests, setPendingNurseRequests] = useState<number>(0);
  const [refreshKey, setRefreshKey] = useState<number>(0);
  const [apiError, setApiError] = useState<string>("");
  const [patientPickerOpen, setPatientPickerOpen] = useState<boolean>(false);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [sosTriggered, setSosTriggered] = useState<boolean>(false);
  const [sosReceipt, setSosReceipt] = useState<SosTriggerReceipt | null>(null);

  const selectedPatientIdRef = useRef<string>("");
  const patientsRef = useRef<PatientSummary[]>([]);
  const sosReceiptRef = useRef<SosTriggerReceipt | null>(null);
  const fetchSeqRef = useRef<number>(0);
  const appStateRef = useRef<string>(AppState.currentState || "active");

  useEffect(() => {
    selectedPatientIdRef.current = selectedPatientId;
  }, [selectedPatientId]);

  useEffect(() => {
    patientsRef.current = patients;
  }, [patients]);

  useEffect(() => {
    sosReceiptRef.current = sosReceipt;
  }, [sosReceipt]);

  const refreshPatients = useCallback(
    async (keepId: string | null = null, silent = false) => {
      const seq = ++fetchSeqRef.current;
      if (!silent) {
        setPatientsLoading(true);
      }
      try {
        const [patientsRes, pendingRes, healthRes] = await Promise.all([
          curaApi.listPatients(),
          curaApi.listNurseRequests({ status: "pending" }).catch(() => ({ requests: [] })),
          curaApi.getHealth().catch(() => null),
        ]);
        if (seq !== fetchSeqRef.current) return;

        const list = patientsRes.patients || [];
        setPatients(list);
        setPendingNurseRequests((pendingRes.requests || []).length);
        setApiError("");
        if (healthRes) {
          setHealth(healthRes);
        }

        const preferred = keepId || selectedPatientIdRef.current;
        if (preferred && list.some((p) => p.id === preferred)) {
          if (preferred !== selectedPatientIdRef.current) {
            selectedPatientIdRef.current = preferred;
            setSelectedPatientId(preferred);
            AsyncStorage.setItem(SELECTED_PATIENT_STORAGE_KEY, preferred).catch(() => {});
          }
        } else {
          const fallback = list[0]?.id || "";
          selectedPatientIdRef.current = fallback;
          setSelectedPatientId(fallback);
          if (fallback) {
            AsyncStorage.setItem(SELECTED_PATIENT_STORAGE_KEY, fallback).catch(() => {});
          }
        }
      } catch (err) {
        if (seq !== fetchSeqRef.current) return;
        const message =
          err instanceof Error ? err.message : `Unreachable: ${curaApi.baseUrl}`;
        setApiError(message);
        setHealth(null);
      } finally {
        if (!silent && seq === fetchSeqRef.current) {
          setPatientsLoading(false);
        }
      }
    },
    []
  );

  const selectPatient = useCallback(
    (patientId: string) => {
      selectedPatientIdRef.current = patientId;
      setSelectedPatientId(patientId);
      AsyncStorage.setItem(SELECTED_PATIENT_STORAGE_KEY, patientId).catch(() => {});
      setRefreshKey((k) => k + 1);
      refreshPatients(patientId, true);
    },
    [refreshPatients]
  );

  const signIn = useCallback(
    async (profile: NurseProfile) => {
      setActiveNurse(profile);
      await AsyncStorage.setItem(NURSE_SESSION_STORAGE_KEY, JSON.stringify(profile));
      setRefreshKey((k) => k + 1);
      refreshPatients(selectedPatientIdRef.current || null, false);
    },
    [refreshPatients]
  );

  const signOut = useCallback(async () => {
    setPatientPickerOpen(false);
    setSettingsOpen(false);
    setActiveNurse(null);
    await AsyncStorage.removeItem(NURSE_SESSION_STORAGE_KEY).catch(() => {});
  }, []);

  const updateDoctorContact = useCallback(
    async ({ telegramUsername, phone }: { telegramUsername: string; phone: string }) => {
      const cleanTg = telegramUsername.trim().replace(/^@+/, "") || ENV_DEFAULT_DOCTOR_TG;
      const cleanPhone = phone.trim() || ENV_DEFAULT_DOCTOR_PHONE;
      setDoctorTelegramUsername(cleanTg);
      setDoctorPhone(cleanPhone);
      await Promise.all([
        AsyncStorage.setItem(DOCTOR_TG_STORAGE_KEY, cleanTg),
        AsyncStorage.setItem(DOCTOR_PHONE_STORAGE_KEY, cleanPhone),
      ]);
    },
    []
  );

  const activateSosLock = useCallback(async (receipt: SosTriggerReceipt) => {
    sosReceiptRef.current = receipt;
    setSosTriggered(true);
    setSosReceipt(receipt);
    await AsyncStorage.setItem(
      SOS_ACTIVE_STORAGE_KEY,
      JSON.stringify({ active: true, receipt })
    ).catch(() => {});
  }, []);

  const markPatientDosageLocked = useCallback(
    (patientId: string, reason?: string | null) => {
      setPatients((prev) =>
        prev.map((p) =>
          p.id === patientId
            ? {
                ...p,
                dosage_locked: true,
                dosage_lock_reason: reason ?? p.dosage_lock_reason,
              }
            : p
        )
      );
    },
    []
  );

  // Sole unlock path — invoked exclusively from EmergencySOSScreen
  const unlockEmergencyLock = useCallback(async () => {
    const candidateIds = new Set<string>();
    if (selectedPatientIdRef.current) {
      candidateIds.add(selectedPatientIdRef.current);
    }
    if (sosReceiptRef.current?.patientId) {
      candidateIds.add(sosReceiptRef.current.patientId);
    }

    for (const pid of candidateIds) {
      const target = patientsRef.current.find((p) => p.id === pid);
      if (target?.dosage_locked) {
        const vitalsRes = await curaApi.getVitals(target.id, 14);
        await curaApi.updateSlidingScale(target.id, {
          approved_by_doctor:
            vitalsRes.sliding_scale_rules.approved_by_doctor || target.doctor_name,
          unlock_dosage: true,
          rules_json: vitalsRes.sliding_scale_rules.rules_json,
        });
      }
    }

    sosReceiptRef.current = null;
    setSosTriggered(false);
    setSosReceipt(null);
    await AsyncStorage.removeItem(SOS_ACTIVE_STORAGE_KEY).catch(() => {});
    await refreshPatients(selectedPatientIdRef.current || null, false);
    setRefreshKey((k) => k + 1);
  }, [refreshPatients]);

  useEffect(() => {
    let active = true;
    (async () => {
      const [
        resolvedUrl,
        storedSessionRaw,
        storedPatientId,
        storedDocTg,
        storedDocPhone,
        storedSosRaw,
      ] = await Promise.all([
        hydrateStoredApiUrl(),
        AsyncStorage.getItem(NURSE_SESSION_STORAGE_KEY).catch(() => null),
        AsyncStorage.getItem(SELECTED_PATIENT_STORAGE_KEY).catch(() => null),
        AsyncStorage.getItem(DOCTOR_TG_STORAGE_KEY).catch(() => null),
        AsyncStorage.getItem(DOCTOR_PHONE_STORAGE_KEY).catch(() => null),
        AsyncStorage.getItem(SOS_ACTIVE_STORAGE_KEY).catch(() => null),
      ]);
      if (!active) return;

      setApiBaseUrl(resolvedUrl);
      if (storedDocTg && storedDocTg.trim()) {
        setDoctorTelegramUsername(storedDocTg.trim().replace(/^@+/, ""));
      }
      if (storedDocPhone && storedDocPhone.trim()) {
        setDoctorPhone(storedDocPhone.trim());
      }
      if (storedSosRaw) {
        try {
          const parsedSos = JSON.parse(storedSosRaw) as {
            active?: boolean;
            receipt?: SosTriggerReceipt | null;
          };
          if (parsedSos.active) {
            setSosTriggered(true);
            setSosReceipt(parsedSos.receipt || null);
          }
        } catch {
          // ignore malformed stored SOS state
        }
      }
      if (storedSessionRaw) {
        try {
          const parsed = JSON.parse(storedSessionRaw) as Partial<NurseProfile>;
          const matched = PREMADE_NURSE_PROFILES.find(
            (p) => p.id === parsed.id || p.name === parsed.name
          );
          if (matched) {
            setActiveNurse(matched);
          }
        } catch {
          // ignore invalid stored session
        }
      }
      if (storedPatientId) {
        selectedPatientIdRef.current = storedPatientId;
        setSelectedPatientId(storedPatientId);
      }
      setHydrated(true);
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    refreshPatients(selectedPatientIdRef.current || null, false);
  }, [hydrated, apiBaseUrl, refreshPatients]);

  useEffect(() => {
    if (!hydrated || !activeNurse) return;

    const sub = AppState.addEventListener("change", (nextState) => {
      const wasBackground = appStateRef.current !== "active";
      appStateRef.current = nextState;
      if (wasBackground && nextState === "active") {
        refreshPatients(selectedPatientIdRef.current || null, true);
        setRefreshKey((k) => k + 1);
      }
    });

    const interval = setInterval(() => {
      if (appStateRef.current === "active") {
        refreshPatients(selectedPatientIdRef.current || null, true);
      }
    }, POLL_INTERVAL_MS);

    return () => {
      sub.remove();
      clearInterval(interval);
    };
  }, [hydrated, activeNurse, refreshPatients]);

  useEffect(() => {
    if (patientPickerOpen && hydrated) {
      refreshPatients(selectedPatientIdRef.current || null, false);
    }
  }, [patientPickerOpen, hydrated, refreshPatients]);

  const notifyDataMutated = useCallback(
    (keepId: string | null = null) => {
      refreshPatients(keepId || selectedPatientIdRef.current || null, true);
      setRefreshKey((k) => k + 1);
    },
    [refreshPatients]
  );

  const testAndSaveApiUrl = useCallback(async (rawUrl: string) => {
    const normalized = normalizeApiBaseUrl(rawUrl);
    const healthRes = await curaApi.getHealth(normalized);
    const saved = await persistApiUrlOverride(normalized);
    setApiBaseUrl(saved);
    setHealth(healthRes);
    setApiError("");
    setRefreshKey((k) => k + 1);
    return { url: saved, health: healthRes };
  }, []);

  const saveApiUrlWithoutTest = useCallback(async (rawUrl: string) => {
    const saved = await persistApiUrlOverride(rawUrl);
    setApiBaseUrl(saved);
    setRefreshKey((k) => k + 1);
    return saved;
  }, []);

  const resetApiUrl = useCallback(async () => {
    const defaultUrl = await clearApiUrlOverride();
    setApiBaseUrl(defaultUrl);
    setRefreshKey((k) => k + 1);
    return defaultUrl;
  }, []);

  const selectedPatient = useMemo(
    () => patients.find((p) => p.id === selectedPatientId) || null,
    [patients, selectedPatientId]
  );

  const isEmergencyLocked = sosTriggered || Boolean(selectedPatient?.dosage_locked);

  const value = useMemo<NurseContextValue>(
    () => ({
      hydrated,
      apiBaseUrl,
      envDefaultApiUrl: ENV_DEFAULT_API_URL,
      doctorTelegramUsername,
      doctorPhone,
      health,
      activeNurse,
      patients,
      selectedPatientId,
      selectedPatient,
      patientsLoading,
      pendingNurseRequests,
      refreshKey,
      apiError,
      patientPickerOpen,
      settingsOpen,
      sosTriggered,
      sosReceipt,
      isEmergencyLocked,
      setPatientPickerOpen,
      setSettingsOpen,
      signIn,
      signOut,
      selectPatient,
      refreshPatients,
      notifyDataMutated,
      testAndSaveApiUrl,
      saveApiUrlWithoutTest,
      resetApiUrl,
      updateDoctorContact,
      activateSosLock,
      markPatientDosageLocked,
      unlockEmergencyLock,
    }),
    [
      hydrated,
      apiBaseUrl,
      doctorTelegramUsername,
      doctorPhone,
      health,
      activeNurse,
      patients,
      selectedPatientId,
      selectedPatient,
      patientsLoading,
      pendingNurseRequests,
      refreshKey,
      apiError,
      patientPickerOpen,
      settingsOpen,
      sosTriggered,
      sosReceipt,
      isEmergencyLocked,
      signIn,
      signOut,
      selectPatient,
      refreshPatients,
      notifyDataMutated,
      testAndSaveApiUrl,
      saveApiUrlWithoutTest,
      resetApiUrl,
      updateDoctorContact,
      activateSosLock,
      markPatientDosageLocked,
      unlockEmergencyLock,
    ]
  );

  return <NurseContext.Provider value={value}>{children}</NurseContext.Provider>;
}

export function useNurse(): NurseContextValue {
  const ctx = useContext(NurseContext);
  if (!ctx) {
    throw new Error("useNurse must be used inside NurseProvider");
  }
  return ctx;
}
