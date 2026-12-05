# CURA — System Architecture & REST API Handoff Contract

> **Source of Truth:** Backend code MUST implement these exact tables, deterministic algorithms, and Pydantic REST schemas. Frontend developers can build and extend UI screens independently against the live FastAPI OpenAPI spec (`/docs`) using the JSON contracts defined in Section 6.

---

## 1. High-Level System Architecture

```mermaid
flowchart LR
    UI["React + Vite + Tailwind UI"] -->|"REST JSON / Multipart (CORS Open)"| API["FastAPI REST API (/api/v1)"]

    subgraph Deterministic["Deterministic Clinical Engines (Zero LLM Math)"]
        EXC["Excipient Cross-Check & Polypharmacy Engine"]
        SSR["Sliding-Scale JSON Rules & Danger Lock Engine"]
        DRIFT["Scikit-learn IsolationForest Upward Drift Engine"]
        VOL["Haversine Nearest Volunteer Matcher"]
    end

    API -->|"OCR Image Extraction Only"| GEM["Gemini Vision OCR"]
    GEM -->|"Extracted Brand/Salt Text"| EXC
    API --> EXC
    API --> SSR
    API --> DRIFT
    API --> VOL

    EXC -->|"Local JSON Lookup"| JSONDB["indian_excipients.json (OpenFDA/DailyMed Seed)"]
    API <-->|"supabase-py"| SB["Supabase PostgreSQL"]

    EXC -->|"Conflict Escalation"| TG["Telegram Dispatch Service (httpx)"]
    SSR -->|"Danger Lock Alert"| TG
    DRIFT -->|"Async Drift Review"| TG
    VOL -->|"Jan Aushadhi Dispatch"| TG

    TG -->|"Live Send (if token set)"| TGBOT["Telegram Bot API"]
    TG -->|"Always Persist Fallback"| SB
    UI -->|"Poll Offline Preview"| API
```

### Hard Architectural Guardrails
1. **Strict LLM Boundary:** `google-genai` (Gemini Vision) is called **exclusively** inside `services/ocr_service.py` to transcribe drug names, strengths, and frequencies from uploaded prescription images. It has zero access to dosage rules, patient thresholds, or drug substitution logic.
2. **Zero Autonomous Swaps:** `services/excipient_service.py` outputs `action_required: "ESCALATE_TO_DOCTOR"` and a static safety disclaimer. It never emits alternative brand/drug recommendations.
3. **Decoupled Frontend Handoff:** FastAPI serves explicit Pydantic v2 schemas, enables open local CORS (`allow_origins=["*"]`, `allow_methods=["*"]`, `allow_headers=["*"]`), and auto-publishes interactive OpenAPI docs at `GET /docs` and `GET /openapi.json`.
4. **Always-On Offline Telegram Fallback:** `services/telegram_service.py` writes every outbound alert into the `telegram_messages` table **before** attempting live HTTP dispatch via `httpx`. If `TELEGRAM_DRY_RUN=true` or `TELEGRAM_BOT_TOKEN` is blank, delivery status is saved as `"simulated_offline"` and immediately visible in the UI preview panel.

---

## 2. Repository Directory Layout

```text
D:\CODE\CURA\
├── DESIGN.md                         # Visual design tokens & component spec (must be placed before UI coding)
├── .claude/napkin.md                 # Repo runbook
├── docs/                             # Six-document source of truth
│   ├── PRD.md
│   ├── Architecture.md
│   ├── Tech-stack.md
│   ├── User-Flow.md
│   ├── Criteria.md
│   └── Sample Data.md
├── backend/
│   ├── .env.example
│   ├── requirements.txt
│   ├── supabase_schema.sql           # Clean PostgreSQL schema + seed script
│   ├── app/
│   │   ├── main.py                   # FastAPI app, CORS, router registration
│   │   ├── config.py                 # Pydantic-settings .env loader
│   │   ├── db.py                     # Supabase client factory
│   │   ├── schemas.py                # Explicit Pydantic v2 request/response contracts
│   │   ├── data/
│   │   │   └── indian_excipients.json
│   │   ├── routers/
│   │   │   ├── patients.py           # Patients & care-mode toggle
│   │   │   ├── excipients.py         # OCR/manual excipient analysis, profile, catalog
│   │   │   ├── vitals.py             # Shared vitals logger, sliding-scale rules, drift check
│   │   │   ├── timeline.py           # Caregiver multi-day timeline & nurse shift handoff
│   │   │   ├── refills.py            # Jan Aushadhi volunteer dispatch
│   │   │   └── telegram.py           # Offline Telegram preview endpoint
│   │   └── services/
│   │       ├── ocr_service.py        # Gemini Vision OCR extraction only
│   │       ├── excipient_service.py  # Local JSON lookup + allergy/condition/polypharmacy math
│   │       ├── sliding_scale_service.py # Deterministic rules + dosage lock
│   │       ├── drift_service.py      # Scikit-learn IsolationForest + upward slope check
│   │       ├── volunteer_service.py  # Haversine nearest verified volunteer matcher
│   │       └── telegram_service.py   # httpx Telegram Bot API + local preview persistence
│   └── tests/
│       ├── test_excipients.py
│       ├── test_sliding_scale.py
│       ├── test_drift.py
│       ├── test_volunteers.py
│       └── test_api_contract.py
└── frontend/
    ├── .env.example
    ├── package.json
    ├── vite.config.js
    ├── tailwind.config.js
    └── src/
        ├── api/client.js             # Thin fetch wrapper matching Section 6 contracts
        ├── App.jsx
        └── components/               # Strictly mapped to DESIGN.md & User-Flow.md
```

