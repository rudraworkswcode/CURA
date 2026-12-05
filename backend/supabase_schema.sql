-- CURA Supabase PostgreSQL Schema & Synthetic Seed Script (Zero Real PII)
-- Run directly in Supabase SQL Editor. Idempotent via IF NOT EXISTS / ON CONFLICT DO NOTHING.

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
    chronic_conditions JSONB NOT NULL DEFAULT '[]'::jsonb,
    allergies JSONB NOT NULL DEFAULT '[]'::jsonb,
    nurse_assisted_mode BOOLEAN NOT NULL DEFAULT FALSE,
    dosage_locked BOOLEAN NOT NULL DEFAULT FALSE,
    dosage_lock_reason TEXT,
    dosage_locked_at TIMESTAMPTZ,
    doctor_name TEXT NOT NULL,
    doctor_telegram_chat_id TEXT NOT NULL,
    caregiver_name TEXT NOT NULL,
    caregiver_telegram_chat_id TEXT NOT NULL,
    daily_sodium_limit_mg NUMERIC(8,2) NOT NULL DEFAULT 50.00,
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
    excipients JSONB NOT NULL DEFAULT '[]'::jsonb,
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

-- 4. Doctor-Pre-Approved Deterministic Sliding-Scale Rules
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

-- 7. Nurse Shift Handoff Summaries
CREATE TABLE IF NOT EXISTS shift_handoffs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    outgoing_nurse_name TEXT NOT NULL,
    shift_label TEXT NOT NULL,
    handoff_notes TEXT NOT NULL,
    pending_tasks JSONB NOT NULL DEFAULT '[]'::jsonb,
    snapshot_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Verified Community Volunteers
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

