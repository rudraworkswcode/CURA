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
import { PREMADE_CAREGIVER_PROFILES } from "../data/caregiverProfiles";
import { PREMADE_NURSE_PROFILES } from "../data/nurseProfiles";
import {
  AppUserRole,
  CaregiverProfile,
  CustomCaregiverSignupInput,
  HealthResponse,
  NurseProfile,
  PatientCreateRequest,
  PatientSummary,
  TelegramLiveUpdate,
} from "../types/cura";

const LEGACY_NURSE_SESSION_KEY = "cura_nurse_auth_session_v2";
const AUTH_SESSION_STORAGE_KEY = "cura_auth_session_v3";
const REGISTERED_CAREGIVERS_STORAGE_KEY = "cura_registered_caregivers_v2";
const SELECTED_PATIENT_STORAGE_KEY = "cura_nurse_selected_patient_id";
const DOCTOR_TG_STORAGE_KEY = "cura_nurse_doctor_tg_username";
const DOCTOR_PHONE_STORAGE_KEY = "cura_nurse_doctor_phone";
const SOS_ACTIVE_STORAGE_KEY = "cura_nurse_sos_active_v1";
const POLL_INTERVAL_MS = 12000;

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

export interface LiveBotState {
  bot_username: string;
  bot_link: string;
  telegram_mode: "live" | "simulated_offline";
  webhook_active: boolean;
  connected_subscribers: number;
}

interface StoredAuthSession {
  role: AppUserRole;
  nurse?: NurseProfile;
  caregiver?: CaregiverProfile;
}

function makeInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "CG";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function stripPassword(profile: CaregiverProfile): CaregiverProfile {
  const { password: _hidden, ...safe } = profile;
  return safe;
}