---

## 3. Supabase PostgreSQL Schema (`backend/supabase_schema.sql`)

```sql
-- CURA Supabase PostgreSQL Schema (Zero Real PII)
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Patients & Care Plan State
CREATE TABLE IF NOT EXISTS patients (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name TEXT NOT NULL,
    age INTEGER NOT NULL CHECK (age > 0 AND age < 130),
    city TEXT NOT NULL,
    pincode TEXT NOT NULL,
    latitude DOUBLE PRECISION NOT NULL,
    longitude DOUBLE PRECISION NOT NULL,
    chronic_conditions JSONB NOT NULL DEFAULT '[]'::jsonb,   -- e.g. ["diabetes_t2", "hypertension", "hypothyroidism"]
    allergies JSONB NOT NULL DEFAULT '[]'::jsonb,            -- e.g. ["tartrazine", "lactose"]
    nurse_assisted_mode BOOLEAN NOT NULL DEFAULT FALSE,      -- Caregiver-Led (false) vs Nurse-Assisted (true)
    dosage_locked BOOLEAN NOT NULL DEFAULT FALSE,            -- Set true on danger-threshold breach
    dosage_lock_reason TEXT,
    dosage_locked_at TIMESTAMPTZ,
    doctor_name TEXT NOT NULL,
    doctor_telegram_chat_id TEXT NOT NULL,
    caregiver_name TEXT NOT NULL,
    caregiver_telegram_chat_id TEXT NOT NULL,
    daily_sodium_limit_mg NUMERIC(8,2) NOT NULL DEFAULT 50.00, -- Polypharmacy excipient sodium ceiling (mg/day)
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Active Prescriptions & Mapped Excipients
CREATE TABLE IF NOT EXISTS prescriptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    brand_name TEXT NOT NULL,
    active_salt TEXT NOT NULL,
    strength TEXT NOT NULL,
    doses_per_day INTEGER NOT NULL DEFAULT 1 CHECK (doses_per_day >= 1),
    is_jan_aushadhi BOOLEAN NOT NULL DEFAULT FALSE,
    is_nti_drug BOOLEAN NOT NULL DEFAULT FALSE,
    source TEXT NOT NULL CHECK (source IN ('ocr', 'manual', 'seed')),
    excipients JSONB NOT NULL DEFAULT '[]'::jsonb,           -- [{name, category, mg_per_unit, risk_tags}]
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Excipient Conflict Alerts
CREATE TABLE IF NOT EXISTS excipient_alerts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    prescription_id UUID REFERENCES prescriptions(id) ON DELETE SET NULL,
    severity TEXT NOT NULL CHECK (severity IN ('warning', 'critical')),
    conflict_type TEXT NOT NULL CHECK (conflict_type IN ('allergy', 'chronic_condition', 'polypharmacy_load', 'nti_excipient_shift')),
    excipient_name TEXT NOT NULL,
    brand_name TEXT NOT NULL,
    details TEXT NOT NULL,
    escalated_to_doctor BOOLEAN NOT NULL DEFAULT TRUE,
    resolved BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Doctor-Pre-Approved Deterministic Sliding-Scale Rules (1 active JSON ruleset per patient)
CREATE TABLE IF NOT EXISTS sliding_scale_rules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id UUID NOT NULL UNIQUE REFERENCES patients(id) ON DELETE CASCADE,
    approved_by_doctor TEXT NOT NULL,
    approved_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    rules_json JSONB NOT NULL
);

-- 5. Shared Vitals & Medication Stock Logs
CREATE TABLE IF NOT EXISTS vitals_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    logged_by_role TEXT NOT NULL CHECK (logged_by_role IN ('caregiver', 'nurse')),
    logged_by_name TEXT NOT NULL,
    systolic_bp INTEGER NOT NULL CHECK (systolic_bp BETWEEN 50 AND 300),
    diastolic_bp INTEGER NOT NULL CHECK (diastolic_bp BETWEEN 30 AND 200),
    fasting_glucose_mg_dl INTEGER NOT NULL CHECK (fasting_glucose_mg_dl BETWEEN 20 AND 700),
    spo2_percent INTEGER NOT NULL CHECK (spo2_percent BETWEEN 50 AND 100),
    med_stock_days_remaining INTEGER NOT NULL CHECK (med_stock_days_remaining >= 0),
    evaluation_status TEXT NOT NULL CHECK (evaluation_status IN ('normal', 'adjust_per_scale', 'danger_locked')),
    matched_rule_label TEXT NOT NULL,
    dosage_instruction TEXT NOT NULL,
    notes TEXT,
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Unified Multi-Day Care Timeline Events
CREATE TABLE IF NOT EXISTS care_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    event_type TEXT NOT NULL CHECK (event_type IN ('vitals', 'excipient_alert', 'dosage_lock', 'dosage_unlock', 'drift_review', 'refill_dispatch', 'shift_handoff', 'care_mode_change')),
    actor_role TEXT NOT NULL CHECK (actor_role IN ('caregiver', 'nurse', 'system', 'doctor')),
    title TEXT NOT NULL,
    summary TEXT NOT NULL,
    severity TEXT NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'warning', 'critical')),
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Nurse Shift Handoff Summaries (Nurse-Assisted Mode)
CREATE TABLE IF NOT EXISTS shift_handoffs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    outgoing_nurse_name TEXT NOT NULL,
    shift_label TEXT NOT NULL,                               -- e.g. "Morning Shift (08:00-16:00)"
    handoff_notes TEXT NOT NULL,
    pending_tasks JSONB NOT NULL DEFAULT '[]'::jsonb,
    snapshot_json JSONB NOT NULL DEFAULT '{}'::jsonb,        -- Auto-captured vitals/lock/alert/stock snapshot
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Verified Community Volunteers (Jan Aushadhi Kendra Refills)
CREATE TABLE IF NOT EXISTS volunteers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name TEXT NOT NULL,
    city TEXT NOT NULL,
    pincode TEXT NOT NULL,
    latitude DOUBLE PRECISION NOT NULL,
    longitude DOUBLE PRECISION NOT NULL,
    nearest_jan_aushadhi_kendra TEXT NOT NULL,
    telegram_chat_id TEXT NOT NULL,
    verified BOOLEAN NOT NULL DEFAULT TRUE,
    available BOOLEAN NOT NULL DEFAULT TRUE
);

-- 9. Refill Dispatches
CREATE TABLE IF NOT EXISTS refill_dispatches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    volunteer_id UUID NOT NULL REFERENCES volunteers(id),
    medications_requested JSONB NOT NULL DEFAULT '[]'::jsonb,
    stock_days_remaining INTEGER NOT NULL,
    distance_km NUMERIC(6,2) NOT NULL,
    kendra_name TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'dispatched' CHECK (status IN ('dispatched', 'acknowledged', 'completed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. Telegram Outbound Log & Local Offline Preview Store
CREATE TABLE IF NOT EXISTS telegram_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id UUID REFERENCES patients(id) ON DELETE CASCADE,
    recipient_role TEXT NOT NULL CHECK (recipient_role IN ('doctor', 'caregiver', 'volunteer')),
    recipient_name TEXT NOT NULL,
    chat_id TEXT NOT NULL,
    alert_type TEXT NOT NULL CHECK (alert_type IN ('excipient_conflict', 'danger_vitals_lock', 'drift_review', 'refill_dispatch')),
    message_text TEXT NOT NULL,
    delivery_status TEXT NOT NULL CHECK (delivery_status IN ('sent', 'simulated_offline', 'failed')),
    error_detail TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for fast timeline, vitals drift, and preview queries
CREATE INDEX IF NOT EXISTS idx_vitals_patient_time ON vitals_logs (patient_id, recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_care_events_patient_time ON care_events (patient_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_excipient_alerts_patient ON excipient_alerts (patient_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_telegram_messages_time ON telegram_messages (created_at DESC);
```

