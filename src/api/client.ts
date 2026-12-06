import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  ActorRole,
  AssistantChatRequest,
  AssistantChatResponse,
  AssistantStatusResponse,
  CareModeUpdateResponse,
  CareTimelineResponse,
  CatalogResponse,
  DriftEvaluateResponse,
  ExcipientAnalyzeResponse,
  ExcipientManualAnalyzeRequest,
  ExcipientProfileResponse,
  ExcipientRemoveResponse,
  HealthResponse,
  NurseClinicListResponse,
  NurseHireRequestAction,
  NurseHireRequestCreate,
  NurseHireRequestListResponse,
  NurseHireRequestRecord,
  PatientCreateRequest,
  PatientDetail,
  PatientListResponse,
  PatientSummary,
  PickedImageAsset,
  ShiftHandoffCreateRequest,
  ShiftHandoffRecord,
  ShiftHandoffResponse,
  SlidingScaleUpdateRequest,
  SlidingScaleUpdateResponse,
  TelegramBotStatusResponse,
  TelegramClearResponse,
  TelegramLiveFeedResponse,
  TelegramPingRequest,
  TelegramPingResponse,
  TelegramPreviewResponse,
  VitalsHistoryResponse,
  VitalsLogCreateRequest,
  VitalsLogCreateResponse,
} from "../types/cura";

export const LIVE_WEB_APP_URL = "https://cura-sahaya.vercel.app/";
export const LIVE_API_BASE_URL = "https://cura-f8uw.onrender.com/api/v1";

const LEGACY_API_URL_KEY = "cura_nurse_api_url_override";
export const API_URL_STORAGE_KEY = "cura_nurse_api_url_override_v2";

