# CURA — User Flows & Frontend Component Map

> **Visual Contract Notice:** All visual styling, typography, color palette, spacing, and component surfaces MUST strictly follow `DESIGN.md` in the project root. *(Note: `DESIGN.md` is not yet present in `D:\CODE\CURA\`; place `DESIGN.md` before frontend code generation begins.)*

---

## 1. End-to-End Navigation & Decision Flow

```mermaid
flowchart TD
    START["Open CURA Dashboard"] --> SELECT["Select Patient Profile & Active Role (Caregiver / Nurse)"]
    SELECT --> MODE{"Care Plan Mode Toggle: Nurse-Assisted?"}

    MODE -->|"OFF: Caregiver-Led Mode"| CG_NAV["Tabs: Excipients | Vitals & Drift | Timeline | Refills | Telegram Preview"]
    MODE -->|"ON: Nurse-Assisted Mode"| NR_NAV["Tabs: Excipients | Vitals & Drift | Timeline | Shift Handoff | Refills | Telegram Preview"]

    CG_NAV --> EXC_FLOW["Excipient Engine (Primary Tab)"]
    NR_NAV --> EXC_FLOW

    EXC_FLOW -->|"Upload Prescription Photo"| OCR["POST /excipients/analyze-image (Gemini Vision OCR)"]
    EXC_FLOW -->|"Manual Indian Brand Entry"| MAN["POST /excipients/analyze"]
    OCR --> CONFLICT{"Excipient Conflict or Polypharmacy Breach?"}
    MAN --> CONFLICT
    CONFLICT -->|"Yes"| ESC["Display Critical/Warning Banner + Escalated to Doctor via Telegram (No Drug Swap Shown)"]
    CONFLICT -->|"No"| SAFE_MED["Display Safe Excipient Breakdown + Updated Polypharmacy Meter"]

    CG_NAV --> VIT_FLOW["Shared Vitals & Stock Logger"]
    NR_NAV --> VIT_FLOW
    VIT_FLOW --> LOG["POST /vitals (Deterministic Sliding-Scale Rules)"]
    LOG --> DANGER{"Danger Threshold Breached?"}
    DANGER -->|"Yes"| LOCK["Show Red DOSAGE LOCKED State + Instant Doctor & Caregiver Telegram Alert"]
    DANGER -->|"No"| DOSE["Show Doctor-Pre-Approved Sliding-Scale Instruction"]
    LOG --> STOCK{"Med Stock <= 3 Days?"}
    STOCK -->|"Yes"| VOL["Auto-Dispatch Nearest Verified Jan Aushadhi Volunteer via Telegram"]
    VIT_FLOW --> DRIFT["Run 10-Day Drift Check (POST /drift/evaluate)"]
    DRIFT -->|"Upward Drift"| DRIFT_TG["Show Async Doctor Review Queued Banner + Telegram Log"]
```

---

## 2. Detailed User Journeys

### Flow 1: Patient Context, Role Switcher & Dual-Mode Care Plan Toggle (FR-5)
1. User opens CURA and sees the top header bar with:
   - **Patient Switcher** (`GET /api/v1/patients`) showing synthetic senior profiles (e.g., *Ramesh Kulkarni*, *Meenakshi Iyer*).
   - **Care Plan Toggle:** `Visiting Nurse Service` switch (`PATCH /api/v1/patients/{id}/care-mode`).
     - **OFF -> Caregiver-Led Mode:** Active role locks to `Caregiver`; the `Shift Handoff` tab is hidden; nurse-only inputs are disabled.
     - **ON -> Nurse-Assisted Mode:** Role switcher allows toggling between `Caregiver` and `Visiting Nurse`; the `Shift Handoff` tab becomes visible.
   - **Global Dosage Lock Banner:** Persistently displayed across all tabs whenever `patient.dosage_locked === true`.

### Flow 2: Universal Excipient Tracking Engine — Primary Workspace (FR-1, FR-2, FR-3, FR-4)
1. Accessible to both Caregivers and Visiting Nurses as the default landing tab.
2. **Input Panel** offers two clear tabs/modes:
   - **Upload Prescription Photo:** File dropzone (`image/jpeg`, `image/png`, `image/webp`) calling `POST /api/v1/patients/{id}/excipients/analyze-image`.
   - **Manual Entry:** Autocomplete search backed by `GET /api/v1/excipients/catalog` + strength & daily frequency inputs calling `POST /api/v1/patients/{id}/excipients/analyze`.
3. **Excipient Breakdown Card:** Displays brand name, active salt, Jan Aushadhi badge (if applicable), NTI warning badge (e.g., Levothyroxine), and color-coded excipient chips grouped by category (`allergen`, `sodium`, `sugar`, `dye`, `binder`).
4. **Cumulative Polypharmacy Load Meter:** Reads `GET /api/v1/patients/{id}/excipients/profile` and shows daily cumulative excipient sodium (`mg / limit mg`), hidden sugars (`mg`), and repeated dyes/allergens across all active medications.
5. **Conflict Escalation Banner:** When conflicts exist, renders exact conflict reason (`allergy`, `chronic_condition`, `polypharmacy_load`, `nti_excipient_shift`), confirms immediate Telegram escalation to the supervising doctor, and displays the immutable safety notice: *"Do not alter or substitute medications independently."* **Never renders a "suggested replacement drug" UI.**

### Flow 3: Shared Vitals Logger & Deterministic Sliding-Scale Evaluation (FR-6, FR-7, FR-8)
1. Caregiver or Visiting Nurse opens the **Vitals & Drift** tab (`GET /api/v1/patients/{id}/vitals`).
2. User enters Systolic BP, Diastolic BP, Fasting Blood Glucose (mg/dL), SpO2 (%), Medication Stock (days remaining), and optional clinical notes, then submits (`POST /api/v1/patients/{id}/vitals`).
3. **Safe / Scale-Adjusted Outcome:** Displays the matched doctor-pre-approved rule label and exact deterministic dosage instruction (with "Approved by Dr. [Name]" badge — clearly signaling non-LLM deterministic rule execution).
4. **Danger Threshold Breach Outcome:**
   - Immediately transitions header and vitals panel into **DOSAGE LOCKED** state.
   - Displays breach reason and confirms instant Telegram alerts sent to both the supervising doctor and caregiver.
   - Subsequent vitals logs remain locked until the Doctor Unlock action (`PUT /api/v1/patients/{id}/sliding-scale` with `unlock_dosage: true`) is triggered in demo/doctor verification flow.

### Flow 4: 10-Day Upward Vitals Drift Detection (FR-10)
1. On the **Vitals & Drift** tab, user views the 10+ day BP & Fasting Glucose trend table/chart and clicks **"Analyze 10-Day Drift"** (`POST /api/v1/patients/{id}/drift/evaluate`).
2. If `upward_drift_detected === true`, displays:
   - Systolic BP daily slope (`+mmHg/day`) and Fasting Glucose daily slope (`+mg/dL/day`).
   - IsolationForest recent anomaly count.
   - Confirmation badge: **"Async Doctor Review Queued via Telegram"** (without falsely triggering an acute dosage lock).

### Flow 5: Jan Aushadhi Kendra Low-Stock Volunteer Dispatch (FR-11)
1. **Automatic Trigger:** Submitting vitals with `med_stock_days_remaining <= 3` automatically dispatches the nearest verified volunteer and surfaces a confirmation toast/card in the vitals response.
2. **Manual Trigger:** On the **Refills** tab (`GET /api/v1/patients/{id}/refills`), Caregiver or Nurse can select active medications and click **"Dispatch Jan Aushadhi Volunteer"** (`POST /api/v1/patients/{id}/refills/dispatch`).
3. UI displays assigned verified volunteer name, distance (`km`), nearest PMBJP Jan Aushadhi Kendra name, and Telegram dispatch status.

### Flow 6: Multi-Day Care Timeline & Nurse Shift Handoff (FR-9)
1. **Multi-Day Care Timeline (Caregiver & Nurse):** `GET /api/v1/patients/{id}/timeline` renders a reverse-chronological feed filterable by event type (`vitals`, `excipient_alert`, `dosage_lock`, `drift_review`, `refill_dispatch`, `shift_handoff`).
2. **Shift Handoff Summary (Nurse-Assisted Mode Only):** `GET /api/v1/patients/{id}/handoff` shows an auto-compiled clinical snapshot (lock state, latest vitals, unresolved excipient alerts, active refills) plus outgoing nurse notes & pending tasks. Outgoing nurses submit new handoffs via `POST /api/v1/patients/{id}/handoff`.

### Flow 7: Offline Demo Fallback — Local Telegram Message Preview Panel (FR-12)
1. Persistent drawer or dedicated **Telegram Preview** tab backed by `GET /api/v1/telegram/preview`.
2. Filters messages by recipient role (`All`, `Doctor`, `Caregiver`, `Volunteer`).
3. Renders realistic Telegram message cards showing recipient name, synthetic chat ID, alert badge (`excipient_conflict`, `danger_vitals_lock`, `drift_review`, `refill_dispatch`), delivery status (`sent` or `simulated_offline`), formatted message body, and timestamp.
4. Includes a **"Refresh"** button and **"Clear Preview Log"** (`DELETE /api/v1/telegram/preview`) for clean demo resets.

---

## 3. Frontend Screen-to-API Mapping (Handoff Cheat Sheet)

| UI Surface / Component | Visible Modes | API Endpoints Consumed |
| :--- | :--- | :--- |
| `HeaderBar` & `CareModeToggle` | Both | `GET /patients`, `GET /patients/{id}`, `PATCH /patients/{id}/care-mode` |
| `ExcipientAnalyzer` | Both | `GET /excipients/catalog`, `POST /patients/{id}/excipients/analyze`, `POST /patients/{id}/excipients/analyze-image` |
| `PolypharmacyProfileCard` | Both | `GET /patients/{id}/excipients/profile` |
| `VitalsLoggerForm` & `SlidingScaleCard` | Both | `GET /patients/{id}/vitals`, `POST /patients/{id}/vitals`, `PUT /patients/{id}/sliding-scale` |
| `DriftAnalysisPanel` | Both | `POST /patients/{id}/drift/evaluate` |
| `CareTimelineFeed` | Both | `GET /patients/{id}/timeline` |
| `ShiftHandoffPanel` | Nurse-Assisted Only | `GET /patients/{id}/handoff`, `POST /patients/{id}/handoff` |
| `RefillDispatchPanel` | Both | `GET /patients/{id}/refills`, `POST /patients/{id}/refills/dispatch` |
| `TelegramPreviewPanel` | Both (Offline Fallback) | `GET /telegram/preview`, `DELETE /telegram/preview` |