---

## 4. Core Deterministic Engine Specifications

### 4.1 Universal Excipient Cross-Check & Polypharmacy Engine (`excipient_service.py`)
1. **Input Resolution:**
   - If prescription image uploaded (`multipart/form-data`), `ocr_service.py` calls Gemini Vision to extract `[{brand_name, active_salt, strength, doses_per_day}]`.
   - If manual entry (`application/json`), accept `brand_name` (or `active_salt`) and `doses_per_day`.
   - Look up each entry in `backend/app/data/indian_excipients.json` (case-insensitive exact match on `brand_name`, fallback to `aliases` or `active_salt`).
2. **Conflict Checks (Deterministic):**
   - **Allergy Conflict (`critical`):** Any excipient `name` or `risk_tags` matches a patient `allergies` entry (case-insensitive substring match, e.g., `lactose`, `tartrazine`, `sulfites`).
   - **Chronic Condition Conflict (`warning` or `critical`):**
     - Patient has `diabetes_t2` AND excipient has `category == "sugar"` (e.g., `sucrose`, `glucose`, `lactose` high load, `sorbitol`).
     - Patient has `hypertension` AND excipient has `category == "sodium"` (e.g., `croscarmellose sodium`, `sodium starch glycolate`, `sodium lauryl sulfate`).
   - **NTI Excipient Shift (`warning`):** Drug has `is_nti_drug == true` (e.g., **Levothyroxine**) AND differs in brand/formulation from existing active prescription with the same `active_salt`.
   - **Cumulative Polypharmacy Load (`warning` or `critical`):** Sum `mg_per_unit * doses_per_day` across all active prescriptions + newly scanned drug:
     - Total daily excipient sodium > `patient.daily_sodium_limit_mg` (default `50 mg/day` excipient ceiling for salt-sensitive seniors) -> flag `polypharmacy_load`.
     - Total daily excipient hidden sugars > `250 mg/day` for diabetic patients -> flag `polypharmacy_load`.
     - Repeated allergen/binder/dye appearing in `>= 3` concurrent tablets -> flag `polypharmacy_load`.
