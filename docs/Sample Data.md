# CURA — Synthetic Sample Data & Seed Fixtures

> **Privacy Guarantee:** Every patient, caregiver, doctor, nurse, volunteer, address, coordinate, and Telegram chat ID in this document is **100% synthetic**. Zero real Personally Identifiable Information (PII) is used anywhere in CURA.
> **Seed Scope:** Use these exact records to seed Supabase PostgreSQL (`backend/supabase_schema.sql`), populate `backend/app/data/indian_excipients.json`, and drive `pytest` and frontend mock development.

---

## 1. Synthetic Patient Profiles

```json
[
  {
    "id": "11111111-1111-1111-1111-111111111111",
    "full_name": "Ramesh Kulkarni",
    "age": 72,
    "city": "Pune",
    "pincode": "411004",
    "latitude": 18.5204,
    "longitude": 73.8567,
    "chronic_conditions": ["diabetes_t2", "hypertension", "hypothyroidism"],
    "allergies": ["tartrazine", "lactose"],
    "nurse_assisted_mode": true,
    "dosage_locked": false,
    "dosage_lock_reason": null,
    "doctor_name": "Dr. Ananya Deshmukh",
    "doctor_telegram_chat_id": "SYNTH_DOC_001",
    "caregiver_name": "Priya Kulkarni",
    "caregiver_telegram_chat_id": "SYNTH_CG_001",
    "daily_sodium_limit_mg": 50.0
  },
  {
    "id": "22222222-2222-2222-2222-222222222222",
    "full_name": "Meenakshi Iyer",
    "age": 68,
    "city": "Bengaluru",
    "pincode": "560011",
    "latitude": 12.9279,
    "longitude": 77.5833,
    "chronic_conditions": ["diabetes_t2", "hypertension"],
    "allergies": ["sulfites"],
    "nurse_assisted_mode": false,
    "dosage_locked": false,
    "dosage_lock_reason": null,
    "doctor_name": "Dr. Karthik Subramanian",
    "doctor_telegram_chat_id": "SYNTH_DOC_002",
    "caregiver_name": "Arvind Iyer",
    "caregiver_telegram_chat_id": "SYNTH_CG_002",
    "daily_sodium_limit_mg": 50.0
  }
]
```

---

## 2. Seeded Indian Brand-to-Excipient JSON Dataset (`backend/app/data/indian_excipients.json`)

Seeded from OpenFDA/DailyMed inactive ingredient reference profiles mapped to representative Indian commercial and Jan Aushadhi formulations for **Telmisartan**, **Metformin**, **Levothyroxine**, and common co-prescribed chronic medications to demonstrate cumulative polypharmacy load.

