const API_BASE =
  import.meta.env.VITE_API_BASE_URL ||
  (typeof window !== "undefined" &&
  window.location.hostname !== "localhost" &&
  window.location.hostname !== "127.0.0.1"
    ? "https://cura-f8uw.onrender.com/api/v1"
    : "http://localhost:8000/api/v1");

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.detail || `Request failed (${res.status})`);
    err.status = res.status;
    err.errorCode = data.error_code || "API_ERROR";
    throw err;
  }
  return data;
}

export const curaApi = {
  baseUrl: API_BASE,
  docsUrl: API_BASE.replace(/\/api\/v1\/?$/, "/docs"),

  getHealth: () => request("/health"),
  listPatients: () => request("/patients"),
  getPatient: (id) => request(`/patients/${id}`),
  createPatient: (payload) =>
    request("/patients", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),

  updateCareMode: (id, nurseAssistedMode, updatedByRole = "caregiver") =>
    request(`/patients/${id}/care-mode`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nurse_assisted_mode: nurseAssistedMode,
        updated_by_role: updatedByRole,
      }),
    }),

  searchExcipientCatalog: (q = "") =>
    request(`/excipients/catalog?q=${encodeURIComponent(q)}`),

  getExcipientProfile: (id) => request(`/patients/${id}/excipients/profile`),

  removePrescription: (patientId, prescriptionId) =>
    request(`/patients/${patientId}/excipients/prescriptions/${encodeURIComponent(prescriptionId)}`, {
      method: "DELETE",
    }),

  analyzeExcipientManual: (id, payload) =>
    request(`/patients/${id}/excipients/analyze`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),

  analyzeExcipientImage: (id, file, actorRole = "caregiver", saveToRegimen = true) => {
    const form = new FormData();
    form.append("file", file);
    form.append("actor_role", actorRole);
    form.append("save_to_regimen", String(saveToRegimen));
    return request(`/patients/${id}/excipients/analyze-image`, {
      method: "POST",
      body: form,
    });
  },

  analyzeExcipientImages: async (id, files, actorRole = "caregiver", saveToRegimen = true) => {
    const form = new FormData();
    for (const file of files) {
      form.append("files", file);
    }
    form.append("actor_role", actorRole);
    form.append("save_to_regimen", String(saveToRegimen));
    try {
      return await request(`/patients/${id}/excipients/analyze-images`, {
        method: "POST",
        body: form,
      });
    } catch (err) {
      if (err?.status !== 404 || files.length <= 1) {
        throw err;
      }
      let lastSuccess = null;
      let lastErr = null;
      const mergedMeds = [];
      const seenBrands = new Set();
      for (const file of files) {
        try {
          const single = await curaApi.analyzeExcipientImage(id, file, actorRole, saveToRegimen);
          lastSuccess = single;
          for (const med of single.analyzed_medications || []) {
            const key = (med.brand_name || "").toLowerCase();
            if (key && !seenBrands.has(key)) {
              seenBrands.add(key);
              mergedMeds.push(med);
            }
          }
        } catch (singleErr) {
          lastErr = singleErr;
        }
      }
      if (!lastSuccess) {
        throw lastErr || err;
      }
      return {
        ...lastSuccess,
        analyzed_medications: mergedMeds.length > 0 ? mergedMeds : lastSuccess.analyzed_medications,
        clinical_notice: `Scanned ${files.length} prescription images (${mergedMeds.length} unique medicines matched). ${lastSuccess.clinical_notice || ""}`.trim(),
      };
    }
  },

  getVitals: (id, days = 14) => request(`/patients/${id}/vitals?days=${days}`),

  logVitals: (id, payload) =>
    request(`/patients/${id}/vitals`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),

  updateSlidingScale: (id, payload) =>
    request(`/patients/${id}/sliding-scale`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),

  evaluateDrift: (id, windowDays = 10) =>
    request(`/patients/${id}/drift/evaluate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ window_days: windowDays }),
    }),

  getTimeline: (id, days = 14) => request(`/patients/${id}/timeline?days=${days}`),

  getHandoff: (id) => request(`/patients/${id}/handoff`),

  createHandoff: (id, payload) =>
    request(`/patients/${id}/handoff`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),

  getTelegramPreview: ({ patientId = "", recipientRole = "" } = {}) => {
    const params = new URLSearchParams();
    if (patientId) params.set("patient_id", patientId);
    if (recipientRole) params.set("recipient_role", recipientRole);
    const qs = params.toString();
    return request(`/telegram/preview${qs ? `?${qs}` : ""}`);
  },

  clearTelegramPreview: () =>
    request("/telegram/preview", { method: "DELETE" }),

  getTelegramBotStatus: () => request("/telegram/bot-status"),

  getTelegramLiveFeed: (limit = 12) => request(`/telegram/live-feed?limit=${limit}`),

  sendTelegramPing: (payload) =>
    request("/telegram/ping", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),

  listBengaluruClinics: ({ q = "", specialization = "", shiftType = "", locality = "" } = {}) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (specialization) params.set("specialization", specialization);
    if (shiftType) params.set("shift_type", shiftType);
    if (locality) params.set("locality", locality);
    const qs = params.toString();
    return request(`/nurse-hiring/clinics${qs ? `?${qs}` : ""}`);
  },

  listNurseRequests: ({ patientId = "", status = "", clinicId = "" } = {}) => {
    const params = new URLSearchParams();
    if (patientId) params.set("patient_id", patientId);
    if (status) params.set("status", status);
    if (clinicId) params.set("clinic_id", clinicId);
    const qs = params.toString();
    return request(`/nurse-hiring/requests${qs ? `?${qs}` : ""}`);
  },

  createNurseRequest: (payload) =>
    request("/nurse-hiring/requests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),

  respondNurseRequest: (requestId, payload) =>
    request(`/nurse-hiring/requests/${encodeURIComponent(requestId)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),

  listNursingHomes: ({ city = "", specialty = "", q = "" } = {}) => {
    const params = new URLSearchParams();
    if (city) params.set("city", city);
    if (specialty) params.set("specialty", specialty);
    if (q) params.set("q", q);
    const qs = params.toString();
    return request(`/marketplace/nursing-homes${qs ? `?${qs}` : ""}`);
  },

  listNurseBookings: (patientId) => request(`/patients/${patientId}/nurse-bookings`),

  createNurseBooking: (patientId, payload) =>
    request(`/patients/${patientId}/nurse-bookings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),

  cancelNurseBooking: (patientId, bookingId) =>
    request(`/patients/${patientId}/nurse-bookings/${encodeURIComponent(bookingId)}/cancel`, {
      method: "PATCH",
    }),

  getAssistantStatus: () => request("/assistant/status"),

  chatWithAssistant: (payload) =>
    request("/assistant/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
};