3. **Escalation & Safety Rule:**
   - Every detected conflict creates an `excipient_alerts` record, logs a `care_events` entry, and dispatches a Telegram message to the patient's supervising doctor.
   - Response ALWAYS sets `autonomous_swap_recommended: false` and `clinical_notice: "Do not alter or substitute medications independently. Escalated to supervising doctor for review."`.

### 4.2 Deterministic Sliding-Scale JSON Engine (`sliding_scale_service.py`)
- Evaluates `(systolic_bp, diastolic_bp, fasting_glucose_mg_dl, spo2_percent)` against `sliding_scale_rules.rules_json` in strict priority order:
  1. **If `patient.dosage_locked == true`:** Return `evaluation_status: "danger_locked"`, preserve existing lock, instruct caregiver/nurse to await doctor unlock.
  2. **Check `danger_thresholds` first:**
     - `systolic_bp >= danger.max_systolic_bp` OR `systolic_bp <= danger.min_systolic_bp`
     - `diastolic_bp >= danger.max_diastolic_bp`
     - `fasting_glucose_mg_dl <= danger.min_fasting_glucose` OR `fasting_glucose_mg_dl >= danger.max_fasting_glucose`
     - `spo2_percent < danger.min_spo2_percent`
     - **On ANY match:** Immediately set `patients.dosage_locked = true`, persist `dosage_lock_reason`, log `dosage_lock` event, and dispatch **two** instant Telegram alerts (`doctor` and `caregiver`).
  3. **Check `glucose_bands` & `bp_bands` (ordered ranges):** Match the exact doctor-pre-approved band and return its deterministic `instruction` string and `label` (`normal` or `adjust_per_scale`).
- **Zero LLM calls** exist anywhere in this module.

### 4.3 10-Day Upward Vitals Drift Engine (`drift_service.py`)
- Pulls vitals logs for `patient_id` ordered chronologically (`recorded_at ASC`).
- Requires at least `10` readings (returns `status: "insufficient_data"` if `< 10`).
- Constructs feature matrix `X` of `[systolic_bp, diastolic_bp, fasting_glucose_mg_dl]` using the baseline window (earliest readings) + trailing 10-day window.
- Fits `sklearn.ensemble.IsolationForest(contamination=0.2, random_state=42)` on the patient's readings and inspects the trailing 3 readings for anomaly flags (`prediction == -1`).
- **Deterministic Upward-Direction Guard:** Computes linear regression slope (`numpy.polyfit`) across the trailing 10 days for `systolic_bp` and `fasting_glucose_mg_dl`.
  - `upward_drift_detected = True` ONLY IF:
    - At least one recent reading is flagged anomalous by `IsolationForest` (`-1`) **AND**
    - Either `systolic_bp_slope_per_day >= 1.5` (with latest systolic >= 140) OR `glucose_slope_per_day >= 3.0` (with latest fasting glucose >= 130).