```json
[
  {
    "brand_name": "Telma 40",
    "aliases": ["Telma-40", "Telma 40mg"],
    "active_salt": "Telmisartan",
    "strength": "40 mg",
    "is_jan_aushadhi": false,
    "is_nti_drug": false,
    "source_dataset": "OpenFDA/DailyMed-mapped",
    "excipients": [
      { "name": "Sodium Hydroxide", "category": "sodium", "mg_per_unit": 18.5, "risk_tags": ["hypertension_sodium"] },
      { "name": "Sorbitol", "category": "sugar", "mg_per_unit": 168.6, "risk_tags": ["diabetes_hidden_sugar"] },
      { "name": "Povidone K25", "category": "binder", "mg_per_unit": 12.0, "risk_tags": [] },
      { "name": "Meglumine", "category": "binder", "mg_per_unit": 12.0, "risk_tags": [] },
      { "name": "Magnesium Stearate", "category": "binder", "mg_per_unit": 4.0, "risk_tags": [] }
    ]
  },
  {
    "brand_name": "Telmikind 40",
    "aliases": ["Telmikind-40", "Telmikind 40mg"],
    "active_salt": "Telmisartan",
    "strength": "40 mg",
    "is_jan_aushadhi": false,
    "is_nti_drug": false,
    "source_dataset": "OpenFDA/DailyMed-mapped",
    "excipients": [
      { "name": "Croscarmellose Sodium", "category": "sodium", "mg_per_unit": 22.0, "risk_tags": ["hypertension_sodium"] },
      { "name": "Mannitol", "category": "sugar", "mg_per_unit": 140.0, "risk_tags": ["diabetes_hidden_sugar"] },
      { "name": "Tartrazine (FD&C Yellow 5)", "category": "dye", "mg_per_unit": 0.4, "risk_tags": ["tartrazine", "azo_dye"] },
      { "name": "Microcrystalline Cellulose", "category": "binder", "mg_per_unit": 45.0, "risk_tags": [] }
    ]
  },
  {
    "brand_name": "Jan Aushadhi Telmisartan 40",
    "aliases": ["PMBJP Telmisartan 40", "Telmisartan 40 Jan Aushadhi"],
    "active_salt": "Telmisartan",
    "strength": "40 mg",
    "is_jan_aushadhi": true,
    "is_nti_drug": false,
    "source_dataset": "OpenFDA/DailyMed-mapped",
    "excipients": [
      { "name": "Sodium Starch Glycolate", "category": "sodium", "mg_per_unit": 24.0, "risk_tags": ["hypertension_sodium"] },
      { "name": "Lactose Monohydrate", "category": "allergen", "mg_per_unit": 85.0, "risk_tags": ["lactose", "diabetes_hidden_sugar"] },
      { "name": "Povidone", "category": "binder", "mg_per_unit": 10.0, "risk_tags": [] }
    ]
  },
  {
    "brand_name": "Glycomet 500 SR",
    "aliases": ["Glycomet SR 500", "Glycomet-500 SR"],
    "active_salt": "Metformin Hydrochloride",
    "strength": "500 mg SR",
    "is_jan_aushadhi": false,
    "is_nti_drug": false,
    "source_dataset": "OpenFDA/DailyMed-mapped",
    "excipients": [
      { "name": "Hypromellose (HPMC SR Polymer)", "category": "binder", "mg_per_unit": 110.0, "risk_tags": ["sr_release_polymer"] },
      { "name": "Sodium Carboxymethylcellulose", "category": "sodium", "mg_per_unit": 14.0, "risk_tags": ["hypertension_sodium"] },
      { "name": "Magnesium Stearate", "category": "binder", "mg_per_unit": 5.0, "risk_tags": [] }
    ]
  },
  {
    "brand_name": "Jan Aushadhi Metformin 500 SR",
    "aliases": ["PMBJP Metformin 500 SR", "Metformin 500 SR Jan Aushadhi"],
    "active_salt": "Metformin Hydrochloride",
    "strength": "500 mg SR",
    "is_jan_aushadhi": true,
    "is_nti_drug": false,
    "source_dataset": "OpenFDA/DailyMed-mapped",
    "excipients": [
      { "name": "Hypromellose (HPMC SR Polymer)", "category": "binder", "mg_per_unit": 105.0, "risk_tags": ["sr_release_polymer"] },
      { "name": "Sodium Lauryl Sulfate", "category": "sodium", "mg_per_unit": 16.0, "risk_tags": ["hypertension_sodium"] },
      { "name": "Sucrose Coating", "category": "sugar", "mg_per_unit": 95.0, "risk_tags": ["diabetes_hidden_sugar"] }
    ]
  },
  {
    "brand_name": "Thyronorm 50mcg",
    "aliases": ["Thyronorm 50", "Thyronorm 50 mcg"],
    "active_salt": "Levothyroxine Sodium",
    "strength": "50 mcg",
    "is_jan_aushadhi": false,
    "is_nti_drug": true,
    "source_dataset": "OpenFDA/DailyMed-mapped",
    "excipients": [
      { "name": "Microcrystalline Cellulose", "category": "binder", "mg_per_unit": 60.0, "risk_tags": [] },
      { "name": "Mannitol", "category": "sugar", "mg_per_unit": 20.0, "risk_tags": ["diabetes_hidden_sugar"] },
      { "name": "Croscarmellose Sodium", "category": "sodium", "mg_per_unit": 6.0, "risk_tags": ["hypertension_sodium"] }
    ]
  },
  {
    "brand_name": "Eltroxin 50mcg",
    "aliases": ["Eltroxin 50", "Eltroxin 50 mcg"],
    "active_salt": "Levothyroxine Sodium",
    "strength": "50 mcg",
    "is_jan_aushadhi": false,
    "is_nti_drug": true,
    "source_dataset": "OpenFDA/DailyMed-mapped",
    "excipients": [
      { "name": "Sodium Citrate", "category": "sodium", "mg_per_unit": 10.0, "risk_tags": ["hypertension_sodium"] },
      { "name": "Acacia Gum", "category": "binder", "mg_per_unit": 15.0, "risk_tags": [] },
      { "name": "Lactose Anhydrous", "category": "allergen", "mg_per_unit": 55.0, "risk_tags": ["lactose", "diabetes_hidden_sugar"] }
    ]
  },
  {
    "brand_name": "Jan Aushadhi Levothyroxine 50mcg",
    "aliases": ["PMBJP Levothyroxine 50mcg", "Levothyroxine 50mcg Jan Aushadhi"],
    "active_salt": "Levothyroxine Sodium",
    "strength": "50 mcg",
    "is_jan_aushadhi": true,
    "is_nti_drug": true,
    "source_dataset": "OpenFDA/DailyMed-mapped",
    "excipients": [
      { "name": "Lactose Monohydrate", "category": "allergen", "mg_per_unit": 65.0, "risk_tags": ["lactose", "diabetes_hidden_sugar"] },
      { "name": "Croscarmellose Sodium", "category": "sodium", "mg_per_unit": 8.0, "risk_tags": ["hypertension_sodium"] },
      { "name": "Maize Starch", "category": "binder", "mg_per_unit": 22.0, "risk_tags": [] }
    ]
  },
  {
    "brand_name": "Amlong 5",
    "aliases": ["Amlong 5mg", "Amlodipine 5mg"],
    "active_salt": "Amlodipine Besylate",
    "strength": "5 mg",
    "is_jan_aushadhi": false,
    "is_nti_drug": false,
    "source_dataset": "OpenFDA/DailyMed-mapped",
    "excipients": [
      { "name": "Sodium Starch Glycolate", "category": "sodium", "mg_per_unit": 11.0, "risk_tags": ["hypertension_sodium"] },
      { "name": "Calcium Hydrogen Phosphate", "category": "binder", "mg_per_unit": 40.0, "risk_tags": [] }
    ]
  },
  {
    "brand_name": "Amaryl 1",
    "aliases": ["Amaryl 1mg", "Glimepiride 1mg"],
    "active_salt": "Glimepiride",
    "strength": "1 mg",
    "is_jan_aushadhi": false,
    "is_nti_drug": false,
    "source_dataset": "OpenFDA/DailyMed-mapped",
    "excipients": [
      { "name": "Lactose Monohydrate", "category": "allergen", "mg_per_unit": 137.0, "risk_tags": ["lactose", "diabetes_hidden_sugar"] },
      { "name": "Sodium Starch Glycolate", "category": "sodium", "mg_per_unit": 9.0, "risk_tags": ["hypertension_sodium"] },
      { "name": "Sodium Metabisulfite", "category": "allergen", "mg_per_unit": 0.5, "risk_tags": ["sulfites"] },
      { "name": "Sunset Yellow FCF", "category": "dye", "mg_per_unit": 0.3, "risk_tags": ["azo_dye"] }
    ]
  }
]
```

