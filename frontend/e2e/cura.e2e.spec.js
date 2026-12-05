import { expect, test } from "@playwright/test";
import {
  SYNTHETIC_PATIENTS,
  TEST_ACCOUNTS,
  buildBlankWhitePngBuffer,
  buildSamplePrescriptionPngBuffer,
} from "./fixtures/testData.js";
import {
  API_BASE,
  assertOpenApiContract,
  clearBrowserAuthState,
  fetchLiveJson,
  loginViaUi,
  logoutViaUi,
  onboardPatientViaUi,
  registerAccountViaUi,
  verifyPersistedAfterReload,
  waitForSplashToFinish,
} from "./helpers/liveSync.js";

/**
 * Shared state populated dynamically during clean-slate self-seeding.
 * Zero pre-seeded DB records are assumed; every ID comes from live POST responses.
 */
const liveState = {
  kamalaPatientId: null,
  raghavPatientId: null,
  sureshPatientId: null,
  confirmedRequestId: null,
  declinedRequestId: null,
  losarPrescriptionId: null,
  cetirizinePrescriptionId: null,
  geminiOcrConfigured: null,
};

async function openNavTab(page, tabLabel) {
  await page.locator("nav").getByRole("button", { name: new RegExp(`^${tabLabel}`) }).click();
}