- When `upward_drift_detected == True`, queues an asynchronous doctor review via Telegram (`alert_type: "drift_review"`) and appends a `care_events` entry without locking immediate dosages.

### 4.4 Nearest Verified Volunteer Matcher (`volunteer_service.py`)
- Queries `volunteers` where `verified = true AND available = true`.
- Computes Haversine great-circle distance in kilometers between `(patient.latitude, patient.longitude)` and each volunteer's `(latitude, longitude)`.
- Selects the minimum-distance volunteer, inserts into `refill_dispatches`, logs a `refill_dispatch` care event, and dispatches a Telegram alert to the volunteer with patient city/area (synthetic), requested medications, and the volunteer's `nearest_jan_aushadhi_kendra`.

---

## 5. Standard API Conventions (Frontend Handoff)

- **Base URL:** `http://localhost:8000/api/v1`
- **OpenAPI / Swagger UI:** `http://localhost:8000/docs`
- **CORS Policy (Local Dev):** `allow_origins=["*"]`, `allow_credentials=False`, `allow_methods=["*"]`, `allow_headers=["*"]`.
- **Content Types:** `application/json` for all endpoints except `POST /api/v1/patients/{patient_id}/excipients/analyze` when uploading an image (supports `multipart/form-data` via dedicated upload route `/analyze-image` AND JSON via `/analyze` to keep OpenAPI schemas clean and unambiguous!).
- **Uniform Error Schema:**
```json
{
  "detail": "Human-readable error message",
  "error_code": "PATIENT_NOT_FOUND"
}
```

---

## 6. Complete REST API Endpoint & JSON Payload Contracts

### 6.1 Health Check
- **`GET /api/v1/health`** -> `200 OK`
```json
{
  "status": "ok",
  "service": "cura-api",
  "supabase_connected": true,
  "telegram_mode": "simulated_offline"
}
```

### 6.2 Patients & Dual-Mode Care Plan Toggle

- **`GET /api/v1/patients`** -> `200 OK`
```json
{
  "patients": [
    {
      "id": "11111111-1111-1111-1111-111111111111",
      "full_name": "Ramesh Kulkarni",
      "age": 72,
      "city": "Pune",
      "pincode": "411004",
      "chronic_conditions": ["diabetes_t2", "hypertension", "hypothyroidism"],
      "allergies": ["tartrazine", "lactose"],
      "nurse_assisted_mode": true,
      "dosage_locked": false,
      "dosage_lock_reason": null,
      "doctor_name": "Dr. Ananya Deshmukh",
      "caregiver_name": "Priya Kulkarni",
      "daily_sodium_limit_mg": 50.0
    }
  ]
}
```

- **`GET /api/v1/patients/{patient_id}`** -> `200 OK` (Returns single patient object matching above schema, plus `active_prescription_count` and `unresolved_excipient_alerts`).

- **`PATCH /api/v1/patients/{patient_id}/care-mode`**
  - **Request JSON:**
```json
{
  "nurse_assisted_mode": false,
  "updated_by_role": "caregiver"
}
```
  - **Response `200 OK`:**
```json
{
  "patient_id": "11111111-1111-1111-1111-111111111111",
  "nurse_assisted_mode": false,
  "mode_label": "Caregiver-Led Mode",
  "updated_at": "2026-12-05T10:15:00Z"
}
```

### 6.3 Universal Excipient Tracking Engine

- **`GET /api/v1/excipients/catalog?q=telma`** -> `200 OK` (Autocomplete catalog from `indian_excipients.json`)
```json
{
  "items": [
    {
      "brand_name": "Telma 40",
      "active_salt": "Telmisartan",
      "strength": "40 mg",
      "is_jan_aushadhi": false,
      "is_nti_drug": false,
      "source_dataset": "OpenFDA/DailyMed-mapped",
      "excipients": [
        {
          "name": "Sodium Hydroxide",
          "category": "sodium",
          "mg_per_unit": 18.5,
          "risk_tags": ["hypertension_sodium"]
        },
        {
          "name": "Sorbitol",
          "category": "sugar",
          "mg_per_unit": 168.6,
          "risk_tags": ["diabetes_hidden_sugar"]
        }
      ]
    }
  ]
}
```

- **`POST /api/v1/patients/{patient_id}/excipients/analyze`** (Manual Drug Entry — JSON)
  - **Request JSON:**
```json
{
  "actor_role": "caregiver",
  "brand_name": "Jan Aushadhi Levothyroxine 50mcg",
  "active_salt": "Levothyroxine Sodium",
  "strength": "50 mcg",
  "doses_per_day": 1,
  "save_to_regimen": true
}
```
  - **Response `200 OK`:**