### Initial Active Seed Regimens
- **Ramesh Kulkarni (`11111111-...`):**
  1. `Telma 40` (1/day) — 18.5 mg sodium, 168.6 mg sorbitol
  2. `Glycomet 500 SR` (2/day) — 28.0 mg sodium
  3. `Thyronorm 50mcg` (1/day) — 6.0 mg sodium, 20.0 mg mannitol *(Baseline safe against his `lactose` + `tartrazine` allergies; total daily excipient sodium = 52.5 mg -> demonstrates polypharmacy sodium ceiling alert when inspected or when adding a 4th drug!)*
- **Meenakshi Iyer (`22222222-...`):**
  1. `Telma 40` (1/day)
  2. `Glycomet 500 SR` (1/day) *(Baseline daily excipient sodium = 32.5 mg — safely under 50 mg ceiling; adding `Amaryl 1` triggers her `sulfites` allergy conflict.)*

---

## 3. Doctor-Pre-Approved Deterministic Sliding-Scale JSON Rules

```json
{
  "danger_thresholds": {
    "max_systolic_bp": 180,
    "min_systolic_bp": 90,
    "max_diastolic_bp": 120,
    "min_fasting_glucose": 70,
    "max_fasting_glucose": 300,
    "min_spo2_percent": 92
  },
  "glucose_bands": [
    {
      "label": "GLUCOSE_NORMAL_MAINTENANCE",
      "min_mg_dl": 71,
      "max_mg_dl": 140,
      "status": "normal",
      "instruction": "Continue baseline Metformin 500 mg SR per doctor schedule."
    },
    {
      "label": "GLUCOSE_MODERATE_ELEVATION",
      "min_mg_dl": 141,
      "max_mg_dl": 200,
      "status": "adjust_per_scale",
      "instruction": "Continue scheduled Metformin 500 mg SR; enforce low-GI breakfast and recheck post-prandial glucose in 2 hours per Dr. pre-approved plan."
    },
    {
      "label": "GLUCOSE_HIGH_SCALE_ALERT",
      "min_mg_dl": 201,
      "max_mg_dl": 299,
      "status": "adjust_per_scale",
      "instruction": "Administer doctor-pre-approved evening corrective hydration & meal protocol; notify doctor if next reading remains >200 mg/dL."
    }
  ],
  "bp_bands": [
    {
      "label": "BP_CONTROLLED",
      "max_systolic": 139,
      "max_diastolic": 89,
      "status": "normal",
      "instruction": "Continue baseline Telmisartan 40 mg morning dose."
    },
    {
      "label": "BP_ELEVATED_WATCH",
      "max_systolic": 179,
      "max_diastolic": 119,
      "status": "adjust_per_scale",
      "instruction": "Administer scheduled Telmisartan 40 mg, rest seated 15 minutes, and recheck BP in 1 hour per Dr. pre-approved plan."
    }
  ]
}
```

