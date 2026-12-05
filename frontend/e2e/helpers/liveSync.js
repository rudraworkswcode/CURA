import { expect } from "@playwright/test";

export const API_ORIGIN = process.env.E2E_API_ORIGIN || "http://127.0.0.1:8000";
export const API_BASE = `${API_ORIGIN}/api/v1`;

const REQUIRED_OPENAPI_PATHS = [
  "/api/v1/health",
  "/api/v1/patients",
  "/api/v1/patients/{patient_id}",
  "/api/v1/patients/{patient_id}/care-mode",
  "/api/v1/excipients/catalog",
  "/api/v1/patients/{patient_id}/excipients/profile",
  "/api/v1/patients/{patient_id}/excipients/analyze",
  "/api/v1/patients/{patient_id}/excipients/analyze-image",
  "/api/v1/patients/{patient_id}/excipients/prescriptions/{prescription_id}",
  "/api/v1/nurse-hiring/clinics",
  "/api/v1/nurse-hiring/requests",
  "/api/v1/nurse-hiring/requests/{request_id}",
  "/api/v1/patients/{patient_id}/vitals",
  "/api/v1/patients/{patient_id}/sliding-scale",
  "/api/v1/patients/{patient_id}/drift/evaluate",
  "/api/v1/patients/{patient_id}/timeline",
  "/api/v1/patients/{patient_id}/handoff",
  "/api/v1/patients/{patient_id}/refills",
  "/api/v1/patients/{patient_id}/refills/dispatch",
  "/api/v1/telegram/preview",
  "/api/v1/telegram/live-feed",
];

/**
 * Pull live OpenAPI contract from FastAPI before running E2E cases.
 */
export async function assertOpenApiContract(request) {
  const resp = await request.get(`${API_ORIGIN}/openapi.json`, {
    headers: { "cache-control": "no-cache" },
  });
  expect(resp.status(), "FastAPI /openapi.json must be reachable").toBe(200);
  const spec = await resp.json();
  expect(spec.paths).toBeTruthy();

  for (const requiredPath of REQUIRED_OPENAPI_PATHS) {
    expect(spec.paths[requiredPath], `OpenAPI contract missing route ${requiredPath}`).toBeTruthy();
  }
  return spec;
}

/**
 * Live non-cached GET helper against FastAPI/Supabase backend.
 */
export async function fetchLiveJson(request, apiPath) {
  const url = apiPath.startsWith("http") ? apiPath : `${API_BASE}${apiPath}`;
  const resp = await request.get(url, {
    headers: { "cache-control": "no-cache" },
  });
  expect(resp.status(), `Live GET ${url} failed`).toBe(200);
  return resp.json();
}

/**
 * Zero Stale State verifier:
 * 1. Re-fetches fresh state directly from FastAPI (GET).
 * 2. Asserts persisted backend truth via assertApi(json).
 * 3. Performs a full page.reload() to flush in-memory React state.
 * 4. Re-asserts hydrated DOM via assertUi().
 */
export async function verifyPersistedAfterReload(page, request, { apiPath, assertApi, assertUi }) {
  const freshData = await fetchLiveJson(request, apiPath);
  if (assertApi) {
    await assertApi(freshData);
  }
  await page.reload({ waitUntil: "networkidle" });
  if (assertUi) {
    await assertUi(freshData);
  }
  return freshData;
}

/**
 * Wait for the LandingPage CURA splash overlay to complete and unmount.
 */
export async function waitForSplashToFinish(page) {
  const splash = page.locator("[data-splash-stage]");
  if (await splash.count()) {
    await splash.waitFor({ state: "detached", timeout: 10_000 });
  }
}

export async function clearBrowserAuthState(page) {
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.evaluate(() => {
    window.localStorage.removeItem("cura_auth_session");
    window.localStorage.removeItem("cura_registered_profiles");
  });
  await page.reload({ waitUntil: "networkidle" });
  await waitForSplashToFinish(page);
}

/**
 * Register a fresh account through the real AuthModal Sign up UI.
 */