interface NurseContextValue {
  hydrated: boolean;
  apiBaseUrl: string;
  envDefaultApiUrl: string;
  doctorTelegramUsername: string;
  doctorPhone: string;
  health: HealthResponse | null;
  activeRole: AppUserRole | null;
  activeNurse: NurseProfile | null;
  activeCaregiver: CaregiverProfile | null;
  registeredCaregivers: CaregiverProfile[];
  patients: PatientSummary[];
  visiblePatients: PatientSummary[];
  patientsLoaded: boolean;
  selectedPatientId: string;
  selectedPatient: PatientSummary | null;
  patientsLoading: boolean;
  pendingNurseRequests: number;
  refreshKey: number;
  apiError: string;
  patientPickerOpen: boolean;
  settingsOpen: boolean;
  addingPatient: boolean;
  assistantOpen: boolean;
  requiresPatientIntake: boolean;
  liveBot: LiveBotState;
  liveToast: TelegramLiveUpdate | null;
  sosTriggered: boolean;
  sosReceipt: SosTriggerReceipt | null;
  isEmergencyLocked: boolean;
  setPatientPickerOpen: (open: boolean) => void;
  setSettingsOpen: (open: boolean) => void;
  setAddingPatient: (open: boolean) => void;
  setAssistantOpen: (open: boolean) => void;
  dismissLiveToast: () => void;
  signIn: (profile: NurseProfile) => Promise<void>;
  signInCaregiver: (profile: CaregiverProfile) => Promise<void>;
  registerCustomCaregiver: (
    input: CustomCaregiverSignupInput
  ) => Promise<{ ok: true; profile: CaregiverProfile } | { ok: false; error: string }>;
  loginCustomCaregiver: (
    identifier: string,
    password: string
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  createPatientAndLink: (payload: PatientCreateRequest) => Promise<PatientSummary>;
  linkExistingPatient: (patientId: string) => Promise<void>;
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

  const [activeRole, setActiveRole] = useState<AppUserRole | null>(null);
  const [activeNurse, setActiveNurse] = useState<NurseProfile | null>(null);
  const [activeCaregiver, setActiveCaregiver] = useState<CaregiverProfile | null>(null);
  const [registeredCaregivers, setRegisteredCaregivers] = useState<CaregiverProfile[]>([]);

  const [patients, setPatients] = useState<PatientSummary[]>([]);
  const [patientsLoaded, setPatientsLoaded] = useState<boolean>(false);
  const [selectedPatientId, setSelectedPatientId] = useState<string>("");
  const [patientsLoading, setPatientsLoading] = useState<boolean>(false);
  const [pendingNurseRequests, setPendingNurseRequests] = useState<number>(0);
  const [refreshKey, setRefreshKey] = useState<number>(0);
  const [apiError, setApiError] = useState<string>("");

  const [patientPickerOpen, setPatientPickerOpen] = useState<boolean>(false);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [addingPatient, setAddingPatient] = useState<boolean>(false);
  const [assistantOpen, setAssistantOpen] = useState<boolean>(false);

  const [liveBot, setLiveBot] = useState<LiveBotState>({
    bot_username: "cura1bot",
    bot_link: "https://t.me/cura1bot",
    telegram_mode: "live",
    webhook_active: false,
    connected_subscribers: 0,
  });
  const [liveToast, setLiveToast] = useState<TelegramLiveUpdate | null>(null);

  const [sosTriggered, setSosTriggered] = useState<boolean>(false);
  const [sosReceipt, setSosReceipt] = useState<SosTriggerReceipt | null>(null);

  const selectedPatientIdRef = useRef<string>("");
  const patientsRef = useRef<PatientSummary[]>([]);
  const activeRoleRef = useRef<AppUserRole | null>(null);
  const activeCaregiverRef = useRef<CaregiverProfile | null>(null);
  const registeredCaregiversRef = useRef<CaregiverProfile[]>([]);
  const sosReceiptRef = useRef<SosTriggerReceipt | null>(null);
  const fetchSeqRef = useRef<number>(0);
  const lastSyncVersionRef = useRef<number>(0);
  const appStateRef = useRef<string>(AppState.currentState || "active");

  useEffect(() => {
    selectedPatientIdRef.current = selectedPatientId;
  }, [selectedPatientId]);

  useEffect(() => {
    patientsRef.current = patients;
  }, [patients]);

  useEffect(() => {
    activeRoleRef.current = activeRole;
  }, [activeRole]);

  useEffect(() => {
    activeCaregiverRef.current = activeCaregiver;
  }, [activeCaregiver]);

  useEffect(() => {
    registeredCaregiversRef.current = registeredCaregivers;
  }, [registeredCaregivers]);

  useEffect(() => {
    sosReceiptRef.current = sosReceipt;
  }, [sosReceipt]);

  const computeSelectableList = useCallback(
    (
      allPatients: PatientSummary[],
      roleOverride?: AppUserRole | null,
      caregiverOverride?: CaregiverProfile | null
    ): PatientSummary[] => {
      const role = roleOverride !== undefined ? roleOverride : activeRoleRef.current;
      const cg = caregiverOverride !== undefined ? caregiverOverride : activeCaregiverRef.current;
      if (role === "caregiver" && cg && !cg.isSample) {
        const allowed = new Set(cg.patientIds || []);
        return allPatients.filter((p) => allowed.has(p.id));
      }
      return allPatients;
    },
    []
  );

  const refreshPatients = useCallback(
    async (
      keepId: string | null = null,
      silent = false,
      roleOverride?: AppUserRole | null,
      caregiverOverride?: CaregiverProfile | null
    ) => {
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
        setPatientsLoaded(true);
        setPendingNurseRequests((pendingRes.requests || []).length);
        setApiError("");
        if (healthRes) {
          setHealth(healthRes);
        }

        const selectable = computeSelectableList(list, roleOverride, caregiverOverride);
        const cg =
          caregiverOverride !== undefined ? caregiverOverride : activeCaregiverRef.current;
        const role = roleOverride !== undefined ? roleOverride : activeRoleRef.current;
        const preferred =
          keepId ||
          selectedPatientIdRef.current ||
          (role === "caregiver" ? cg?.patientIds?.[0] || "" : "");

        if (preferred && selectable.some((p) => p.id === preferred)) {
          if (preferred !== selectedPatientIdRef.current) {
            selectedPatientIdRef.current = preferred;
            setSelectedPatientId(preferred);
            AsyncStorage.setItem(SELECTED_PATIENT_STORAGE_KEY, preferred).catch(() => {});
          }
        } else {
          const fallback = selectable[0]?.id || "";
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
    [computeSelectableList]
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
      activeRoleRef.current = "nurse";
      activeCaregiverRef.current = null;
      setActiveRole("nurse");
      setActiveNurse(profile);
      setActiveCaregiver(null);
      setAddingPatient(false);
      setAssistantOpen(false);
      const session: StoredAuthSession = { role: "nurse", nurse: profile };
      await AsyncStorage.setItem(AUTH_SESSION_STORAGE_KEY, JSON.stringify(session)).catch(
        () => {}
      );
      setRefreshKey((k) => k + 1);
      refreshPatients(selectedPatientIdRef.current || null, false, "nurse", null);
    },
    [refreshPatients]
  );

  const signInCaregiver = useCallback(
    async (profile: CaregiverProfile) => {
      const safeProfile = stripPassword(profile);
      activeRoleRef.current = "caregiver";
      activeCaregiverRef.current = safeProfile;
      setActiveRole("caregiver");
      setActiveNurse(null);
      setActiveCaregiver(safeProfile);
      setAddingPatient(false);
      setAssistantOpen(false);
      const preferredPatient = safeProfile.patientIds?.[0] || "";
      selectedPatientIdRef.current = preferredPatient;
      setSelectedPatientId(preferredPatient);
      if (preferredPatient) {
        AsyncStorage.setItem(SELECTED_PATIENT_STORAGE_KEY, preferredPatient).catch(() => {});
      }
      const session: StoredAuthSession = { role: "caregiver", caregiver: safeProfile };
      await AsyncStorage.setItem(AUTH_SESSION_STORAGE_KEY, JSON.stringify(session)).catch(
        () => {}
      );
      setRefreshKey((k) => k + 1);
      refreshPatients(preferredPatient || null, false, "caregiver", safeProfile);
    },
    [refreshPatients]
  );

  const registerCustomCaregiver = useCallback(
    async (
      input: CustomCaregiverSignupInput
    ): Promise<{ ok: true; profile: CaregiverProfile } | { ok: false; error: string }> => {
      const cleanName = input.name.trim();
      const cleanEmail = input.email.trim().toLowerCase();
      const cleanPhone = input.phone.trim();
      const cleanPhoneDigits = cleanPhone.replace(/\D/g, "");
      const cleanCity = input.city.trim();
      const cleanPincode = input.pincode.trim();
      const cleanRelation = input.relation.trim();
      const cleanPassword = input.password.trim();

      if (!cleanName) return { ok: false, error: "Enter full name." };
      if (!input.age || input.age < 1 || input.age > 120) {
        return { ok: false, error: "Enter a valid age." };
      }
      if (!input.gender) return { ok: false, error: "Select gender." };
      if (cleanPhoneDigits.length < 10) {
        return { ok: false, error: "Enter a 10-digit mobile number." };
      }
      if (!cleanCity) return { ok: false, error: "Enter city." };
      if (cleanPincode.length < 4) return { ok: false, error: "Enter pincode." };
      if (!cleanRelation) return { ok: false, error: "Select relationship." };
      if (!cleanEmail || !cleanEmail.includes("@")) {
        return { ok: false, error: "Enter a valid email address." };
      }
      if (cleanPassword.length < 6) {
        return { ok: false, error: "Password must be at least 6 characters." };
      }

      const existing = registeredCaregiversRef.current;
      const allKnown = [...PREMADE_CAREGIVER_PROFILES, ...existing];
      const duplicate = allKnown.find(
        (p) =>
          p.email.toLowerCase() === cleanEmail ||
          (cleanPhoneDigits && p.phone.replace(/\D/g, "") === cleanPhoneDigits)
      );
      if (duplicate) {
        return { ok: false, error: "Account already exists. Sign in instead." };
      }

      const newProfile: CaregiverProfile = {
        id: `caregiver-custom-${Date.now()}`,
        name: cleanName,
        initials: makeInitials(cleanName),
        isSample: false,
        relation: cleanRelation,
        age: input.age,
        gender: input.gender,
        phone: cleanPhone,
        city: cleanCity,
        pincode: cleanPincode,
        email: cleanEmail,
        password: cleanPassword,
        patientIds: [],
        subtitle: `${cleanRelation} · ${cleanCity}`,
        createdAt: new Date().toISOString(),
      };

      const nextList = [...existing, newProfile];
      registeredCaregiversRef.current = nextList;
      setRegisteredCaregivers(nextList);
      await AsyncStorage.setItem(
        REGISTERED_CAREGIVERS_STORAGE_KEY,
        JSON.stringify(nextList)
      ).catch(() => {});

      return { ok: true, profile: stripPassword(newProfile) };
    },
    []
  );

  const loginCustomCaregiver = useCallback(
    async (
      identifier: string,
      password: string
    ): Promise<{ ok: true } | { ok: false; error: string }> => {
      const cleanId = identifier.trim().toLowerCase();
      const cleanDigits = cleanId.replace(/\D/g, "");
      if (!cleanId) return { ok: false, error: "Enter registered email or phone." };
      if (!password.trim()) return { ok: false, error: "Enter password." };

      const matched = registeredCaregiversRef.current.find(
        (p) =>
          p.email.toLowerCase() === cleanId ||
          (cleanDigits.length >= 10 && p.phone.replace(/\D/g, "") === cleanDigits)
      );
      if (!matched) {
        return { ok: false, error: "No caregiver profile found. Sign up first." };
      }
      if ((matched.password || "") !== password.trim()) {
        return { ok: false, error: "Incorrect password." };
      }

      await signInCaregiver(matched);
      return { ok: true };
    },
    [signInCaregiver]
  );

  const persistCaregiverPatientIds = useCallback(async (nextIds: string[]) => {
    const current = activeCaregiverRef.current;
    if (!current) return null;
    const updatedCaregiver: CaregiverProfile = { ...current, patientIds: nextIds };
    activeCaregiverRef.current = updatedCaregiver;
    setActiveCaregiver(updatedCaregiver);

    const session: StoredAuthSession = {
      role: "caregiver",
      caregiver: stripPassword(updatedCaregiver),
    };
    await AsyncStorage.setItem(AUTH_SESSION_STORAGE_KEY, JSON.stringify(session)).catch(
      () => {}
    );

    if (!current.isSample) {
      const nextRegistry = registeredCaregiversRef.current.map((p) =>
        p.id === current.id ? { ...p, patientIds: nextIds } : p
      );
      registeredCaregiversRef.current = nextRegistry;
      setRegisteredCaregivers(nextRegistry);
      await AsyncStorage.setItem(
        REGISTERED_CAREGIVERS_STORAGE_KEY,
        JSON.stringify(nextRegistry)
      ).catch(() => {});
    }

    return updatedCaregiver;
  }, []);

  const createPatientAndLink = useCallback(
    async (payload: PatientCreateRequest): Promise<PatientSummary> => {
      const created = await curaApi.createPatient(payload);
      const current = activeCaregiverRef.current;
      let updatedCaregiver = current;
      if (current) {
        const nextIds = Array.from(new Set([...(current.patientIds || []), created.id]));
        updatedCaregiver = await persistCaregiverPatientIds(nextIds);
      }

      setPatients((prev) =>
        prev.some((p) => p.id === created.id) ? prev : [...prev, created]
      );
      selectedPatientIdRef.current = created.id;
      setSelectedPatientId(created.id);
      AsyncStorage.setItem(SELECTED_PATIENT_STORAGE_KEY, created.id).catch(() => {});
      setAddingPatient(false);
      await refreshPatients(created.id, false, "caregiver", updatedCaregiver);
      setRefreshKey((k) => k + 1);
      return created;
    },
    [persistCaregiverPatientIds, refreshPatients]
  );

  const linkExistingPatient = useCallback(
    async (patientId: string) => {
      const current = activeCaregiverRef.current;
      let updatedCaregiver = current;
      if (current) {
        const nextIds = Array.from(new Set([...(current.patientIds || []), patientId]));
        updatedCaregiver = await persistCaregiverPatientIds(nextIds);
      }
      selectedPatientIdRef.current = patientId;
      setSelectedPatientId(patientId);
      AsyncStorage.setItem(SELECTED_PATIENT_STORAGE_KEY, patientId).catch(() => {});
      setAddingPatient(false);
      await refreshPatients(patientId, false, "caregiver", updatedCaregiver);
      setRefreshKey((k) => k + 1);
    },
    [persistCaregiverPatientIds, refreshPatients]
  );

  const signOut = useCallback(async () => {
    setPatientPickerOpen(false);
    setSettingsOpen(false);
    setAddingPatient(false);
    setAssistantOpen(false);
    setLiveToast(null);
    activeRoleRef.current = null;
    activeCaregiverRef.current = null;
    setActiveRole(null);
    setActiveNurse(null);
    setActiveCaregiver(null);
    await Promise.all([
      AsyncStorage.removeItem(AUTH_SESSION_STORAGE_KEY).catch(() => {}),
      AsyncStorage.removeItem(LEGACY_NURSE_SESSION_KEY).catch(() => {}),
    ]);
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

  // Sole nurse unlock path — invoked exclusively from EmergencySOSScreen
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
        storedV3SessionRaw,
        legacyNurseSessionRaw,
        storedRegisteredCaregiversRaw,
        storedPatientId,
        storedDocTg,
        storedDocPhone,
        storedSosRaw,
      ] = await Promise.all([
        hydrateStoredApiUrl(),
        AsyncStorage.getItem(AUTH_SESSION_STORAGE_KEY).catch(() => null),
        AsyncStorage.getItem(LEGACY_NURSE_SESSION_KEY).catch(() => null),
        AsyncStorage.getItem(REGISTERED_CAREGIVERS_STORAGE_KEY).catch(() => null),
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

      let parsedRegistry: CaregiverProfile[] = [];
      if (storedRegisteredCaregiversRaw) {
        try {
          const arr = JSON.parse(storedRegisteredCaregiversRaw);
          if (Array.isArray(arr)) {
            parsedRegistry = arr;
            registeredCaregiversRef.current = arr;
            setRegisteredCaregivers(arr);
          }
        } catch {
          // ignore malformed stored caregivers
        }
      }

      if (storedSosRaw) {
        try {
          const parsedSos = JSON.parse(storedSosRaw) as {
            active?: boolean;
            receipt?: SosTriggerReceipt | null;
          };
          if (parsedSos.active) {
            sosReceiptRef.current = parsedSos.receipt || null;
            setSosTriggered(true);
            setSosReceipt(parsedSos.receipt || null);
          }
        } catch {
          // ignore malformed stored SOS state
        }
      }

      let restoredSession = false;
      if (storedV3SessionRaw) {
        try {
          const parsed = JSON.parse(storedV3SessionRaw) as StoredAuthSession;
          if (parsed.role === "nurse" && parsed.nurse) {
            const matched = PREMADE_NURSE_PROFILES.find(
              (p) => p.id === parsed.nurse?.id || p.name === parsed.nurse?.name
            );
            if (matched) {
              activeRoleRef.current = "nurse";
              setActiveRole("nurse");
              setActiveNurse(matched);
              restoredSession = true;
            }
          } else if (parsed.role === "caregiver" && parsed.caregiver) {
            const cg = parsed.caregiver;
            const matchedSample = PREMADE_CAREGIVER_PROFILES.find((p) => p.id === cg.id);
            const matchedCustom = parsedRegistry.find((p) => p.id === cg.id);
            const resolvedCg = matchedCustom
              ? stripPassword(matchedCustom)
              : matchedSample
              ? {
                  ...matchedSample,
                  patientIds:
                    Array.isArray(cg.patientIds) && cg.patientIds.length > 0
                      ? cg.patientIds
                      : matchedSample.patientIds,
                }
              : stripPassword(cg);
            activeRoleRef.current = "caregiver";
            activeCaregiverRef.current = resolvedCg;
            setActiveRole("caregiver");
            setActiveCaregiver(resolvedCg);
            restoredSession = true;
          }
        } catch {
          // ignore invalid v3 session
        }
      }

      if (!restoredSession && legacyNurseSessionRaw) {
        try {
          const parsed = JSON.parse(legacyNurseSessionRaw) as Partial<NurseProfile>;
          const matched = PREMADE_NURSE_PROFILES.find(
            (p) => p.id === parsed.id || p.name === parsed.name
          );
          if (matched) {
            activeRoleRef.current = "nurse";
            setActiveRole("nurse");
            setActiveNurse(matched);
          }
        } catch {
          // ignore invalid legacy session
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

  // Live foreground sync with backend + @cura1bot live feed
  useEffect(() => {
    if (!hydrated || !activeRole) return;
    let cancelled = false;

    async function pollLiveFeed() {
      if (appStateRef.current !== "active") return;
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
          refreshPatients(selectedPatientIdRef.current || null, true);
          setRefreshKey((k) => k + 1);
          if (feed.latest_update && activeRoleRef.current === "caregiver") {
            setLiveToast(feed.latest_update);
          }
        }
        lastSyncVersionRef.current = nextVersion;
      } catch {
        // ignore transient polling errors
      }
    }

    pollLiveFeed();

    const sub = AppState.addEventListener("change", (nextState) => {
      const wasBackground = appStateRef.current !== "active";
      appStateRef.current = nextState;
      if (wasBackground && nextState === "active") {
        refreshPatients(selectedPatientIdRef.current || null, true);
        setRefreshKey((k) => k + 1);
        pollLiveFeed();
      }
    });

    const interval = setInterval(() => {
      if (appStateRef.current === "active") {
        refreshPatients(selectedPatientIdRef.current || null, true);
        pollLiveFeed();
      }
    }, POLL_INTERVAL_MS);

    return () => {
      cancelled = true;
      sub.remove();
      clearInterval(interval);
    };
  }, [hydrated, activeRole, refreshPatients]);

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

  const dismissLiveToast = useCallback(() => {
    setLiveToast(null);
  }, []);

  const visiblePatients = useMemo(
    () => computeSelectableList(patients, activeRole, activeCaregiver),
    [patients, activeRole, activeCaregiver, computeSelectableList]
  );

  const selectedPatient = useMemo(
    () =>
      visiblePatients.find((p) => p.id === selectedPatientId) ||
      visiblePatients[0] ||
      null,
    [visiblePatients, selectedPatientId]
  );

  const requiresPatientIntake = Boolean(
    activeRole === "caregiver" &&
      activeCaregiver &&
      (addingPatient ||
        (!activeCaregiver.isSample &&
          patientsLoaded &&
          !apiError &&
          visiblePatients.length === 0))
  );

  // Nurse views keep the full-screen red SOS lock & SOS-only unlock unchanged from V1.
  const isEmergencyLocked =
    activeRole === "nurse" && (sosTriggered || Boolean(selectedPatient?.dosage_locked));

  const value = useMemo<NurseContextValue>(
    () => ({
      hydrated,
      apiBaseUrl,
      envDefaultApiUrl: ENV_DEFAULT_API_URL,
      doctorTelegramUsername,
      doctorPhone,
      health,
      activeRole,
      activeNurse,
      activeCaregiver,
      registeredCaregivers,
      patients,
      visiblePatients,
      patientsLoaded,
      selectedPatientId,
      selectedPatient,
      patientsLoading,
      pendingNurseRequests,
      refreshKey,
      apiError,
      patientPickerOpen,
      settingsOpen,
      addingPatient,
      assistantOpen,
      requiresPatientIntake,
      liveBot,
      liveToast,
      sosTriggered,
      sosReceipt,
      isEmergencyLocked,
      setPatientPickerOpen,
      setSettingsOpen,
      setAddingPatient,
      setAssistantOpen,
      dismissLiveToast,
      signIn,
      signInCaregiver,
      registerCustomCaregiver,
      loginCustomCaregiver,
      createPatientAndLink,
      linkExistingPatient,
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
      activeRole,
      activeNurse,
      activeCaregiver,
      registeredCaregivers,
      patients,
      visiblePatients,
      patientsLoaded,
      selectedPatientId,
      selectedPatient,
      patientsLoading,
      pendingNurseRequests,
      refreshKey,
      apiError,
      patientPickerOpen,
      settingsOpen,
      addingPatient,
      assistantOpen,
      requiresPatientIntake,
      liveBot,
      liveToast,
      sosTriggered,
      sosReceipt,
      isEmergencyLocked,
      dismissLiveToast,
      signIn,
      signInCaregiver,
      registerCustomCaregiver,
      loginCustomCaregiver,
      createPatientAndLink,
      linkExistingPatient,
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