async function addManualMedicineViaUi(page, brandName, dosesPerDay = 1) {
  const searchInput = page.locator("#excipient-brand-search");
  await searchInput.click();
  await searchInput.fill(brandName);

  // Select exact match from live dropdown if available in indian_excipients.json
  const optionBtn = page.locator("#indian-brand-listbox button", {
    has: page.locator("span.font-semibold", { hasText: new RegExp(`^${brandName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i") }),
  });
  if ((await optionBtn.count()) > 0) {
    await optionBtn.first().click();
  }

  await page.locator("#excipient-doses-per-day").fill(String(dosesPerDay));

  const analyzeResPromise = page.waitForResponse(
    (res) => res.url().includes("/excipients/analyze") && res.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Analyze Excipients" }).click();
  const analyzeRes = await analyzeResPromise;
  expect(analyzeRes.status(), `Analyze ${brandName} should return 200`).toBe(200);
  return analyzeRes.json();
}

async function fillAndSubmitVitalsViaUi(
  page,
  { systolic, diastolic, glucose, spo2, stock, notes = "", isNurse = false },
) {
  await page.locator('label:has-text("Systolic BP") + input').fill(String(systolic));
  await page.locator('label:has-text("Diastolic BP") + input').fill(String(diastolic));
  await page.locator('label:has-text("Fasting Glucose") + input').fill(String(glucose));
  await page.locator('label:has-text("SpO2 (%)") + input').fill(String(spo2));
  await page.locator('label:has-text("Stock (Days)") + input').fill(String(stock));
  await page.locator('label:has-text("Care Notes (optional)") + input').fill(notes);

  const submitLabel = isNurse ? "Log Clinical Round Vitals" : "Log Home Vitals";
  const postPromise = page.waitForResponse(
    (res) => res.url().includes("/vitals") && res.request().method() === "POST",
  );
  await page.getByRole("button", { name: submitLabel }).click();
  const res = await postPromise;
  expect(res.status(), "POST /vitals must return 201").toBe(201);
  return res.json();
}

test.describe.serial("CURA Web Application — Live Clean-Slate E2E Suite", () => {
  /**
   * Persist browser storage across serial tests by reusing one shared BrowserContext/Page.
   * Each mutation still explicitly re-fetches live FastAPI state AND triggers a full page.reload().
   */
  let sharedContext;
  let page;

  test.beforeAll(async ({ browser }) => {
    sharedContext = await browser.newContext({ viewport: { width: 1366, height: 900 } });
    page = await sharedContext.newPage();
  });

  test.afterAll(async () => {
    await sharedContext?.close();
  });

  // =========================================================================
  // MODULE 0: LIVE CONTRACT SYNC & CLEAN-SLATE PREFLIGHT
  // =========================================================================

  test("E2E-SYNC-01: Pull live FastAPI OpenAPI contract, health check, and indian_excipients catalog", async ({
    request,
  }) => {
    await assertOpenApiContract(request);

    const health = await fetchLiveJson(request, "/health");
    expect(health.status).toBe("ok");

    const catalog = await fetchLiveJson(request, "/excipients/catalog");
    const brands = (catalog.items || []).map((i) => i.brand_name);
    for (const requiredBrand of ["Telma 40", "Pan-D", "Thyronorm 50mcg", "Losar 50", "Crocin Syrup", "Dolo 650"]) {
      expect(brands, `Catalog must include ${requiredBrand}`).toContain(requiredBrand);
    }

    const clinicsRes = await fetchLiveJson(request, "/nurse-hiring/clinics");
    expect(clinicsRes.clinics).toHaveLength(3);
  });

  // =========================================================================
  // MODULE 1: AUTHENTICATION, CLEAN-SLATE SEEDING & ROLE ACCESS
  // =========================================================================

  test("E2E-AUTH-01: Clean-slate registration of fresh Caregiver, Multi-Allergy Caregiver, Visiting Nurse & Patient profiles", async () => {
    await clearBrowserAuthState(page);

    await registerAccountViaUi(page, TEST_ACCOUNTS.caregiverStandard);
    await registerAccountViaUi(page, TEST_ACCOUNTS.caregiverMultiAllergy);
    await registerAccountViaUi(page, TEST_ACCOUNTS.visitingNurse);
    await registerAccountViaUi(page, TEST_ACCOUNTS.patientReadOnly);

    const registeredCount = await page.evaluate(() => {
      const list = JSON.parse(window.localStorage.getItem("cura_registered_profiles") || "[]");
      return list.length;
    });
    expect(registeredCount).toBe(4);
  });

  test("E2E-AUTH-02: Negative authentication rejects unknown credentials, wrong password, and mismatched role", async () => {
    // 1. Unknown credentials
    let dialog = await loginViaUi(page, {
      roleLabel: "Caregiver",
      email: TEST_ACCOUNTS.invalidUser.email,
      password: TEST_ACCOUNTS.invalidUser.password,
      expectSuccess: false,
    });
    await expect(dialog).toContainText(/No caregiver profile found/i);
    await dialog.getByRole("button", { name: "Close authentication modal" }).click();

    // 2. Known account with wrong password
    dialog = await loginViaUi(page, {
      roleLabel: "Caregiver",
      email: TEST_ACCOUNTS.caregiverStandard.email,
      password: "WrongPassword999!",
      expectSuccess: false,
    });
    await expect(dialog).toContainText(/Incorrect password/i);
    await dialog.getByRole("button", { name: "Close authentication modal" }).click();

    // 3. Caregiver credentials attempted under Visiting Nurse role
    dialog = await loginViaUi(page, {
      roleLabel: "Visiting Nurse",
      email: TEST_ACCOUNTS.caregiverStandard.email,
      password: TEST_ACCOUNTS.caregiverStandard.password,
      expectSuccess: false,
    });
    await expect(dialog).toContainText(/No visiting nurse profile found/i);
    await dialog.getByRole("button", { name: "Close authentication modal" }).click();
  });

  test("E2E-AUTH-03: Standard Caregiver login, clean-slate patient onboarding, session persistence across reload, role tabs & logout", async ({
    request,
  }) => {
    await loginViaUi(page, {
      roleLabel: TEST_ACCOUNTS.caregiverStandard.roleLabel,
      email: TEST_ACCOUNTS.caregiverStandard.email,
      password: TEST_ACCOUNTS.caregiverStandard.password,
    });

    const created = await onboardPatientViaUi(page, request, SYNTHETIC_PATIENTS.kamalaPatient);
    liveState.kamalaPatientId = created.id;

    // Verify exact Caregiver-only navigation tabs & absence of Nurse/Patient-only tabs
    const navButtons = await page.locator("nav button").allInnerTexts();
    const cleanedTabs = navButtons.map((t) => t.trim());
    expect(cleanedTabs).toEqual([
      "Hire a Nurse (Bengaluru)",
      "Excipient Engine",
      "Home Vitals",
      "Care Timeline",
      "Telegram Alerts",
    ]);
    await expect(page.locator("nav")).not.toContainText("Shift Handoff");
    await expect(page.locator("nav")).not.toContainText("Care Requests");
    await expect(page.locator("nav")).not.toContainText("My Daily Plan");

    // Verify full reload preserves authenticated Caregiver session + live patient data
    await verifyPersistedAfterReload(page, request, {
      apiPath: `/patients/${liveState.kamalaPatientId}`,
      assertApi: (livePatient) => {
        expect(livePatient.full_name).toBe(SYNTHETIC_PATIENTS.kamalaPatient.fullName);
        expect(livePatient.nurse_assisted_mode).toBe(false);
      },
      assertUi: async () => {
        await expect(page.locator("header")).toContainText(`Caregiver · ${TEST_ACCOUNTS.caregiverStandard.name}`);
        await expect(page.getByText(SYNTHETIC_PATIENTS.kamalaPatient.fullName).first()).toBeVisible();
      },
    });

    // Verify logout clears session and returns to Landing Page
    await logoutViaUi(page);
    const storedSession = await page.evaluate(() => window.localStorage.getItem("cura_auth_session"));
    expect(storedSession).toBeNull();
  });

  test("E2E-AUTH-04: Role-based view restrictions for unassigned Visiting Nurse and read-only Patient", async ({
    request,
  }) => {
    // 1. Unassigned Visiting Nurse: locked strictly to Care Requests until confirming an assignment
    await loginViaUi(page, {
      roleLabel: TEST_ACCOUNTS.visitingNurse.roleLabel,
      email: TEST_ACCOUNTS.visitingNurse.email,
      password: TEST_ACCOUNTS.visitingNurse.password,
    });
    await expect(page.getByText(/No confirmed patient assignment yet/i)).toBeVisible();
    await expect(page.locator("nav button")).toHaveCount(1);
    await expect(page.locator("nav")).toContainText("Care Requests");
    await expect(page.locator("nav")).not.toContainText("Clinical Vitals & Drift");
    await expect(page.locator("nav")).not.toContainText("Hire a Nurse");
    await logoutViaUi(page);

    // 2. Patient role: read-only tabs only (My Daily Plan, My Vitals), zero mutation controls
    await loginViaUi(page, {
      roleLabel: TEST_ACCOUNTS.patientReadOnly.roleLabel,
      email: TEST_ACCOUNTS.patientReadOnly.email,
      password: TEST_ACCOUNTS.patientReadOnly.password,
    });

    const patientRecord = await onboardPatientViaUi(
      page,
      request,
      {
        fullName: TEST_ACCOUNTS.patientReadOnly.name,
        doctorName: "Dr. Shetty",
        caregiverName: TEST_ACCOUNTS.caregiverStandard.name,
        sodiumLimit: "50",
        careMode: "Caregiver-Led Mode",
      },
      { isPatientRole: true },
    );
    liveState.sureshPatientId = patientRecord.id;

    const patientTabs = (await page.locator("nav button").allInnerTexts()).map((t) => t.trim());
    expect(patientTabs).toEqual(["My Daily Plan", "My Vitals"]);
    await expect(page.getByText(/Read-Only Safety Summary/i)).toBeVisible();
    await expect(page.locator("header")).not.toContainText("Add Patient");
    await expect(page.locator("header")).not.toContainText("/docs");

    await openNavTab(page, "My Vitals");
    await expect(page.getByText("My Recent Readings")).toBeVisible();
    await expect(page.getByRole("button", { name: /Log Home Vitals/i })).toHaveCount(0);

    await logoutViaUi(page);
  });

  test.fixme(
    "E2E-AUTH-05 [GAP]: Dedicated Supervising Doctor web login (dr.shetty@cura-test.in) — AuthModal.jsx currently implements only Patient, Caregiver, and Visiting Nurse roles (Doctor unlock is tested live in E2E-VIT-03)",
    async () => {},
  );

  // =========================================================================
  // MODULE 2: UNIVERSAL EXCIPIENT SAFETY CHECK (CORE)
  // =========================================================================

  test("E2E-EXC-01: Multi-allergy Caregiver adds Telma 40, Pan-D, Thyronorm 50mcg, Losar 50 & Crocin Syrup and verifies persisted load & alerts after reload", async ({
    request,
  }) => {
    await loginViaUi(page, {
      roleLabel: TEST_ACCOUNTS.caregiverMultiAllergy.roleLabel,
      email: TEST_ACCOUNTS.caregiverMultiAllergy.email,
      password: TEST_ACCOUNTS.caregiverMultiAllergy.password,
    });

    const created = await onboardPatientViaUi(page, request, SYNTHETIC_PATIENTS.raghavMultiAllergyPatient);
    liveState.raghavPatientId = created.id;

    await openNavTab(page, "Excipient Engine");
    await expect(page.getByText("Universal Excipient Tracking Engine")).toBeVisible();

    const drugsToAdd = ["Telma 40", "Pan-D", "Thyronorm 50mcg", "Losar 50", "Crocin Syrup"];
    for (const drug of drugsToAdd) {
      const analysis = await addManualMedicineViaUi(page, drug, 1);
      expect(analysis.analyzed_medications[0].brand_name).toBe(drug);
      expect(analysis.analyzed_medications[0].matched_in_dataset).toBe(true);
      if (drug === "Losar 50") {
        liveState.losarPrescriptionId = analysis.analyzed_medications[0].prescription_id;
      }
    }

    // Mandatory live GET re-fetch + full reload verification
    await verifyPersistedAfterReload(page, request, {
      apiPath: `/patients/${liveState.raghavPatientId}/excipients/profile`,
      assertApi: (profile) => {
        const activeBrands = profile.active_prescriptions.map((rx) => rx.brand_name);
        for (const drug of drugsToAdd) {
          expect(activeBrands).toContain(drug);
        }
        expect(profile.polypharmacy_load.total_active_medications).toBe(5);
        // Sodium: Telma 40 (18.5) + Pan-D (16.5) + Thyronorm 50mcg (6.0) + Crocin Syrup Sodium Benzoate (8.5) = 49.5 mg
        expect(profile.polypharmacy_load.daily_excipient_sodium_mg).toBeCloseTo(49.5, 1);
        // Sugars (incl. diabetes_hidden_sugar Lactose): Telma (168.6) + Pan-D (84.0) + Thyronorm (72.0) + Losar (72.0) + Crocin Syrup (2000.0) = 2396.6 mg
        expect(profile.polypharmacy_load.daily_excipient_sugar_mg).toBeCloseTo(2396.6, 1);
        expect(profile.polypharmacy_load.flagged_dyes).toEqual(
          expect.arrayContaining(["Tartrazine (FD&C Yellow 5)", "Carmoisine (Azorubine)"]),
        );
        expect(profile.polypharmacy_load.flagged_allergens).toEqual(
          expect.arrayContaining(["Lactose Monohydrate", "Sodium Benzoate"]),
        );
        const alertTypes = profile.unresolved_alerts.map((a) => a.conflict_type);
        expect(alertTypes).toContain("allergy");
        expect(alertTypes).toContain("chronic_condition");
        expect(alertTypes).toContain("polypharmacy_load");
      },
      assertUi: async (profile) => {
        await openNavTab(page, "Excipient Engine");
        await expect(page.getByText("5 active medication(s)")).toBeVisible();
        for (const drug of drugsToAdd) {
          await expect(page.getByRole("button", { name: `Remove ${drug}`, exact: true })).toBeVisible();
        }
        await expect(
          page.getByText(`${profile.polypharmacy_load.daily_excipient_sodium_mg} / 50 mg`, { exact: true }),
        ).toBeVisible();
        await expect(
          page.getByText(`${profile.polypharmacy_load.daily_excipient_sugar_mg} mg`, { exact: true }),
        ).toBeVisible();
        await expect(page.getByText("Tartrazine (FD&C Yellow 5)").first()).toBeVisible();
        await expect(page.getByText("Lactose Monohydrate").first()).toBeVisible();
      },
    });
  });

  test("E2E-EXC-02: Unlisted generic salt (Cetirizine) persists as uncataloged entry and survives reload", async ({
    request,
  }) => {
    const analysis = await addManualMedicineViaUi(page, "Cetirizine", 1);
    expect(analysis.analyzed_medications[0].brand_name).toBe("Cetirizine");
    expect(analysis.analyzed_medications[0].matched_in_dataset).toBe(false);
    liveState.cetirizinePrescriptionId = analysis.analyzed_medications[0].prescription_id;

    await verifyPersistedAfterReload(page, request, {
      apiPath: `/patients/${liveState.raghavPatientId}/excipients/profile`,
      assertApi: (profile) => {
        const match = profile.active_prescriptions.find((rx) => rx.brand_name === "Cetirizine");
        expect(match).toBeTruthy();
        expect(match.active_salt).toBe("Unknown Active Salt");
      },
      assertUi: async () => {
        await openNavTab(page, "Excipient Engine");
        await expect(page.getByRole("button", { name: "Remove Cetirizine", exact: true })).toBeVisible();
      },
    });

    // Clean up Cetirizine via UI remove button so baseline stays deterministic for E2E-EXC-04
    const delPromise = page.waitForResponse(
      (res) => res.url().includes("/excipients/prescriptions/") && res.request().method() === "DELETE",
    );
    await page.getByRole("button", { name: "Remove Cetirizine", exact: true }).click();
    expect((await delPromise).status()).toBe(200);
  });

  test.fixme(
    "E2E-EXC-02B [GAP]: Live openFDA API fallback for unlisted generic salt (Cetirizine) — backend/app/services/excipient_service.py currently resolves only local indian_excipients.json without calling api.fda.gov",
    async () => {},
  );

  test("E2E-EXC-03: Prescription Photo OCR negative tests (.txt, empty PNG, blank PNG 422) and valid PNG upload", async ({
    request,
  }) => {
    await openNavTab(page, "Excipient Engine");
    await page.getByRole("button", { name: "Prescription Photo (OCR)" }).click();

    const fileInput = page.locator('input[type="file"]').first();

    // 1. Negative UI test: unsupported .txt file rejected immediately
    await fileInput.setInputFiles({
      name: "notes.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("Telma 40\nPan-D\n"),
    });
    await expect(page.getByRole("alert").first()).toContainText("INVALID_IMAGE_TYPE");

    // 2. Negative API contract check: .txt -> 400 INVALID_IMAGE_TYPE
    const txtRes = await request.post(`${API_BASE}/patients/${liveState.raghavPatientId}/excipients/analyze-image`, {
      multipart: {
        actor_role: "caregiver",
        save_to_regimen: "true",
        file: {
          name: "bad.txt",
          mimeType: "text/plain",
          buffer: Buffer.from("not an image"),
        },
      },
    });
    expect(txtRes.status()).toBe(400);
    const txtJson = await txtRes.json();
    expect(txtJson.error_code).toBe("INVALID_IMAGE_TYPE");

    // 3. Negative API + UI test: empty 0-byte PNG -> 400 EMPTY_IMAGE
    const emptyRes = await request.post(`${API_BASE}/patients/${liveState.raghavPatientId}/excipients/analyze-image`, {
      multipart: {
        actor_role: "caregiver",
        save_to_regimen: "true",
        file: {
          name: "empty.png",
          mimeType: "image/png",
          buffer: Buffer.alloc(0),
        },
      },
    });
    expect(emptyRes.status()).toBe(400);
    const emptyJson = await emptyRes.json();
    expect(emptyJson.error_code).toBe("EMPTY_IMAGE");

    // 4. Negative UI + API test: blank white unrecognisable PNG -> 422 OCR_NO_MEDS_FOUND (or 503 if GEMINI_API_KEY unset)
    await fileInput.setInputFiles({
      name: "blank-unrecognisable.png",
      mimeType: "image/png",
      buffer: buildBlankWhitePngBuffer(),
    });
    const blankOcrPromise = page.waitForResponse(
      (res) => res.url().includes("/excipients/analyze-image") && res.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Extract & Cross-Check" }).click();
    const blankOcrRes = await blankOcrPromise;
    const blankStatus = blankOcrRes.status();
    const blankBody = await blankOcrRes.json();

    if (blankStatus === 503) {
      liveState.geminiOcrConfigured = false;
      expect(blankBody.error_code).toBe("MISSING_GEMINI_API_KEY");
      await expect(page.getByRole("alert").first()).toContainText("MISSING_GEMINI_API_KEY");
    } else {
      liveState.geminiOcrConfigured = true;
      expect(blankStatus).toBe(422);
      expect(blankBody.error_code).toBe("OCR_NO_MEDS_FOUND");
      await expect(page.getByRole("alert").first()).toContainText("OCR_NO_MEDS_FOUND");
    }

    // 5. Valid synthetic prescription PNG upload via UI
    await fileInput.setInputFiles({
      name: "sample-prescription.png",
      mimeType: "image/png",
      buffer: buildSamplePrescriptionPngBuffer(),
    });
    const validOcrPromise = page.waitForResponse(
      (res) => res.url().includes("/excipients/analyze-image") && res.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Extract & Cross-Check" }).click();
    const validOcrRes = await validOcrPromise;

    if (liveState.geminiOcrConfigured) {
      expect(validOcrRes.status()).toBe(200);
      const ocrJson = await validOcrRes.json();
      expect(ocrJson.ocr_used).toBe(true);
      expect(ocrJson.analyzed_medications.length).toBeGreaterThan(0);
      await verifyPersistedAfterReload(page, request, {
        apiPath: `/patients/${liveState.raghavPatientId}/excipients/profile`,
        assertApi: (prof) => {
          expect(prof.active_prescriptions.some((rx) => rx.source === "ocr")).toBe(true);
        },
        assertUi: async () => {
          await openNavTab(page, "Excipient Engine");
          await expect(page.getByText(/ocr/i).first()).toBeVisible();
        },
      });
    } else {
      // Honest assertion when local .env lacks GEMINI_API_KEY: backend returns structured 503 & UI renders alert
      expect(validOcrRes.status()).toBe(503);
      await expect(page.getByRole("alert").first()).toContainText("MISSING_GEMINI_API_KEY");
    }
  });

  test("E2E-EXC-04: Remove Losar 50 from active regimen, reload, and verify recalculated sodium, sugar, dye & allergy alerts", async ({
    request,
  }) => {
    await openNavTab(page, "Excipient Engine");

    const beforeProfile = await fetchLiveJson(request, `/patients/${liveState.raghavPatientId}/excipients/profile`);
    const beforeCount = beforeProfile.active_prescriptions.length;
    expect(beforeProfile.polypharmacy_load.flagged_dyes).toContain("Tartrazine (FD&C Yellow 5)");

    const deletePromise = page.waitForResponse(
      (res) =>
        res.url().includes(`/patients/${liveState.raghavPatientId}/excipients/prescriptions/`) &&
        res.request().method() === "DELETE",
    );
    await page.getByRole("button", { name: "Remove Losar 50", exact: true }).click();
    const deleteRes = await deletePromise;
    expect(deleteRes.status()).toBe(200);

    // Mandatory live GET + full reload verification of recalculated totals & cleared Tartrazine alert
    await verifyPersistedAfterReload(page, request, {
      apiPath: `/patients/${liveState.raghavPatientId}/excipients/profile`,
      assertApi: (afterProfile) => {
        expect(afterProfile.active_prescriptions.length).toBe(beforeCount - 1);
        expect(afterProfile.active_prescriptions.some((rx) => rx.brand_name === "Losar 50")).toBe(false);
        expect(afterProfile.polypharmacy_load.flagged_dyes).not.toContain("Tartrazine (FD&C Yellow 5)");
        expect(
          afterProfile.unresolved_alerts.some(
            (a) => a.brand_name === "Losar 50" && a.excipient_name.toLowerCase().includes("tartrazine"),
          ),
        ).toBe(false);
        // Sodium stays 49.5 mg; hidden sugar drops by 72 mg (Lactose in Losar 50): 2396.6 -> 2324.6 mg
        expect(afterProfile.polypharmacy_load.daily_excipient_sodium_mg).toBeCloseTo(49.5, 1);
        expect(afterProfile.polypharmacy_load.daily_excipient_sugar_mg).toBeCloseTo(2324.6, 1);
      },
      assertUi: async () => {
        await openNavTab(page, "Excipient Engine");
        await expect(page.getByRole("button", { name: "Remove Losar 50", exact: true })).toHaveCount(0);
        await expect(page.getByText("Tartrazine (FD&C Yellow 5)")).toHaveCount(0);
        await expect(page.getByText("4 active medication(s)")).toBeVisible();
      },
    });
  });

  test("E2E-EXC-05: NTI formulation shift detection (Thyronorm 50mcg + Eltroxin 50mcg) and Dolo 650 sodium excipient persistence", async ({
    request,
  }) => {
    await openNavTab(page, "Excipient Engine");

    // 1. Add Eltroxin 50mcg alongside existing Thyronorm 50mcg -> triggers NTI formulation shift
    const ntiRes = await addManualMedicineViaUi(page, "Eltroxin 50mcg", 1);
    expect(ntiRes.conflicts.some((c) => c.conflict_type === "nti_excipient_shift")).toBe(true);

    // 2. Add Dolo 650 (14 mg sodium -> pushes total sodium from 49.5 + 10.0 + 14.0 = 73.5 mg > 50 mg limit!)
    const doloRes = await addManualMedicineViaUi(page, "Dolo 650", 1);
    expect(doloRes.polypharmacy_load.sodium_limit_exceeded).toBe(true);

    await verifyPersistedAfterReload(page, request, {
      apiPath: `/patients/${liveState.raghavPatientId}/excipients/profile`,
      assertApi: (prof) => {
        expect(prof.unresolved_alerts.some((a) => a.conflict_type === "nti_excipient_shift")).toBe(true);
        expect(
          prof.unresolved_alerts.some(
            (a) => a.conflict_type === "polypharmacy_load" && a.excipient_name === "Cumulative Excipient Sodium",
          ),
        ).toBe(true);
        expect(prof.polypharmacy_load.sodium_limit_exceeded).toBe(true);
        expect(prof.polypharmacy_load.daily_excipient_sodium_mg).toBeCloseTo(73.5, 1);
      },
      assertUi: async () => {
        await openNavTab(page, "Excipient Engine");
        await expect(page.getByText(/nti excipient shift/i).first()).toBeVisible();
        await expect(page.getByText("73.5 / 50 mg", { exact: true })).toBeVisible();
      },
    });

    await logoutViaUi(page);
  });

  test.fixme(
    "E2E-EXC-05B [GAP]: Duplicate active-salt overlap (Dolo 650 + Ultracet Semi) & NSAID + Aspirin interaction flags — backend/app/services/excipient_service.py checks excipient risks & NTI shifts only, and Ultracet Semi / Ecosprin 75 are not yet in indian_excipients.json",
    async () => {},
  );

  // =========================================================================
  // MODULE 3: CARE MODE TOGGLE & BENGALURU NURSE HIRING ROUTING
  // =========================================================================

  test("E2E-NURSE-01: Toggle Visiting Nurse Service ON/OFF and verify live DB persistence across reload", async ({
    request,
  }) => {
    await loginViaUi(page, {
      roleLabel: TEST_ACCOUNTS.caregiverStandard.roleLabel,
      email: TEST_ACCOUNTS.caregiverStandard.email,
      password: TEST_ACCOUNTS.caregiverStandard.password,
    });

    // Toggle ON (Caregiver-Led -> Nurse-Assisted: ON)
    let patchPromise = page.waitForResponse(
      (res) => res.url().includes("/care-mode") && res.request().method() === "PATCH",
    );
    await page.locator("header").getByRole("button", { name: "Caregiver-Led" }).click();
    expect((await patchPromise).status()).toBe(200);

    await verifyPersistedAfterReload(page, request, {
      apiPath: `/patients/${liveState.kamalaPatientId}`,
      assertApi: (p) => expect(p.nurse_assisted_mode).toBe(true),
      assertUi: async () => {
        await expect(page.locator("header").getByRole("button", { name: "Nurse-Assisted: ON" })).toBeVisible();
      },
    });

    // Toggle OFF (Nurse-Assisted: ON -> Caregiver-Led)
    patchPromise = page.waitForResponse(
      (res) => res.url().includes("/care-mode") && res.request().method() === "PATCH",
    );
    await page.locator("header").getByRole("button", { name: "Nurse-Assisted: ON" }).click();
    expect((await patchPromise).status()).toBe(200);

    await verifyPersistedAfterReload(page, request, {
      apiPath: `/patients/${liveState.kamalaPatientId}`,
      assertApi: (p) => expect(p.nurse_assisted_mode).toBe(false),
      assertUi: async () => {
        await expect(page.locator("header").getByRole("button", { name: "Caregiver-Led" })).toBeVisible();
      },
    });
  });

  test("E2E-NURSE-02: Caregiver submits Bengaluru nurse requests -> Visiting Nurse accepts one & declines one -> live state synced across both portals after reload", async ({
    request,
  }) => {
    await openNavTab(page, "Hire a Nurse");
    await expect(page.getByText("Showing 3 of 3 verified Bengaluru clinics")).toBeVisible();

    // Helper to submit a clinic request via the real booking modal
    async function submitClinicRequest(clinicName) {
      const card = page.locator("article", { hasText: clinicName });
      await card.getByRole("button", { name: /Select & Configure Request|Book Another Slot/i }).click();
      const modal = page.getByRole("dialog");
      await expect(modal).toContainText(clinicName);

      const postPromise = page.waitForResponse(
        (res) => res.url().endsWith("/api/v1/nurse-hiring/requests") && res.request().method() === "POST",
      );
      await modal.getByRole("button", { name: /Send Request to Nurse Portal/i }).click();
      const res = await postPromise;
      expect(res.status()).toBe(201);
      await expect(modal).toBeHidden();
      return res.json();
    }

    const reqAccept = await submitClinicRequest("Nightingales Home Health Services");
    const reqDecline = await submitClinicRequest("Portea Medical Care Bengaluru");
    liveState.confirmedRequestId = reqAccept.id;
    liveState.declinedRequestId = reqDecline.id;

    // Verify both pending requests persisted via live GET + full reload
    await verifyPersistedAfterReload(page, request, {
      apiPath: `/nurse-hiring/requests?patient_id=${liveState.kamalaPatientId}`,
      assertApi: (res) => {
        const ids = res.requests.map((r) => r.id);
        expect(ids).toContain(liveState.confirmedRequestId);
        expect(ids).toContain(liveState.declinedRequestId);
      },
      assertUi: async () => {
        await expect(page.getByText("Pending Nurse Confirmation")).toHaveCount(2);
      },
    });

    await logoutViaUi(page);

    // Log in as Visiting Nurse Ananya Rao
    await loginViaUi(page, {
      roleLabel: TEST_ACCOUNTS.visitingNurse.roleLabel,
      email: TEST_ACCOUNTS.visitingNurse.email,
      password: TEST_ACCOUNTS.visitingNurse.password,
    });

    // Confirm Nightingales request for Mohan Deshpande
    const nightingalesCard = page
      .locator("article", { hasText: SYNTHETIC_PATIENTS.kamalaPatient.fullName })
      .filter({ hasText: "Nightingales Home Health Services" })
      .first();
    await expect(nightingalesCard).toBeVisible();
    await nightingalesCard
      .getByPlaceholder(/Optional arrival \/ confirmation note/i)
      .fill("Confirmed by Nurse Ananya Rao — arriving 08:30 AM.");

    let patchReqPromise = page.waitForResponse(
      (res) => res.url().includes(`/nurse-hiring/requests/${liveState.confirmedRequestId}`) && res.request().method() === "PATCH",
    );
    await nightingalesCard.getByRole("button", { name: "Confirm Assignment" }).click();
    expect((await patchReqPromise).status()).toBe(200);

    // Decline Portea request for Mohan Deshpande
    const porteaCard = page
      .locator("article", { hasText: SYNTHETIC_PATIENTS.kamalaPatient.fullName })
      .filter({ hasText: "Portea Medical Care Bengaluru" })
      .first();
    await expect(porteaCard).toBeVisible();
    await porteaCard
      .getByPlaceholder(/Optional arrival \/ confirmation note/i)
      .fill("Slot unavailable; covered under Nightingales shift.");

    patchReqPromise = page.waitForResponse(
      (res) => res.url().includes(`/nurse-hiring/requests/${liveState.declinedRequestId}`) && res.request().method() === "PATCH",
    );
    await porteaCard.getByRole("button", { name: "Decline" }).click();
    expect((await patchReqPromise).status()).toBe(200);

    // Mandatory live GET + reload on Nurse Portal: Nurse unlocked patient tabs + Nurse-Assisted Mode active
    await verifyPersistedAfterReload(page, request, {
      apiPath: `/patients/${liveState.kamalaPatientId}`,
      assertApi: (p) => expect(p.nurse_assisted_mode).toBe(true),
      assertUi: async () => {
        await expect(page.locator("nav")).toContainText("Clinical Vitals & Drift");
        await expect(page.locator("nav")).toContainText("Excipient Audit");
        await expect(page.locator("nav")).toContainText("Shift Handoff");
      },
    });

    await logoutViaUi(page);

    // Verify Caregiver portal reflects BOTH Confirmed and Declined shifts live after reload
    await loginViaUi(page, {
      roleLabel: TEST_ACCOUNTS.caregiverStandard.roleLabel,
      email: TEST_ACCOUNTS.caregiverStandard.email,
      password: TEST_ACCOUNTS.caregiverStandard.password,
    });
    await verifyPersistedAfterReload(page, request, {
      apiPath: `/nurse-hiring/requests?patient_id=${liveState.kamalaPatientId}`,
      assertApi: (res) => {
        const accepted = res.requests.find((r) => r.id === liveState.confirmedRequestId);
        const declined = res.requests.find((r) => r.id === liveState.declinedRequestId);
        expect(accepted?.status).toBe("confirmed");
        expect(declined?.status).toBe("declined");
      },
      assertUi: async () => {
        await expect(page.getByText("Confirmed by Nurse").first()).toBeVisible();
        await expect(page.getByText("Declined by Nurse").first()).toBeVisible();
        await expect(page.locator("header").getByRole("button", { name: "Nurse-Assisted: ON" })).toBeVisible();
      },
    });
  });

  // =========================================================================
  // MODULE 4: VITALS, SLIDING-SCALE, DANGER LOCK & 10-DAY DRIFT DETECTION
  // =========================================================================

  test("E2E-VIT-01: Log normal vitals (BP 128/82, FBS 140, SpO2 98%) and verify safe baseline output across reload", async ({
    request,
  }) => {
    await openNavTab(page, "Home Vitals");

    const res = await fillAndSubmitVitalsViaUi(page, {
      systolic: 128,
      diastolic: 82,
      glucose: 140,
      spo2: 98,
      stock: 10,
      notes: "Normal baseline morning reading",
    });
    expect(res.dosage_locked).toBe(false);
    expect(res.vitals_log.evaluation_status).toBe("normal");
    expect(res.vitals_log.matched_rule_label).toBe("BP_CONTROLLED / GLUCOSE_NORMAL_MAINTENANCE");

    await verifyPersistedAfterReload(page, request, {
      apiPath: `/patients/${liveState.kamalaPatientId}/vitals?days=14`,
      assertApi: (hist) => {
        expect(hist.dosage_locked).toBe(false);
        expect(hist.logs[0].systolic_bp).toBe(128);
        expect(hist.logs[0].diastolic_bp).toBe(82);
        expect(hist.logs[0].fasting_glucose_mg_dl).toBe(140);
        expect(hist.logs[0].spo2_percent).toBe(98);
      },
      assertUi: async () => {
        await openNavTab(page, "Home Vitals");
        await expect(page.locator("table")).toContainText("128/82");
        await expect(page.locator("table")).toContainText("140 mg/dL");
        await expect(page.locator("table")).toContainText("BP_CONTROLLED / GLUCOSE_NORMAL_MAINTENANCE");
      },
    });
  });

  test("E2E-VIT-02: Log elevated FBS (195 mg/dL) and verify deterministic sliding-scale output across reload", async ({
    request,
  }) => {
    await openNavTab(page, "Home Vitals");

    const res = await fillAndSubmitVitalsViaUi(page, {
      systolic: 130,
      diastolic: 82,
      glucose: 195,
      spo2: 98,
      stock: 8,
      notes: "Elevated fasting sugar check",
    });
    expect(res.dosage_locked).toBe(false);
    expect(res.vitals_log.evaluation_status).toBe("adjust_per_scale");
    expect(res.vitals_log.matched_rule_label).toContain("GLUCOSE_MODERATE_ELEVATION");

    await verifyPersistedAfterReload(page, request, {
      apiPath: `/patients/${liveState.kamalaPatientId}/vitals?days=14`,
      assertApi: (hist) => {
        expect(hist.logs[0].fasting_glucose_mg_dl).toBe(195);
        expect(hist.logs[0].evaluation_status).toBe("adjust_per_scale");
        expect(hist.logs[0].matched_rule_label).toContain("GLUCOSE_MODERATE_ELEVATION");
      },
      assertUi: async () => {
        await openNavTab(page, "Home Vitals");
        await expect(page.locator("table")).toContainText("195 mg/dL");
        await expect(page.locator("table")).toContainText("GLUCOSE_MODERATE_ELEVATION");
      },
    });
  });

  test("E2E-VIT-03: Log danger vitals (BP 185/110, FBS 68) -> verify immediate Dosage Lock banner, Telegram emergency preview log, and Supervising Doctor unlock across reload", async ({
    request,
  }) => {
    await openNavTab(page, "Home Vitals");

    const res = await fillAndSubmitVitalsViaUi(page, {
      systolic: 185,
      diastolic: 110,
      glucose: 68,
      spo2: 96,
      stock: 6,
      notes: "Acute hypertensive + hypoglycemia danger breach",
    });
    expect(res.dosage_locked).toBe(true);
    expect(res.vitals_log.evaluation_status).toBe("danger_locked");
    expect(res.alerts_dispatched.length).toBeGreaterThanOrEqual(2);

    // Immediate global Dosage Lock banner visible before reload
    await expect(page.getByText(/DOSAGE LOCKED for Mohan Deshpande/i)).toBeVisible();

    // Verify live backend persistence + Telegram emergency preview + full reload
    await verifyPersistedAfterReload(page, request, {
      apiPath: `/patients/${liveState.kamalaPatientId}/vitals?days=14`,
      assertApi: async (hist) => {
        expect(hist.dosage_locked).toBe(true);
        expect(hist.dosage_lock_reason).toContain("185");
        expect(hist.dosage_lock_reason).toContain("68");

        const tgPreview = await fetchLiveJson(request, "/telegram/preview?limit=30");
        const dangerAlerts = tgPreview.messages.filter(
          (m) => m.patient_id === liveState.kamalaPatientId && m.alert_type === "danger_vitals_lock",
        );
        expect(dangerAlerts.length).toBeGreaterThanOrEqual(2);
        const recipientRoles = dangerAlerts.map((m) => m.recipient_role);
        expect(recipientRoles).toEqual(expect.arrayContaining(["doctor", "caregiver"]));
      },
      assertUi: async () => {
        await expect(page.getByText(/DOSAGE LOCKED for Mohan Deshpande/i)).toBeVisible();
        await openNavTab(page, "Telegram Alerts");
        await expect(page.getByText(/CURA DANGER ALERT — DOSAGE LOCKED/i).first()).toBeVisible();
      },
    });

    // Supervising Doctor (Dr. Shetty) clears dosage lock via PUT /sliding-scale UI action
    await openNavTab(page, "Home Vitals");
    const unlockPromise = page.waitForResponse(
      (r) => r.url().includes("/sliding-scale") && r.request().method() === "PUT",
    );
    await page.getByRole("button", { name: "Doctor Override: Clear Dosage Lock" }).click();
    const unlockRes = await unlockPromise;
    expect(unlockRes.status()).toBe(200);

    await verifyPersistedAfterReload(page, request, {
      apiPath: `/patients/${liveState.kamalaPatientId}/vitals?days=14`,
      assertApi: (hist) => expect(hist.dosage_locked).toBe(false),
      assertUi: async () => {
        await expect(page.getByText(/DOSAGE LOCKED for Mohan Deshpande/i)).toHaveCount(0);
      },
    });
  });

  test("E2E-VIT-04: Trigger 10-day IsolationForest upward drift review state and verify timeline + Telegram persistence", async ({
    request,
  }) => {
    // Seed 12 chronological escalating readings (safe below acute danger thresholds, stock >= 5)
    const escalatingReadings = [
      [128, 80, 118],
      [130, 82, 121],
      [129, 81, 120],
      [131, 82, 124],
      [133, 84, 126],
      [135, 85, 131],
      [138, 86, 136],
      [141, 88, 143],
      [145, 89, 150],
      [150, 91, 159],
      [154, 92, 168],
      [158, 94, 176],
    ];
    for (let i = 0; i < escalatingReadings.length; i++) {
      const [systolic_bp, diastolic_bp, fasting_glucose_mg_dl] = escalatingReadings[i];
      const postRes = await request.post(`${API_BASE}/patients/${liveState.kamalaPatientId}/vitals`, {
        data: {
          logged_by_role: "nurse",
          logged_by_name: TEST_ACCOUNTS.visitingNurse.name,
          systolic_bp,
          diastolic_bp,
          fasting_glucose_mg_dl,
          spo2_percent: 97,
          med_stock_days_remaining: 10,
          notes: `Drift series reading #${i + 1}`,
        },
      });
      expect(postRes.status()).toBe(201);
    }

    // Switch to Visiting Nurse portal (where IsolationForest drift button lives)
    await logoutViaUi(page);
    await loginViaUi(page, {
      roleLabel: TEST_ACCOUNTS.visitingNurse.roleLabel,
      email: TEST_ACCOUNTS.visitingNurse.email,
      password: TEST_ACCOUNTS.visitingNurse.password,
    });

    await openNavTab(page, "Clinical Vitals & Drift");
    const driftPromise = page.waitForResponse(
      (res) => res.url().includes("/drift/evaluate") && res.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Analyze 10-Day Drift" }).click();
    const driftRes = await driftPromise;
    expect(driftRes.status()).toBe(200);
    const driftJson = await driftRes.json();
    expect(driftJson.status).toBe("drift_detected");
    expect(driftJson.upward_drift_detected).toBe(true);
    expect(driftJson.async_doctor_review_queued).toBe(true);
    await expect(page.getByText("DRIFT DETECTED", { exact: true })).toBeVisible();

    // Verify persisted drift_review timeline event & Telegram doctor queue + reload stability
    await verifyPersistedAfterReload(page, request, {
      apiPath: `/patients/${liveState.kamalaPatientId}/timeline?days=14`,
      assertApi: async (timeline) => {
        expect(timeline.events.some((ev) => ev.event_type === "drift_review")).toBe(true);
        const tgPreview = await fetchLiveJson(request, "/telegram/preview?limit=40");
        expect(
          tgPreview.messages.some(
            (m) => m.patient_id === liveState.kamalaPatientId && m.alert_type === "drift_review",
          ),
        ).toBe(true);
        // Drift queues async doctor review WITHOUT locking acute dosages
        const vitalsHist = await fetchLiveJson(request, `/patients/${liveState.kamalaPatientId}/vitals?days=14`);
        expect(vitalsHist.dosage_locked).toBe(false);
      },
      assertUi: async () => {
        await expect(page.getByText(/DOSAGE LOCKED/i)).toHaveCount(0);
      },
    });
  });

  // =========================================================================
  // MODULE 5: TIMELINE, SHIFT HANDOFFS & JAN AUSHADHI VOLUNTEER REFILLS
  // =========================================================================

  test("E2E-OPS-01: Visiting Nurse submits Shift Handoff note + pending tasks and verifies persistence across reload", async ({
    request,
  }) => {
    await openNavTab(page, "Shift Handoff");
    await expect(page.getByText("Incoming Nurse Shift Handoff Summary")).toBeVisible();

    const handoffNoteText =
      "Administered morning antihypertensive and diabetes doses; monitored mild upward BP drift for Dr. Shetty.";
    await page.getByPlaceholder("Enter outgoing nurse name").fill(TEST_ACCOUNTS.visitingNurse.name);
    await page.getByPlaceholder("e.g. Morning Shift (08:00-16:00)").fill("Morning Shift (08:00-16:00)");
    await page
      .getByPlaceholder("Summarize doses administered, symptoms, and observations...")
      .fill(handoffNoteText);
    await page
      .getByPlaceholder("Enter pending tasks (one per line)")
      .fill("Recheck evening BP before dinner\nConfirm Jan Aushadhi refill stock");

    const handoffPromise = page.waitForResponse(
      (res) => res.url().endsWith(`/patients/${liveState.kamalaPatientId}/handoff`) && res.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Submit Shift Handoff" }).click();
    expect((await handoffPromise).status()).toBe(201);

    await verifyPersistedAfterReload(page, request, {
      apiPath: `/patients/${liveState.kamalaPatientId}/handoff`,
      assertApi: (data) => {
        const latest = data.recent_handoffs[0];
        expect(latest.outgoing_nurse_name).toBe(TEST_ACCOUNTS.visitingNurse.name);
        expect(latest.handoff_notes).toBe(handoffNoteText);
        expect(latest.pending_tasks).toEqual([
          "Recheck evening BP before dinner",
          "Confirm Jan Aushadhi refill stock",
        ]);
      },
      assertUi: async () => {
        await openNavTab(page, "Shift Handoff");
        await expect(page.getByText(handoffNoteText).first()).toBeVisible();
        await expect(page.getByText("Recheck evening BP before dinner").first()).toBeVisible();
      },
    });

    await logoutViaUi(page);
  });

  test("E2E-OPS-02: Caregiver Care Timeline renders persisted multi-event history across reload", async ({
    request,
  }) => {
    await loginViaUi(page, {
      roleLabel: TEST_ACCOUNTS.caregiverStandard.roleLabel,
      email: TEST_ACCOUNTS.caregiverStandard.email,
      password: TEST_ACCOUNTS.caregiverStandard.password,
    });

    await verifyPersistedAfterReload(page, request, {
      apiPath: `/patients/${liveState.kamalaPatientId}/timeline?days=14`,
      assertApi: (timeline) => {
        const types = new Set(timeline.events.map((e) => e.event_type));
        expect(types.has("vitals")).toBe(true);
        expect(types.has("dosage_lock")).toBe(true);
        expect(types.has("dosage_unlock")).toBe(true);
        expect(types.has("drift_review")).toBe(true);
        expect(types.has("shift_handoff")).toBe(true);
      },
      assertUi: async () => {
        await openNavTab(page, "Care Timeline");
        await expect(page.getByText("Multi-Day Care Timeline")).toBeVisible();
        await expect(page.getByText("10-Day Upward Vitals Drift Detected").first()).toBeVisible();
        await expect(page.getByText("Dosage Lock Cleared by Supervising Doctor").first()).toBeVisible();
        await expect(page.getByText(/Shift Handoff/i).first()).toBeVisible();
      },
    });
  });

  test("E2E-OPS-03: Low-stock vitals detection (<= 3 days) triggers Jan Aushadhi volunteer refill dispatch and persists across Timeline, Refills API & Telegram Alerts", async ({
    request,
  }) => {
    await openNavTab(page, "Home Vitals");

    const vitalsRes = await fillAndSubmitVitalsViaUi(page, {
      systolic: 126,
      diastolic: 80,
      glucose: 125,
      spo2: 98,
      stock: 2,
      notes: "Low stock alert test — 2 days remaining",
    });

    // Check explicit manual dispatch endpoint as well
    const explicitDispatchRes = await request.post(`${API_BASE}/patients/${liveState.kamalaPatientId}/refills/dispatch`, {
      data: {
        medications_requested: ["Telmisartan 40 mg", "Metformin 500 mg SR"],
        stock_days_remaining: 2,
      },
    });

    if (explicitDispatchRes.status() === 503) {
      // Wiped Supabase DB with zero rows in `volunteers` table returns structured 503 NO_VERIFIED_VOLUNTEER
      const errJson = await explicitDispatchRes.json();
      expect(errJson.error_code).toBe("NO_VERIFIED_VOLUNTEER");
      expect(vitalsRes.auto_refill_dispatch.triggered).toBe(false);
    } else {
      expect(explicitDispatchRes.status()).toBe(201);
      expect(vitalsRes.auto_refill_dispatch.triggered).toBe(true);
      expect(vitalsRes.auto_refill_dispatch.kendra_name).toContain("Jan Aushadhi");

      await verifyPersistedAfterReload(page, request, {
        apiPath: `/patients/${liveState.kamalaPatientId}/refills`,
        assertApi: async (refills) => {
          expect(refills.dispatches.length).toBeGreaterThanOrEqual(2);
          expect(refills.dispatches[0].volunteer.verified).toBe(true);
          expect(refills.dispatches[0].volunteer.nearest_jan_aushadhi_kendra).toContain("Jan Aushadhi");

          const tgPreview = await fetchLiveJson(request, "/telegram/preview?limit=40");
          expect(
            tgPreview.messages.some(
              (m) => m.patient_id === liveState.kamalaPatientId && m.alert_type === "refill_dispatch",
            ),
          ).toBe(true);
        },
        assertUi: async () => {
          await openNavTab(page, "Care Timeline");
          await expect(page.getByText(/Jan Aushadhi Volunteer Dispatched/i).first()).toBeVisible();
          await openNavTab(page, "Telegram Alerts");
          await expect(page.getByText(/CURA JAN AUSHADHI REFILL DISPATCH/i).first()).toBeVisible();
        },
      });
    }
  });

  test.fixme(
    "E2E-OPS-03B [GAP]: Dedicated Refills tab UI and <= 4 pills threshold — RefillPanel.jsx was removed in commit 4cefe7d and backend LOW_STOCK_THRESHOLD_DAYS defaults to 3 days",
    async () => {},
  );
});