export async function registerAccountViaUi(page, account) {
  await waitForSplashToFinish(page);
  await page.locator("header").getByRole("button", { name: "Sign up", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();

  await dialog.getByRole("button", { name: new RegExp(`^${account.roleLabel}\\b`) }).click();

  await dialog.getByPlaceholder("Enter full name").fill(account.name);
  await dialog.getByPlaceholder("Age").fill(account.age);
  await dialog.locator("select").first().selectOption(account.gender);
  await dialog.getByPlaceholder("10-digit mobile").fill(account.phone);
  await dialog.getByPlaceholder("Enter city").fill(account.city);
  await dialog.getByPlaceholder("Enter pincode").fill(account.pincode);

  if (account.role === "patient") {
    for (const cond of account.conditions || []) {
      await dialog.getByRole("button", { name: cond, exact: true }).click();
    }
    if (account.allergies) {
      await dialog.getByPlaceholder("Leave blank if none").fill(account.allergies);
    }
  } else if (account.role === "caregiver") {
    await dialog.locator("select").nth(1).selectOption(account.relation);
  } else if (account.role === "nurse") {
    await dialog.getByPlaceholder("Enter registration ID").fill(account.licenseId);
    await dialog.locator("select").nth(1).selectOption(account.shiftLabel);
  }

  await dialog.getByPlaceholder("Enter email address").fill(account.email);
  await dialog.getByPlaceholder("Enter password").fill(account.password);
  await dialog.getByRole("button", { name: new RegExp(`Create ${account.roleLabel} Profile`) }).click();

  await expect(dialog).toContainText(`Profile created for ${account.name}`);
  await dialog.getByRole("button", { name: "Close authentication modal" }).click();
  await expect(dialog).toBeHidden();
}

/**
 * Sign in via the real AuthModal Log in UI.
 */
export async function loginViaUi(page, { roleLabel, email, password, expectSuccess = true }) {
  await waitForSplashToFinish(page);
  await page.locator("header").getByRole("button", { name: "Log in", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();

  await dialog.getByRole("button", { name: new RegExp(`^${roleLabel}\\b`) }).click();
  await dialog.getByPlaceholder("Enter registered email or mobile").fill(email);
  await dialog.getByPlaceholder("Enter password").fill(password);
  await dialog.getByRole("button", { name: new RegExp(`Sign in as ${roleLabel}`) }).click();

  if (expectSuccess) {
    await expect(dialog).toBeHidden();
  }
  return dialog;
}

export async function logoutViaUi(page) {
  await page.getByRole("button", { name: "Sign out" }).click();
  await waitForSplashToFinish(page);
  await expect(page.locator("header").getByRole("button", { name: "Log in", exact: true })).toBeVisible();
}

/**
 * Complete PatientOnboarding UI form for a clean-slate caregiver or patient account,
 * returning the live created patient record verified via GET /api/v1/patients/{id}.
 */
export async function onboardPatientViaUi(page, request, patientInput, { isPatientRole = false } = {}) {
  await expect(page.getByRole("button", { name: /Save & Enter CURA Portal/i })).toBeVisible();

  if (!isPatientRole) {
    await page.getByPlaceholder("Enter patient's full name").fill(patientInput.fullName);
    await page.getByPlaceholder("Age").fill(patientInput.age);
    await page.getByPlaceholder("Enter city").fill(patientInput.city);
    await page.getByPlaceholder("Enter pincode").fill(patientInput.pincode);

    for (const condLabel of patientInput.conditions || []) {
      await page.getByRole("button", { name: condLabel, exact: true }).click();
    }
    if (patientInput.allergies) {
      await page.getByPlaceholder("Leave blank if none").fill(patientInput.allergies);
    }
  }

  await page.getByPlaceholder("Enter doctor name").fill(patientInput.doctorName);
  await page.getByPlaceholder("Enter caregiver name").fill(patientInput.caregiverName);
  await page.getByPlaceholder("e.g. 50").fill(patientInput.sodiumLimit);
  await page.getByRole("button", { name: new RegExp(patientInput.careMode, "i") }).click();

  const createResponsePromise = page.waitForResponse(
    (res) => res.url().endsWith("/api/v1/patients") && res.request().method() === "POST",
  );
  await page.getByRole("button", { name: /Save & Enter CURA Portal/i }).click();

  const createResponse = await createResponsePromise;
  expect(createResponse.status()).toBe(201);
  const created = await createResponse.json();

  // Mandatory live re-fetch + full reload verification
  await verifyPersistedAfterReload(page, request, {
    apiPath: `/patients/${created.id}`,
    assertApi: (livePatient) => {
      expect(livePatient.full_name).toBe(patientInput.fullName);
      expect(livePatient.doctor_name).toBe(patientInput.doctorName);
      expect(livePatient.active_prescription_count).toBe(0);
    },
    assertUi: async () => {
      await expect(page.getByText(patientInput.fullName).first()).toBeVisible();
    },
  });

  return created;
}

/**
 * Clean-slate helper: seeds fresh patient directly via POST /api/v1/patients and links into
 * localStorage profiles so subsequent test suites start from an isolated, wiped-DB-safe state.
 */
export async function seedFreshPatientViaApi(request, payload) {
  const resp = await request.post(`${API_BASE}/patients`, { data: payload });
  expect(resp.status(), "Clean-slate POST /api/v1/patients failed").toBe(201);
  const created = await resp.json();
  const verified = await fetchLiveJson(request, `/patients/${created.id}`);
  expect(verified.id).toBe(created.id);
  return verified;
}

export async function linkPatientToRegisteredProfile(page, { email, role, patientId }) {
  await page.evaluate(
    ({ emailArg, roleArg, pid }) => {
      const profiles = JSON.parse(window.localStorage.getItem("cura_registered_profiles") || "[]");
      const next = profiles.map((p) => {
        if (p.email === emailArg && p.role === roleArg) {
          const ids = Array.from(new Set([...(p.patientIds || []), pid]));
          return { ...p, patientId: pid, patientIds: ids };
        }
        return p;
      });
      window.localStorage.setItem("cura_registered_profiles", JSON.stringify(next));
      const session = JSON.parse(window.localStorage.getItem("cura_auth_session") || "null");
      if (session && session.email === emailArg && session.role === roleArg) {
        const ids = Array.from(new Set([...(session.patientIds || []), pid]));
        window.localStorage.setItem(
          "cura_auth_session",
          JSON.stringify({ ...session, patientId: pid, patientIds: ids }),
        );
      }
    },
    { emailArg: email, roleArg: role, pid: patientId },
  );
}