---

## 4. 12-Day Synthetic Vitals Series (Upward Drift Test Fixture — Ramesh Kulkarni)

Designed so Scikit-learn `IsolationForest` + upward slope verification cleanly triggers `upward_drift_detected: true` (`systolic_bp` rises from `128 -> 158`, `fasting_glucose` rises from `118 -> 176`, without hitting the `>= 180` / `>= 300` acute danger lock):

| Day Offset | Actor Role | Systolic BP | Diastolic BP | Fasting Glucose (mg/dL) | SpO2 (%) | Med Stock (Days) |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| `-11d` | `caregiver` | 128 | 80 | 118 | 98 | 14 |
| `-10d` | `nurse` | 130 | 82 | 121 | 98 | 13 |
| `-9d` | `caregiver` | 129 | 81 | 120 | 97 | 12 |
| `-8d` | `nurse` | 131 | 82 | 124 | 98 | 11 |
| `-7d` | `caregiver` | 133 | 84 | 126 | 97 | 10 |
| `-6d` | `nurse` | 135 | 85 | 131 | 97 | 9 |
| `-5d` | `caregiver` | 138 | 86 | 136 | 97 | 8 |
| `-4d` | `nurse` | 141 | 88 | 143 | 97 | 7 |
| `-3d` | `caregiver` | 145 | 89 | 150 | 96 | 6 |
| `-2d` | `nurse` | 150 | 91 | 159 | 96 | 5 |
| `-1d` | `caregiver` | 154 | 92 | 168 | 96 | 4 |
| `0d` (Today) | `nurse` | 158 | 94 | 176 | 97 | 3 |

*(For Meenakshi Iyer, seed 10 stable readings oscillating between BP `124/78`–`128/80` and fasting glucose `108`–`114` to verify `upward_drift_detected: false`.)*

---

## 5. Seeded Verified Community Volunteers (Jan Aushadhi Kendra Refills)