function isLocalOnlyUrl(url: string): boolean {
  return /^https?:\/\/(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(
    url.trim()
  );
}

export function normalizeApiBaseUrl(rawUrl: string): string {
  let cleaned = (rawUrl || "").trim();
  if (!cleaned) {
    return LIVE_API_BASE_URL;
  }
  if (!/^https?:\/\//i.test(cleaned)) {
    cleaned = isLocalOnlyUrl(`http://${cleaned}`)
      ? `http://${cleaned}`
      : `https://${cleaned}`;
  }
  cleaned = cleaned.replace(/\/+$/, "");
  cleaned = cleaned.replace(/\/(docs|openapi\.json)$/i, "");
  if (!/\/api\/v1$/i.test(cleaned)) {
    cleaned = `${cleaned}/api/v1`;
  }
  return cleaned;
}

const rawEnvUrl = (process.env.EXPO_PUBLIC_API_URL || "").trim();
export const ENV_DEFAULT_API_URL =
  rawEnvUrl && !isLocalOnlyUrl(rawEnvUrl)
    ? normalizeApiBaseUrl(rawEnvUrl)
    : LIVE_API_BASE_URL;

let activeBaseUrl = ENV_DEFAULT_API_URL;

export function getActiveApiBaseUrl(): string {
  return activeBaseUrl;
}

export function setActiveApiBaseUrl(nextUrl: string): string {
  activeBaseUrl = normalizeApiBaseUrl(nextUrl);
  return activeBaseUrl;
}

export async function hydrateStoredApiUrl(): Promise<string> {
  try {
    await AsyncStorage.removeItem(LEGACY_API_URL_KEY).catch(() => {});
    const stored = await AsyncStorage.getItem(API_URL_STORAGE_KEY);
    if (stored && stored.trim() && !isLocalOnlyUrl(stored)) {
      return setActiveApiBaseUrl(stored);
    }
  } catch {
    // Fall back to live server default
  }
  return setActiveApiBaseUrl(ENV_DEFAULT_API_URL);
}

export async function persistApiUrlOverride(nextUrl: string): Promise<string> {
  const normalized = setActiveApiBaseUrl(nextUrl);
  await AsyncStorage.setItem(API_URL_STORAGE_KEY, normalized);
  return normalized;
}

export async function clearApiUrlOverride(): Promise<string> {
  await AsyncStorage.removeItem(API_URL_STORAGE_KEY);
  return setActiveApiBaseUrl(ENV_DEFAULT_API_URL);
}

export class CuraApiError extends Error {
  status?: number;
  errorCode: string;

  constructor(message: string, options?: { status?: number; errorCode?: string }) {
    super(message);
    this.name = "CuraApiError";
    this.status = options?.status;
    this.errorCode = options?.errorCode || "API_ERROR";
  }
}

function extractErrorMessage(data: unknown, fallbackStatus: number): string {
  if (data && typeof data === "object" && "detail" in data) {
    const detail = (data as { detail: unknown }).detail;
    if (typeof detail === "string" && detail.trim()) {
      return detail;
    }
    if (Array.isArray(detail) && detail.length > 0) {
      const first = detail[0] as { msg?: string; loc?: (string | number)[] };
      const field = Array.isArray(first?.loc) ? first.loc.slice(1).join(".") : "";
      return field && first?.msg
        ? `${field}: ${first.msg}`
        : first?.msg || `Validation error (${fallbackStatus})`;
    }
  }
  return `Request failed (${fallbackStatus})`;
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  timeoutMs = 30000,
  baseUrlOverride?: string
): Promise<T> {
  const targetBase = baseUrlOverride ? normalizeApiBaseUrl(baseUrlOverride) : activeBaseUrl;
  const method = (options.method || "GET").toUpperCase();

  let requestPath = path;
  if (method === "GET") {
    const sep = path.includes("?") ? "&" : "?";
    requestPath = `${path}${sep}_ts=${Date.now()}`;
  }

  const url = `${targetBase}${requestPath}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const mergedHeaders: Record<string, string> = {
    Accept: "application/json",
    ...(method === "GET"
      ? {
          "Cache-Control": "no-cache, no-store, must-revalidate",
          Pragma: "no-cache",
        }
      : {}),
    ...(options.headers as Record<string, string> | undefined),
  };

  try {
    const res = await fetch(url, {
      ...options,
      method,
      headers: mergedHeaders,
      cache: "no-store",
      signal: controller.signal,
    });
    const text = await res.text();
    let data: Record<string, unknown> = {};
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = {};
      }
    }

    if (!res.ok) {
      throw new CuraApiError(extractErrorMessage(data, res.status), {
        status: res.status,
        errorCode:
          typeof data.error_code === "string" ? data.error_code : `HTTP_${res.status}`,
      });
    }
    return data as T;
  } catch (err) {
    if (err instanceof CuraApiError) {
      throw err;
    }
    if (err instanceof Error && err.name === "AbortError") {
      throw new CuraApiError(`Server timeout (${targetBase})`, {
        errorCode: "TIMEOUT",
      });
    }
    const msg = err instanceof Error ? err.message : "Network error";
    throw new CuraApiError(`Unreachable: ${targetBase} (${msg})`, {
      errorCode: "NETWORK_ERROR",
    });
  } finally {
    clearTimeout(timer);
  }
}

function normalizeUploadImageMeta(asset: PickedImageAsset): {
  uri: string;
  name: string;
  type: string;
} {
  const rawUri = (asset.uri || "").trim();
  const uri =
    rawUri && !/^(file|content|ph|assets-library|https?):\/\//i.test(rawUri)
      ? `file://${rawUri}`
      : rawUri;

  const rawMime = (asset.mimeType || "").toLowerCase().split(";")[0].trim();
  const rawName = (asset.fileName || rawUri.split("/").pop() || "prescription.jpg").trim();

  let mimeType = "image/jpeg";
  let ext = ".jpg";

  if (rawMime === "image/png" || /\.png$/i.test(rawName)) {
    mimeType = "image/png";
    ext = ".png";
  } else if (rawMime === "image/webp" || /\.webp$/i.test(rawName)) {
    mimeType = "image/webp";
    ext = ".webp";
  } else {
    mimeType = "image/jpeg";
    ext = ".jpg";
  }

  const baseName = rawName.replace(/\?.*$/, "").replace(/\.[^.]+$/, "") || "prescription";
  const safeName = `${baseName}${ext}`;
  return { uri, name: safeName, type: mimeType };
}

/**
 * Native XMLHttpRequest multipart uploader for React Native (Expo Go).
 * Avoids Android OkHttp fetch + FormData / AbortSignal network bugs.
 */
function uploadMultipart<T>(
  path: string,
  formData: FormData,
  timeoutMs = 90000
): Promise<T> {
  const url = `${activeBaseUrl}${path}`;
  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.timeout = timeoutMs;
    xhr.setRequestHeader("Accept", "application/json");

    xhr.onload = () => {
      const text = xhr.responseText || "";
      let data: Record<string, unknown> = {};
      if (text) {
        try {
          data = JSON.parse(text);
        } catch {
          data = {};
        }
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(data as T);
      } else {
        reject(
          new CuraApiError(extractErrorMessage(data, xhr.status || 500), {
            status: xhr.status,
            errorCode:
              typeof data.error_code === "string"
                ? data.error_code
                : `HTTP_${xhr.status || 500}`,
          })
        );
      }
    };

    xhr.onerror = () => {
      reject(
        new CuraApiError(`Upload failed to ${activeBaseUrl}`, {
          errorCode: "UPLOAD_NETWORK_ERROR",
        })
      );
    };

    xhr.ontimeout = () => {
      reject(
        new CuraApiError("OCR timed out. Try a clearer or closer photo.", {
          errorCode: "TIMEOUT",
        })
      );
    };

    xhr.send(formData);
  });
}

