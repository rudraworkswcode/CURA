# CURA — Acceptance Criteria & Verification Audit

> **Rule:** No feature may be marked complete until every corresponding criterion below passes automated `pytest` verification and manual UI/API inspection.

---

## 1. Functional Acceptance Criteria

| ID | Feature | Measurable Pass Condition | Verification Method |
| :--- | :--- | :--- | :--- |
| **AC-1** | **Universal Excipient Engine Access** | Both `caregiver` and `nurse` roles can query `/excipients/profile` and submit `/excipients/analyze` or `/excipients/analyze-image` without role blocking. | `pytest` (`test_api_contract.py`) + UI check |
| **AC-2** | **OCR & Local JSON Excipient Mapping** | Uploading a prescription image extracts brand/salt via Gemini Vision OCR (or flagged mock fallback if key absent), and manual entry maps **Telmisartan**, **Metformin**, and **Levothyroxine** Indian brands against `indian_excipients.json` returning categorized excipients (`binder`, `sugar`, `sodium`, `dye`, `allergen`). | `pytest` (`test_excipients.py`) |
| **AC-3** | **Allergy, Condition & Polypharmacy Cross-Check** | Analyzing `Jan Aushadhi Levothyroxine 50mcg` for synthetic patient Ramesh Kulkarni (`allergies: ["tartrazine", "lactose"]`) flags `critical` allergy (`Lactose Monohydrate`), `warning` NTI excipient shift, and accurately computes cumulative daily excipient sodium (`mg`) across all active prescriptions. | `pytest` (`test_excipients.py`) |
| **AC-4** | **Doctor Escalation & Zero Autonomous Swaps** | Every excipient conflict persists an `excipient_alerts` row, queues a `doctor` Telegram message, sets `autonomous_swap_recommended: false`, and contains zero suggested alternative drug brands in API response or Telegram text. | `pytest` (`test_excipients.py`) + text assertion |
| **AC-5** | **Dual-Mode Care Plan Toggle** | `PATCH /patients/{id}/care-mode` toggles `nurse_assisted_mode` between `true` and `false`. When `false`, nurse vitals submission and `/handoff` return `409 Conflict` (`NURSE_MODE_DISABLED`) and the frontend hides the Shift Handoff tab. | `pytest` (`test_api_contract.py`) + UI toggle check |
| **AC-6** | **Shared Vitals & Stock Logger** | Submitting BP, fasting glucose, SpO2, and stock days via `POST /patients/{id}/vitals` stores `logged_by_role`, evaluates against `sliding_scale_rules`, and appends a `vitals` event to `care_events`. | `pytest` (`test_sliding_scale.py`) |
| **AC-7** | **Deterministic Sliding-Scale Rules (Zero LLM)** | Vitals within approved ranges return exact deterministic instructions from `sliding_scale_rules.rules_json`. Codebase audit confirms `sliding_scale_service.py` imports zero LLM/GenAI libraries. | `pytest` (`test_sliding_scale.py`) + static import check |
| **AC-8** | **Danger Threshold Dosage Lock & Instant Alerts** | Logging BP `186/114`, glucose `62`, glucose `320`, or SpO2 `89` immediately sets `patients.dosage_locked = true`, returns `evaluation_status: "danger_locked"`, dispatches instant Telegram alerts to **both** `doctor` and `caregiver`, and blocks automatic unlock on subsequent normal readings until `PUT /sliding-scale` with `unlock_dosage: true`. | `pytest` (`test_sliding_scale.py`) |
| **AC-9** | **Multi-Day Timeline & Nurse Shift Handoff** | `GET /timeline` returns chronologically sorted events across vitals, excipient alerts, locks, drift, and refills. `GET /handoff` compiles live clinical snapshot + saved nurse shift notes; `POST /handoff` persists new nurse handoff in Nurse-Assisted Mode. | `pytest` (`test_api_contract.py`) + UI check |
| **AC-10** | **10-Day Upward Drift Detection** | Running `POST /drift/evaluate` on Ramesh Kulkarni's 12-day upward-trending synthetic vitals runs `sklearn.ensemble.IsolationForest`, detects `upward_drift_detected: true` with positive BP/glucose slopes, queues an async `drift_review` Telegram message to the doctor, and does **not** lock immediate dosages. On flat/downward healthy vitals, returns `upward_drift_detected: false`. | `pytest` (`test_drift.py`) |
| **AC-11** | **Low-Stock Jan Aushadhi Volunteer Dispatch** | Logging `med_stock_days_remaining <= 3` (or calling `POST /refills/dispatch`) selects the **nearest** `verified = true, available = true` volunteer via Haversine distance, creates a `refill_dispatches` row, and sends a `refill_dispatch` Telegram message naming the nearest PMBJP Jan Aushadhi Kendra. Unverified volunteers are never dispatched. | `pytest` (`test_volunteers.py`) |
| **AC-12** | **Offline Telegram Preview Fallback** | With `TELEGRAM_DRY_RUN=true` (and blank `TELEGRAM_BOT_TOKEN`), all 4 alert types (`excipient_conflict`, `danger_vitals_lock`, `drift_review`, `refill_dispatch`) persist in `telegram_messages` with `delivery_status: "simulated_offline"` and render cleanly via `GET /telegram/preview` and the frontend Telegram Preview UI panel. | `pytest` (`test_api_contract.py`) + offline demo check |

---

## 2. Clinical Safety & Data Privacy Audit

- [ ] **Zero LLM Dosage Math:** `google-genai` is imported ONLY inside `backend/app/services/ocr_service.py`.
- [ ] **Zero Autonomous Prescribing:** No API payload, service string, or UI component recommends switching to a specific alternative brand or modifying a dose outside doctor-pre-approved sliding-scale JSON rules.
- [ ] **Zero Real PII:** All patients, doctors, caregivers, nurses, volunteers, coordinates, and Telegram chat IDs match strictly synthetic fixtures from `docs/Sample Data.md`.
- [ ] **Supabase SQL Schema Idempotency:** Running `backend/supabase_schema.sql` cleanly creates all 10 tables and indexes on a fresh PostgreSQL/Supabase instance without errors.

---

## 3. Frontend Handoff & Visual Compliance Audit

- [ ] **OpenAPI Spec Completeness:** `GET /docs` and `GET /openapi.json` render all endpoints with explicit Pydantic request/response schemas and zero untyped `dict`/`Any` root responses on primary endpoints.
- [ ] **Open Local CORS:** Browser requests from `http://localhost:5173` (Vite dev server) succeed across `GET`, `POST`, `PATCH`, `PUT`, `DELETE`, and `multipart/form-data` uploads.
- [ ] **`DESIGN.md` Alignment:** Frontend Tailwind configuration and components strictly match `D:\CODE\CURA\DESIGN.md` *(blocked until `DESIGN.md` is added to project root)*.

---

## 4. Ponytail Simplicity Audit

- [ ] **Tech-Stack Fidelity:** Every dependency in `backend/requirements.txt` and `frontend/package.json` appears in `docs/Tech-stack.md`.
- [ ] **No Dead Abstractions:** No unused services, duplicate schema layers, or unrequested auth/WebSocket scaffolding.
- [ ] **Fast Test Suite:** `pytest` executes end-to-end in under 5 seconds without requiring live internet access, live Gemini keys, or live Telegram tokens.