```json
[
  {
    "id": "55551111-1111-1111-1111-111111111111",
    "full_name": "Suresh Patil",
    "city": "Pune",
    "pincode": "411005",
    "latitude": 18.5308,
    "longitude": 73.8475,
    "nearest_jan_aushadhi_kendra": "PMBJP Jan Aushadhi Kendra — Shivajinagar, Pune",
    "telegram_chat_id": "SYNTH_VOL_001",
    "verified": true,
    "available": true
  },
  {
    "id": "55552222-2222-2222-2222-222222222222",
    "full_name": "Neha Joshi",
    "city": "Pune",
    "pincode": "411038",
    "latitude": 18.5074,
    "longitude": 73.8077,
    "nearest_jan_aushadhi_kendra": "PMBJP Jan Aushadhi Kendra — Kothrud, Pune",
    "telegram_chat_id": "SYNTH_VOL_002",
    "verified": true,
    "available": true
  },
  {
    "id": "55553333-3333-3333-3333-333333333333",
    "full_name": "Vikram Rao (Unverified Test Record)",
    "city": "Pune",
    "pincode": "411004",
    "latitude": 18.5205,
    "longitude": 73.8568,
    "nearest_jan_aushadhi_kendra": "PMBJP Jan Aushadhi Kendra — Deccan, Pune",
    "telegram_chat_id": "SYNTH_VOL_UNVERIFIED",
    "verified": false,
    "available": true
  },
  {
    "id": "55554444-4444-4444-4444-444444444444",
    "full_name": "Deepak Shetty",
    "city": "Bengaluru",
    "pincode": "560011",
    "latitude": 12.9304,
    "longitude": 77.5838,
    "nearest_jan_aushadhi_kendra": "PMBJP Jan Aushadhi Kendra — Jayanagar 4th Block, Bengaluru",
    "telegram_chat_id": "SYNTH_VOL_003",
    "verified": true,
    "available": true
  }
]
```

*(Note: `Vikram Rao` is intentionally closest to Ramesh Kulkarni at ~0.01 km but has `verified: false` to test and prove AC-11 never dispatches unverified volunteers; `Suresh Patil` at ~1.5 km must be selected instead.)*

---

## 6. Seeded Shift Handoff & Mock OCR / Telegram Fixtures

### Seeded Nurse Shift Handoff (Ramesh Kulkarni)
```json
{
  "id": "66661111-1111-1111-1111-111111111111",
  "patient_id": "11111111-1111-1111-1111-111111111111",
  "outgoing_nurse_name": "Nurse Kavita Rao",
  "shift_label": "Morning Shift (08:00-16:00)",
  "handoff_notes": "Administered Thyronorm 50mcg empty stomach at 07:00 and Telma 40 + Glycomet 500 SR after breakfast. Stock down to 3 days.",
  "pending_tasks": [
    "Verify evening BP before dinner",
    "Coordinate Jan Aushadhi volunteer refill drop-off"
  ]
}
```

### Offline OCR Fallback Sample Output (`OCR_MOCK_FALLBACK=true` when `GEMINI_API_KEY` is blank)
```json
[
  {
    "brand_name": "Telmikind 40",
    "active_salt": "Telmisartan",
    "strength": "40 mg",
    "doses_per_day": 1
  },
  {
    "brand_name": "Jan Aushadhi Levothyroxine 50mcg",
    "active_salt": "Levothyroxine Sodium",
    "strength": "50 mcg",
    "doses_per_day": 1
  }
]
```

### Sample Offline Telegram Preview Payload
```json
{
  "recipient_role": "doctor",
  "recipient_name": "Dr. Ananya Deshmukh",
  "chat_id": "SYNTH_DOC_001",
  "alert_type": "excipient_conflict",
  "message_text": "[CURA EXCIPIENT ESCALATION]\nPatient: Ramesh Kulkarni (72, Pune)\nMedication: Jan Aushadhi Levothyroxine 50mcg\nCRITICAL ALLERGY: Lactose Monohydrate (matches documented allergy: lactose)\nWARNING NTI SHIFT: Formulation differs from current Thyronorm 50mcg\nPolypharmacy Daily Excipient Sodium: 54.5 mg (limit: 50.0 mg)\nAction Required: Physician review requested. CURA has NOT recommended any drug swap.",
  "delivery_status": "simulated_offline"
}
```