```json
{
  "patient_id": "11111111-1111-1111-1111-111111111111",
  "extraction_source": "manual",
  "ocr_used": false,
  "analyzed_medications": [
    {
      "prescription_id": "aaaa1111-2222-3333-4444-555555555555",
      "brand_name": "Jan Aushadhi Levothyroxine 50mcg",
      "active_salt": "Levothyroxine Sodium",
      "strength": "50 mcg",
      "doses_per_day": 1,
      "is_jan_aushadhi": true,
      "is_nti_drug": true,
      "matched_in_dataset": true,
      "excipients": [
        {
          "name": "Lactose Monohydrate",
          "category": "allergen",
          "mg_per_unit": 65.0,
          "risk_tags": ["lactose", "diabetes_hidden_sugar"]
        },
        {
          "name": "Croscarmellose Sodium",
          "category": "sodium",
          "mg_per_unit": 8.0,
          "risk_tags": ["hypertension_sodium"]
        }
      ]
    }
  ],
  "conflicts": [
    {
      "id": "bbbb1111-2222-3333-4444-555555555555",
      "severity": "critical",
      "conflict_type": "allergy",
      "excipient_name": "Lactose Monohydrate",
      "brand_name": "Jan Aushadhi Levothyroxine 50mcg",
      "details": "Matches patient documented allergy: lactose.",
      "escalated_to_doctor": true
    },
    {
      "id": "cccc1111-2222-3333-4444-555555555555",
      "severity": "warning",
      "conflict_type": "nti_excipient_shift",
      "excipient_name": "Lactose Monohydrate",
      "brand_name": "Jan Aushadhi Levothyroxine 50mcg",
      "details": "Narrow Therapeutic Index (NTI) formulation differs from current Levothyroxine brand; TSH monitoring required.",
      "escalated_to_doctor": true
    }
  ],
  "polypharmacy_load": {
    "total_active_medications": 4,
    "daily_excipient_sodium_mg": 54.5,
    "daily_sodium_limit_mg": 50.0,
    "sodium_limit_exceeded": true,
    "daily_excipient_sugar_mg": 233.6,
    "flagged_dyes": ["Tartrazine"],
    "flagged_allergens": ["Lactose Monohydrate"]
  },
  "doctor_escalation_sent": true,
  "telegram_message_id": "dddd1111-2222-3333-4444-555555555555",
  "autonomous_swap_recommended": false,
  "clinical_notice": "Do not alter or substitute medications independently. Conflict details have been escalated to Dr. Ananya Deshmukh via Telegram."
}
```

- **`POST /api/v1/patients/{patient_id}/excipients/analyze-image`** (Prescription Photo OCR — `multipart/form-data`)
  - **Form Fields:**
    - `file`: UploadFile (`image/jpeg`, `image/png`, `image/webp`)
    - `actor_role`: `"caregiver" | "nurse"`
    - `save_to_regimen`: `boolean` (default `true`)
  - **Response `200 OK`:** Identical JSON structure to `/excipients/analyze`, with `"extraction_source": "ocr"` and `"ocr_used": true`.

- **`GET /api/v1/patients/{patient_id}/excipients/profile`** -> `200 OK`
```json
{
  "patient_id": "11111111-1111-1111-1111-111111111111",
  "allergies": ["tartrazine", "lactose"],
  "chronic_conditions": ["diabetes_t2", "hypertension", "hypothyroidism"],
  "active_prescriptions": [],
  "polypharmacy_load": {
    "total_active_medications": 3,
    "daily_excipient_sodium_mg": 46.5,
    "daily_sodium_limit_mg": 50.0,
    "sodium_limit_exceeded": false,
    "daily_excipient_sugar_mg": 168.6,
    "flagged_dyes": [],
    "flagged_allergens": []
  },
  "unresolved_alerts": []
}
```

### 6.4 Shared Vitals Logger, Deterministic Sliding-Scale & Dosage Lock

- **`POST /api/v1/patients/{patient_id}/vitals`**
  - **Request JSON:**
```json
{
  "logged_by_role": "nurse",
  "logged_by_name": "Nurse Kavita Rao",
  "systolic_bp": 186,
  "diastolic_bp": 114,
  "fasting_glucose_mg_dl": 215,
  "spo2_percent": 96,
  "med_stock_days_remaining": 2,
  "notes": "Patient reported mild morning headache."
}
```
  - **Response `201 Created`:**