-- Indexes
CREATE INDEX IF NOT EXISTS idx_vitals_patient_time ON vitals_logs (patient_id, recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_care_events_patient_time ON care_events (patient_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_excipient_alerts_patient ON excipient_alerts (patient_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_telegram_messages_time ON telegram_messages (created_at DESC);

-- ============================================================================
-- SYNTHETIC SEED DATA (Matches docs/Sample Data.md — Zero Real PII)
-- ============================================================================

INSERT INTO patients (
    id, full_name, age, city, pincode, latitude, longitude,
    chronic_conditions, allergies, nurse_assisted_mode, dosage_locked,
    doctor_name, doctor_telegram_chat_id, caregiver_name, caregiver_telegram_chat_id,
    daily_sodium_limit_mg
) VALUES
(
    '11111111-1111-1111-1111-111111111111',
    'Ramesh Kulkarni', 72, 'Pune', '411004', 18.5204, 73.8567,
    '["diabetes_t2", "hypertension", "hypothyroidism"]'::jsonb,
    '["tartrazine", "lactose"]'::jsonb,
    TRUE, FALSE,
    'Dr. Ananya Deshmukh', 'SYNTH_DOC_001', 'Priya Kulkarni', 'SYNTH_CG_001',
    50.00
),
(
    '22222222-2222-2222-2222-222222222222',
    'Meenakshi Iyer', 68, 'Bengaluru', '560011', 12.9279, 77.5833,
    '["diabetes_t2", "hypertension"]'::jsonb,
    '["sulfites"]'::jsonb,
    FALSE, FALSE,
    'Dr. Karthik Subramanian', 'SYNTH_DOC_002', 'Arvind Iyer', 'SYNTH_CG_002',
    50.00
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO sliding_scale_rules (patient_id, approved_by_doctor, rules_json) VALUES
(
    '11111111-1111-1111-1111-111111111111',
    'Dr. Ananya Deshmukh',
    '{
      "danger_thresholds": {
        "max_systolic_bp": 180,
        "min_systolic_bp": 90,
        "max_diastolic_bp": 120,
        "min_fasting_glucose": 70,
        "max_fasting_glucose": 300,
        "min_spo2_percent": 92
      },
      "glucose_bands": [
        {"label": "GLUCOSE_NORMAL_MAINTENANCE", "min_mg_dl": 71, "max_mg_dl": 140, "status": "normal", "instruction": "Continue baseline Metformin 500 mg SR per doctor schedule."},
        {"label": "GLUCOSE_MODERATE_ELEVATION", "min_mg_dl": 141, "max_mg_dl": 200, "status": "adjust_per_scale", "instruction": "Continue scheduled Metformin 500 mg SR; enforce low-GI breakfast and recheck post-prandial glucose in 2 hours per Dr. pre-approved plan."},
        {"label": "GLUCOSE_HIGH_SCALE_ALERT", "min_mg_dl": 201, "max_mg_dl": 299, "status": "adjust_per_scale", "instruction": "Administer doctor-pre-approved evening corrective hydration & meal protocol; notify doctor if next reading remains >200 mg/dL."}
      ],
      "bp_bands": [
        {"label": "BP_CONTROLLED", "max_systolic": 139, "max_diastolic": 89, "status": "normal", "instruction": "Continue baseline Telmisartan 40 mg morning dose."},
        {"label": "BP_ELEVATED_WATCH", "max_systolic": 179, "max_diastolic": 119, "status": "adjust_per_scale", "instruction": "Administer scheduled Telmisartan 40 mg, rest seated 15 minutes, and recheck BP in 1 hour per Dr. pre-approved plan."}
      ]
    }'::jsonb
),
(
    '22222222-2222-2222-2222-222222222222',
    'Dr. Karthik Subramanian',
    '{
      "danger_thresholds": {
        "max_systolic_bp": 180,
        "min_systolic_bp": 90,
        "max_diastolic_bp": 120,
        "min_fasting_glucose": 70,
        "max_fasting_glucose": 300,
        "min_spo2_percent": 92
      },
      "glucose_bands": [
        {"label": "GLUCOSE_NORMAL_MAINTENANCE", "min_mg_dl": 71, "max_mg_dl": 140, "status": "normal", "instruction": "Continue baseline Metformin 500 mg SR per doctor schedule."},
        {"label": "GLUCOSE_MODERATE_ELEVATION", "min_mg_dl": 141, "max_mg_dl": 200, "status": "adjust_per_scale", "instruction": "Continue scheduled Metformin 500 mg SR; enforce low-GI breakfast and recheck post-prandial glucose in 2 hours per Dr. pre-approved plan."},
        {"label": "GLUCOSE_HIGH_SCALE_ALERT", "min_mg_dl": 201, "max_mg_dl": 299, "status": "adjust_per_scale", "instruction": "Administer doctor-pre-approved evening corrective hydration & meal protocol; notify doctor if next reading remains >200 mg/dL."}
      ],
      "bp_bands": [
        {"label": "BP_CONTROLLED", "max_systolic": 139, "max_diastolic": 89, "status": "normal", "instruction": "Continue baseline Telmisartan 40 mg morning dose."},
        {"label": "BP_ELEVATED_WATCH", "max_systolic": 179, "max_diastolic": 119, "status": "adjust_per_scale", "instruction": "Administer scheduled Telmisartan 40 mg, rest seated 15 minutes, and recheck BP in 1 hour per Dr. pre-approved plan."}
      ]
    }'::jsonb
)
ON CONFLICT (patient_id) DO NOTHING;

INSERT INTO prescriptions (
    id, patient_id, brand_name, active_salt, strength, doses_per_day,
    is_jan_aushadhi, is_nti_drug, source, excipients
) VALUES
(
    '33331111-1111-1111-1111-111111111111',
    '11111111-1111-1111-1111-111111111111',
    'Telma 40', 'Telmisartan', '40 mg', 1, FALSE, FALSE, 'seed',
    '[{"name":"Sodium Hydroxide","category":"sodium","mg_per_unit":18.5,"risk_tags":["hypertension_sodium"]},{"name":"Sorbitol","category":"sugar","mg_per_unit":168.6,"risk_tags":["diabetes_hidden_sugar"]},{"name":"Povidone K25","category":"binder","mg_per_unit":12.0,"risk_tags":[]},{"name":"Meglumine","category":"binder","mg_per_unit":12.0,"risk_tags":[]},{"name":"Magnesium Stearate","category":"binder","mg_per_unit":4.0,"risk_tags":[]}]'::jsonb
),
(
    '33332222-2222-2222-2222-222222222222',
    '11111111-1111-1111-1111-111111111111',
    'Glycomet 500 SR', 'Metformin Hydrochloride', '500 mg SR', 2, FALSE, FALSE, 'seed',
    '[{"name":"Hypromellose (HPMC SR Polymer)","category":"binder","mg_per_unit":110.0,"risk_tags":["sr_release_polymer"]},{"name":"Sodium Carboxymethylcellulose","category":"sodium","mg_per_unit":14.0,"risk_tags":["hypertension_sodium"]},{"name":"Magnesium Stearate","category":"binder","mg_per_unit":5.0,"risk_tags":[]}]'::jsonb
),
(
    '33333333-3333-3333-3333-333333333333',
    '11111111-1111-1111-1111-111111111111',
    'Thyronorm 50mcg', 'Levothyroxine Sodium', '50 mcg', 1, FALSE, TRUE, 'seed',
    '[{"name":"Microcrystalline Cellulose","category":"binder","mg_per_unit":60.0,"risk_tags":[]},{"name":"Mannitol","category":"sugar","mg_per_unit":20.0,"risk_tags":["diabetes_hidden_sugar"]},{"name":"Croscarmellose Sodium","category":"sodium","mg_per_unit":6.0,"risk_tags":["hypertension_sodium"]}]'::jsonb
),
(
    '33334444-4444-4444-4444-444444444444',
    '22222222-2222-2222-2222-222222222222',
    'Telma 40', 'Telmisartan', '40 mg', 1, FALSE, FALSE, 'seed',
    '[{"name":"Sodium Hydroxide","category":"sodium","mg_per_unit":18.5,"risk_tags":["hypertension_sodium"]},{"name":"Sorbitol","category":"sugar","mg_per_unit":168.6,"risk_tags":["diabetes_hidden_sugar"]},{"name":"Povidone K25","category":"binder","mg_per_unit":12.0,"risk_tags":[]}]'::jsonb
),
(
    '33335555-5555-5555-5555-555555555555',
    '22222222-2222-2222-2222-222222222222',
    'Glycomet 500 SR', 'Metformin Hydrochloride', '500 mg SR', 1, FALSE, FALSE, 'seed',
    '[{"name":"Hypromellose (HPMC SR Polymer)","category":"binder","mg_per_unit":110.0,"risk_tags":["sr_release_polymer"]},{"name":"Sodium Carboxymethylcellulose","category":"sodium","mg_per_unit":14.0,"risk_tags":["hypertension_sodium"]}]'::jsonb
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO volunteers (
    id, full_name, city, pincode, latitude, longitude,
    nearest_jan_aushadhi_kendra, telegram_chat_id, verified, available
) VALUES
(
    '55551111-1111-1111-1111-111111111111',
    'Suresh Patil', 'Pune', '411005', 18.5308, 73.8475,
    'PMBJP Jan Aushadhi Kendra — Shivajinagar, Pune', 'SYNTH_VOL_001', TRUE, TRUE
),
(
    '55552222-2222-2222-2222-222222222222',
    'Neha Joshi', 'Pune', '411038', 18.5074, 73.8077,
    'PMBJP Jan Aushadhi Kendra — Kothrud, Pune', 'SYNTH_VOL_002', TRUE, TRUE
),
(
    '55553333-3333-3333-3333-333333333333',
    'Vikram Rao (Unverified Test Record)', 'Pune', '411004', 18.5205, 73.8568,
    'PMBJP Jan Aushadhi Kendra — Deccan, Pune', 'SYNTH_VOL_UNVERIFIED', FALSE, TRUE
),
(
    '55554444-4444-4444-4444-444444444444',
    'Deepak Shetty', 'Bengaluru', '560011', 12.9304, 77.5838,
    'PMBJP Jan Aushadhi Kendra — Jayanagar 4th Block, Bengaluru', 'SYNTH_VOL_003', TRUE, TRUE
)
ON CONFLICT (id) DO NOTHING;

-- 12-day upward drift vitals seed for Ramesh Kulkarni
INSERT INTO vitals_logs (
    id, patient_id, logged_by_role, logged_by_name,
    systolic_bp, diastolic_bp, fasting_glucose_mg_dl, spo2_percent,
    med_stock_days_remaining, evaluation_status, matched_rule_label, dosage_instruction, recorded_at
) VALUES
('44440001-1111-1111-1111-111111111111','11111111-1111-1111-1111-111111111111','caregiver','Priya Kulkarni',128,80,118,98,14,'normal','BP_CONTROLLED / GLUCOSE_NORMAL_MAINTENANCE','Continue baseline Telmisartan 40 mg and Metformin 500 mg SR.', NOW() - INTERVAL '11 days'),
('44440002-1111-1111-1111-111111111111','11111111-1111-1111-1111-111111111111','nurse','Nurse Kavita Rao',130,82,121,98,13,'normal','BP_CONTROLLED / GLUCOSE_NORMAL_MAINTENANCE','Continue baseline Telmisartan 40 mg and Metformin 500 mg SR.', NOW() - INTERVAL '10 days'),
('44440003-1111-1111-1111-111111111111','11111111-1111-1111-1111-111111111111','caregiver','Priya Kulkarni',129,81,120,97,12,'normal','BP_CONTROLLED / GLUCOSE_NORMAL_MAINTENANCE','Continue baseline Telmisartan 40 mg and Metformin 500 mg SR.', NOW() - INTERVAL '9 days'),
('44440004-1111-1111-1111-111111111111','11111111-1111-1111-1111-111111111111','nurse','Nurse Kavita Rao',131,82,124,98,11,'normal','BP_CONTROLLED / GLUCOSE_NORMAL_MAINTENANCE','Continue baseline Telmisartan 40 mg and Metformin 500 mg SR.', NOW() - INTERVAL '8 days'),
('44440005-1111-1111-1111-111111111111','11111111-1111-1111-1111-111111111111','caregiver','Priya Kulkarni',133,84,126,97,10,'normal','BP_CONTROLLED / GLUCOSE_NORMAL_MAINTENANCE','Continue baseline Telmisartan 40 mg and Metformin 500 mg SR.', NOW() - INTERVAL '7 days'),
('44440006-1111-1111-1111-111111111111','11111111-1111-1111-1111-111111111111','nurse','Nurse Kavita Rao',135,85,131,97,9,'normal','BP_CONTROLLED / GLUCOSE_NORMAL_MAINTENANCE','Continue baseline Telmisartan 40 mg and Metformin 500 mg SR.', NOW() - INTERVAL '6 days'),
('44440007-1111-1111-1111-111111111111','11111111-1111-1111-1111-111111111111','caregiver','Priya Kulkarni',138,86,136,97,8,'normal','BP_CONTROLLED / GLUCOSE_NORMAL_MAINTENANCE','Continue baseline Telmisartan 40 mg and Metformin 500 mg SR.', NOW() - INTERVAL '5 days'),
('44440008-1111-1111-1111-111111111111','11111111-1111-1111-1111-111111111111','nurse','Nurse Kavita Rao',141,88,143,97,7,'adjust_per_scale','BP_ELEVATED_WATCH / GLUCOSE_MODERATE_ELEVATION','Rest 15 min & recheck BP; enforce low-GI breakfast.', NOW() - INTERVAL '4 days'),
('44440009-1111-1111-1111-111111111111','11111111-1111-1111-1111-111111111111','caregiver','Priya Kulkarni',145,89,150,96,6,'adjust_per_scale','BP_ELEVATED_WATCH / GLUCOSE_MODERATE_ELEVATION','Rest 15 min & recheck BP; enforce low-GI breakfast.', NOW() - INTERVAL '3 days'),
('44440010-1111-1111-1111-111111111111','11111111-1111-1111-1111-111111111111','nurse','Nurse Kavita Rao',150,91,159,96,5,'adjust_per_scale','BP_ELEVATED_WATCH / GLUCOSE_MODERATE_ELEVATION','Rest 15 min & recheck BP; enforce low-GI breakfast.', NOW() - INTERVAL '2 days'),
('44440011-1111-1111-1111-111111111111','11111111-1111-1111-1111-111111111111','caregiver','Priya Kulkarni',154,92,168,96,4,'adjust_per_scale','BP_ELEVATED_WATCH / GLUCOSE_MODERATE_ELEVATION','Rest 15 min & recheck BP; enforce low-GI breakfast.', NOW() - INTERVAL '1 day'),
('44440012-1111-1111-1111-111111111111','11111111-1111-1111-1111-111111111111','nurse','Nurse Kavita Rao',158,94,176,97,3,'adjust_per_scale','BP_ELEVATED_WATCH / GLUCOSE_MODERATE_ELEVATION','Rest 15 min & recheck BP; enforce low-GI breakfast.', NOW())
ON CONFLICT (id) DO NOTHING;

-- 10-day stable vitals seed for Meenakshi Iyer
INSERT INTO vitals_logs (
    id, patient_id, logged_by_role, logged_by_name,
    systolic_bp, diastolic_bp, fasting_glucose_mg_dl, spo2_percent,
    med_stock_days_remaining, evaluation_status, matched_rule_label, dosage_instruction, recorded_at
) VALUES
('44441001-2222-2222-2222-222222222222','22222222-2222-2222-2222-222222222222','caregiver','Arvind Iyer',126,79,110,98,15,'normal','BP_CONTROLLED / GLUCOSE_NORMAL_MAINTENANCE','Continue baseline doses.', NOW() - INTERVAL '9 days'),
('44441002-2222-2222-2222-222222222222','22222222-2222-2222-2222-222222222222','caregiver','Arvind Iyer',124,78,108,98,14,'normal','BP_CONTROLLED / GLUCOSE_NORMAL_MAINTENANCE','Continue baseline doses.', NOW() - INTERVAL '8 days'),
('44441003-2222-2222-2222-222222222222','22222222-2222-2222-2222-222222222222','caregiver','Arvind Iyer',128,80,112,99,13,'normal','BP_CONTROLLED / GLUCOSE_NORMAL_MAINTENANCE','Continue baseline doses.', NOW() - INTERVAL '7 days'),
('44441004-2222-2222-2222-222222222222','22222222-2222-2222-2222-222222222222','caregiver','Arvind Iyer',125,78,111,98,12,'normal','BP_CONTROLLED / GLUCOSE_NORMAL_MAINTENANCE','Continue baseline doses.', NOW() - INTERVAL '6 days'),
('44441005-2222-2222-2222-222222222222','22222222-2222-2222-2222-222222222222','caregiver','Arvind Iyer',127,79,114,98,11,'normal','BP_CONTROLLED / GLUCOSE_NORMAL_MAINTENANCE','Continue baseline doses.', NOW() - INTERVAL '5 days'),
('44441006-2222-2222-2222-222222222222','22222222-2222-2222-2222-222222222222','caregiver','Arvind Iyer',126,80,109,98,10,'normal','BP_CONTROLLED / GLUCOSE_NORMAL_MAINTENANCE','Continue baseline doses.', NOW() - INTERVAL '4 days'),
('44441007-2222-2222-2222-222222222222','22222222-2222-2222-2222-222222222222','caregiver','Arvind Iyer',125,79,110,99,9,'normal','BP_CONTROLLED / GLUCOSE_NORMAL_MAINTENANCE','Continue baseline doses.', NOW() - INTERVAL '3 days'),
('44441008-2222-2222-2222-222222222222','22222222-2222-2222-2222-222222222222','caregiver','Arvind Iyer',126,78,112,98,8,'normal','BP_CONTROLLED / GLUCOSE_NORMAL_MAINTENANCE','Continue baseline doses.', NOW() - INTERVAL '2 days'),
('44441009-2222-2222-2222-222222222222','22222222-2222-2222-2222-222222222222','caregiver','Arvind Iyer',124,78,109,98,7,'normal','BP_CONTROLLED / GLUCOSE_NORMAL_MAINTENANCE','Continue baseline doses.', NOW() - INTERVAL '1 day'),
('44441010-2222-2222-2222-222222222222','22222222-2222-2222-2222-222222222222','caregiver','Arvind Iyer',125,79,110,98,6,'normal','BP_CONTROLLED / GLUCOSE_NORMAL_MAINTENANCE','Continue baseline doses.', NOW())
ON CONFLICT (id) DO NOTHING;

INSERT INTO shift_handoffs (
    id, patient_id, outgoing_nurse_name, shift_label, handoff_notes, pending_tasks
) VALUES
(
    '66661111-1111-1111-1111-111111111111',
    '11111111-1111-1111-1111-111111111111',
    'Nurse Kavita Rao',
    'Morning Shift (08:00-16:00)',
    'Administered Thyronorm 50mcg empty stomach at 07:00 and Telma 40 + Glycomet 500 SR after breakfast. Stock down to 3 days.',
    '["Verify evening BP before dinner", "Coordinate Jan Aushadhi volunteer refill drop-off"]'::jsonb
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO care_events (
    id, patient_id, event_type, actor_role, title, summary, severity
) VALUES
(
    '77770001-1111-1111-1111-111111111111',
    '11111111-1111-1111-1111-111111111111',
    'shift_handoff', 'nurse',
    'Morning Shift Handoff Logged',
    'Nurse Kavita Rao logged morning doses and flagged 3-day remaining stock.',
    'info'
)
ON CONFLICT (id) DO NOTHING;