export const curaApi = {
  get baseUrl() {
    return activeBaseUrl;
  },

  getHealth: (baseUrlOverride?: string) =>
    request<HealthResponse>("/health", {}, 20000, baseUrlOverride),

  listPatients: () => request<PatientListResponse>("/patients"),

  getPatient: (id: string) => request<PatientDetail>(`/patients/${encodeURIComponent(id)}`),

  createPatient: (payload: PatientCreateRequest) =>
    request<PatientSummary>("/patients", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),

  updateCareMode: (
    patientId: string,
    nurseAssistedMode: boolean,
    updatedByRole: ActorRole = "caregiver"
  ) =>
    request<CareModeUpdateResponse>(
      `/patients/${encodeURIComponent(patientId)}/care-mode`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nurse_assisted_mode: nurseAssistedMode,
          updated_by_role: updatedByRole,
        }),
      }
    ),

  listBengaluruClinics: ({
    q = "",
    specialization = "",
    shiftType = "",
    locality = "",
  }: {
    q?: string;
    specialization?: string;
    shiftType?: string;
    locality?: string;
  } = {}) => {
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (specialization) params.set("specialization", specialization);
    if (shiftType) params.set("shift_type", shiftType);
    if (locality) params.set("locality", locality);
    const qs = params.toString();
    return request<NurseClinicListResponse>(
      `/nurse-hiring/clinics${qs ? `?${qs}` : ""}`
    );
  },

  listNurseRequests: ({
    patientId = "",
    status = "",
    clinicId = "",
  }: { patientId?: string; status?: string; clinicId?: string } = {}) => {
    const params = new URLSearchParams();
    if (patientId) params.set("patient_id", patientId);
    if (status) params.set("status", status);
    if (clinicId) params.set("clinic_id", clinicId);
    const qs = params.toString();
    return request<NurseHireRequestListResponse>(
      `/nurse-hiring/requests${qs ? `?${qs}` : ""}`
    );
  },

  createNurseRequest: (payload: NurseHireRequestCreate) =>
    request<NurseHireRequestRecord>("/nurse-hiring/requests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),

  respondNurseRequest: (requestId: string, payload: NurseHireRequestAction) =>
    request<NurseHireRequestRecord>(
      `/nurse-hiring/requests/${encodeURIComponent(requestId)}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }
    ),

  searchExcipientCatalog: (q = "") =>
    request<CatalogResponse>(`/excipients/catalog?q=${encodeURIComponent(q)}`),

  getExcipientProfile: (patientId: string) =>
    request<ExcipientProfileResponse>(
      `/patients/${encodeURIComponent(patientId)}/excipients/profile`
    ),

  removePrescription: (patientId: string, prescriptionId: string) =>
    request<ExcipientRemoveResponse>(
      `/patients/${encodeURIComponent(patientId)}/excipients/prescriptions/${encodeURIComponent(
        prescriptionId
      )}`,
      { method: "DELETE" }
    ),

  analyzeExcipientManual: (patientId: string, payload: ExcipientManualAnalyzeRequest) =>
    request<ExcipientAnalyzeResponse>(
      `/patients/${encodeURIComponent(patientId)}/excipients/analyze`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }
    ),

  analyzeExcipientImage: (
    patientId: string,
    asset: PickedImageAsset,
    actorRole: "nurse" | "caregiver" = "nurse",
    saveToRegimen = true
  ) => {
    const { uri, name, type } = normalizeUploadImageMeta(asset);
    const form = new FormData();
    form.append("file", { uri, name, type } as unknown as Blob);
    form.append("actor_role", actorRole);
    form.append("save_to_regimen", String(saveToRegimen));
    return uploadMultipart<ExcipientAnalyzeResponse>(
      `/patients/${encodeURIComponent(patientId)}/excipients/analyze-image`,
      form,
      90000
    );
  },

  getVitals: (patientId: string, days = 14) =>
    request<VitalsHistoryResponse>(
      `/patients/${encodeURIComponent(patientId)}/vitals?days=${days}`
    ),

  logVitals: (patientId: string, payload: VitalsLogCreateRequest) =>
    request<VitalsLogCreateResponse>(
      `/patients/${encodeURIComponent(patientId)}/vitals`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }
    ),

  updateSlidingScale: (patientId: string, payload: SlidingScaleUpdateRequest) =>
    request<SlidingScaleUpdateResponse>(
      `/patients/${encodeURIComponent(patientId)}/sliding-scale`,
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }
    ),

  evaluateDrift: (patientId: string, windowDays = 10) =>
    request<DriftEvaluateResponse>(
      `/patients/${encodeURIComponent(patientId)}/drift/evaluate`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ window_days: windowDays }),
      }
    ),

  getTimeline: (patientId: string, days = 14) =>
    request<CareTimelineResponse>(
      `/patients/${encodeURIComponent(patientId)}/timeline?days=${days}`
    ),

  getHandoff: (patientId: string) =>
    request<ShiftHandoffResponse>(
      `/patients/${encodeURIComponent(patientId)}/handoff`
    ),

  createHandoff: (patientId: string, payload: ShiftHandoffCreateRequest) =>
    request<ShiftHandoffRecord>(
      `/patients/${encodeURIComponent(patientId)}/handoff`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }
    ),

  getTelegramPreview: ({
    patientId = "",
    recipientRole = "",
    limit = 30,
  }: {
    patientId?: string;
    recipientRole?: string;
    limit?: number;
  } = {}) => {
    const params = new URLSearchParams();
    if (patientId) params.set("patient_id", patientId);
    if (recipientRole) params.set("recipient_role", recipientRole);
    params.set("limit", String(limit));
    return request<TelegramPreviewResponse>(`/telegram/preview?${params.toString()}`);
  },

  clearTelegramPreview: () =>
    request<TelegramClearResponse>("/telegram/preview", { method: "DELETE" }),

  getTelegramLiveFeed: (limit = 10) =>
    request<TelegramLiveFeedResponse>(`/telegram/live-feed?limit=${limit}`),

  sendTelegramPing: (payload: TelegramPingRequest) =>
    request<TelegramPingResponse>("/telegram/ping", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),

  getTelegramBotStatus: () =>
    request<TelegramBotStatusResponse>("/telegram/bot-status"),

  getAssistantStatus: () => request<AssistantStatusResponse>("/assistant/status"),

  chatWithAssistant: (payload: AssistantChatRequest) =>
    request<AssistantChatResponse>("/assistant/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
};