```json
{
  "vitals_log": {
    "id": "eeee1111-2222-3333-4444-555555555555",
    "patient_id": "11111111-1111-1111-1111-111111111111",
    "logged_by_role": "nurse",
    "logged_by_name": "Nurse Kavita Rao",
    "systolic_bp": 186,
    "diastolic_bp": 114,
    "fasting_glucose_mg_dl": 215,
    "spo2_percent": 96,
    "med_stock_days_remaining": 2,
    "evaluation_status": "danger_locked",
    "matched_rule_label": "HYPERTENSIVE_CRISIS_DANGER",
    "dosage_instruction": "DOSAGE LOCKED: Systolic BP >= 180 mmHg breached danger threshold. Hold unapproved changes and await Dr. Ananya Deshmukh.",
    "notes": "Patient reported mild morning headache.",
    "recorded_at": "2026-12-05T10:30:00Z"
  },
  "dosage_locked": true,
  "dosage_lock_reason": "Systolic BP 186 mmHg >= danger threshold 180 mmHg",
  "alerts_dispatched": [
    {
      "recipient_role": "doctor",
      "alert_type": "danger_vitals_lock",
      "telegram_message_id": "ffff1111-2222-3333-4444-555555555555"
    },
    {
      "recipient_role": "caregiver",
      "alert_type": "danger_vitals_lock",
      "telegram_message_id": "ffff2222-2222-3333-4444-555555555555"
    }
  ],
  "auto_refill_dispatch": {
    "triggered": true,
    "dispatch_id": "99991111-2222-3333-4444-555555555555",
    "volunteer_name": "Suresh Patil",
    "distance_km": 1.4,
    "kendra_name": "PMBJP Jan Aushadhi Kendra — Shivajinagar, Pune"
  }
}
```
  - **Note:** If `logged_by_role == "nurse"` while `patient.nurse_assisted_mode == false`, return `409 Conflict` (`error_code: "NURSE_MODE_DISABLED"`).

- **`GET /api/v1/patients/{patient_id}/vitals?days=14`** -> `200 OK`
```json
{
  "patient_id": "11111111-1111-1111-1111-111111111111",
  "dosage_locked": false,
  "dosage_lock_reason": null,
  "sliding_scale_rules": {
    "approved_by_doctor": "Dr. Ananya Deshmukh",
    "approved_at": "2026-11-20T09:00:00Z",
    "rules_json": {}
  },
  "logs": []
}
```

- **`PUT /api/v1/patients/{patient_id}/sliding-scale`** (Doctor Rule Update / Dosage Unlock)
  - **Request JSON:**
```json
{
  "approved_by_doctor": "Dr. Ananya Deshmukh",
  "unlock_dosage": true,
  "rules_json": {
    "danger_thresholds": {
      "max_systolic_bp": 180,
      "min_systolic_bp": 90,
      "max_diastolic_bp": 120,
      "min_fasting_glucose": 70,
      "max_fasting_glucose": 300,
      "min_spo2_percent": 92
    },
    "glucose_bands": [],
    "bp_bands": []
  }
}
```
  - **Response `200 OK`:** Returns updated `sliding_scale_rules` + `"dosage_locked": false`.

### 6.5 10-Day Upward Vitals Drift Detection (`IsolationForest`)

- **`POST /api/v1/patients/{patient_id}/drift/evaluate`**
  - **Request JSON:** `{}` (empty body or optional `{"window_days": 10}`)
  - **Response `200 OK`:**
```json
{
  "patient_id": "11111111-1111-1111-1111-111111111111",
  "status": "drift_detected",
  "readings_analyzed": 12,
  "upward_drift_detected": true,
  "metrics": {
    "systolic_bp_slope_per_day": 2.45,
    "fasting_glucose_slope_per_day": 4.18,
    "latest_systolic_bp": 158,
    "latest_fasting_glucose": 176,
    "anomaly_count_recent_3": 2
  },
  "async_doctor_review_queued": true,
  "telegram_message_id": "77771111-2222-3333-4444-555555555555",
  "summary": "10-day upward drift detected in systolic BP (+2.45 mmHg/day) and fasting glucose (+4.18 mg/dL/day). Asynchronous review queued for Dr. Ananya Deshmukh via Telegram."
}
```

### 6.6 Multi-Day Care Timeline & Nurse Shift Handoff

- **`GET /api/v1/patients/{patient_id}/timeline?days=14`** -> `200 OK`
```json
{
  "patient_id": "11111111-1111-1111-1111-111111111111",
  "days": 14,
  "events": [
    {
      "id": "88881111-2222-3333-4444-555555555555",
      "event_type": "excipient_alert",
      "actor_role": "caregiver",
      "title": "Critical Excipient Conflict: Lactose Monohydrate",
      "summary": "Detected in Jan Aushadhi Levothyroxine 50mcg. Escalated to Dr. Ananya Deshmukh.",
      "severity": "critical",
      "metadata": {},
      "created_at": "2026-12-05T10:20:00Z"
    }
  ]
}
```

- **`GET /api/v1/patients/{patient_id}/handoff`** -> `200 OK` (Returns `409 Conflict` if `nurse_assisted_mode == false`)
```json
{
  "patient_id": "11111111-1111-1111-1111-111111111111",
  "nurse_assisted_mode": true,
  "auto_summary": {
    "dosage_locked": false,
    "latest_vitals": {
      "systolic_bp": 158,
      "diastolic_bp": 94,
      "fasting_glucose_mg_dl": 176,
      "spo2_percent": 97,
      "med_stock_days_remaining": 2,
      "recorded_at": "2026-12-05T07:30:00Z"
    },
    "unresolved_excipient_alerts_count": 1,
    "active_refill_dispatches_count": 1
  },
  "recent_handoffs": [
    {
      "id": "66661111-2222-3333-4444-555555555555",
      "outgoing_nurse_name": "Nurse Kavita Rao",
      "shift_label": "Morning Shift (08:00-16:00)",
      "handoff_notes": "Morning Metformin and Telma 40 administered after breakfast. Monitor evening BP.",
      "pending_tasks": ["Verify evening BP reading before dinner", "Receive Jan Aushadhi refill from volunteer"],
      "created_at": "2026-12-04T16:00:00Z"
    }
  ]
}
```

- **`POST /api/v1/patients/{patient_id}/handoff`** (Submit Shift Handoff — requires `nurse_assisted_mode == true`)
  - **Request JSON:**
```json
{
  "outgoing_nurse_name": "Nurse Kavita Rao",
  "shift_label": "Morning Shift (08:00-16:00)",
  "handoff_notes": "Patient hydrated well; awaiting doctor feedback on lactose excipient alert.",
  "pending_tasks": ["Recheck fasting glucose at 07:00"]
}
```
  - **Response `201 Created`:** Returns saved handoff record with auto-captured `snapshot_json`.

### 6.7 Jan Aushadhi Volunteer Refill Dispatch

- **`POST /api/v1/patients/{patient_id}/refills/dispatch`**
  - **Request JSON:**
```json
{
  "medications_requested": ["Telmisartan 40 mg", "Metformin 500 mg SR"],
  "stock_days_remaining": 2
}
```
  - **Response `201 Created`:**
```json
{
  "dispatch_id": "99991111-2222-3333-4444-555555555555",
  "patient_id": "11111111-1111-1111-1111-111111111111",
  "volunteer": {
    "id": "55551111-2222-3333-4444-555555555555",
    "full_name": "Suresh Patil",
    "pincode": "411005",
    "nearest_jan_aushadhi_kendra": "PMBJP Jan Aushadhi Kendra — Shivajinagar, Pune",
    "verified": true
  },
  "distance_km": 1.4,
  "medications_requested": ["Telmisartan 40 mg", "Metformin 500 mg SR"],
  "status": "dispatched",
  "telegram_message_id": "aaaa9999-2222-3333-4444-555555555555"
}
```

- **`GET /api/v1/patients/{patient_id}/refills`** -> `200 OK` (List of refill dispatches for the patient).

### 6.8 Local Telegram Message Preview (Offline Demo Fallback)

- **`GET /api/v1/telegram/preview?patient_id=&recipient_role=&limit=30`** -> `200 OK`
```json
{
  "telegram_mode": "simulated_offline",
  "total": 2,
  "messages": [
    {
      "id": "dddd1111-2222-3333-4444-555555555555",
      "patient_id": "11111111-1111-1111-1111-111111111111",
      "recipient_role": "doctor",
      "recipient_name": "Dr. Ananya Deshmukh",
      "chat_id": "SYNTH_DOC_001",
      "alert_type": "excipient_conflict",
      "message_text": "[CURA ESCALATION] Patient: Ramesh Kulkarni (72)\nDrug: Jan Aushadhi Levothyroxine 50mcg\nCRITICAL ALLERGY CONFLICT: Lactose Monohydrate\nAction: Doctor review required. No autonomous swap suggested.",
      "delivery_status": "simulated_offline",
      "error_detail": null,
      "created_at": "2026-12-05T10:20:00Z"
    }
  ]
}
```

- **`DELETE /api/v1/telegram/preview`** -> `200 OK` (`{"cleared": true}`) — convenient demo reset button for offline presentations.
