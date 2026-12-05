from __future__ import annotations

from datetime import datetime
from typing import Any, Literal
from pydantic import BaseModel, Field


ActorRole = Literal["caregiver", "nurse"]
EventActorRole = Literal["caregiver", "nurse", "system", "doctor"]
Severity = Literal["info", "warning", "critical"]
ConflictSeverity = Literal["warning", "critical"]
ConflictType = Literal["allergy", "chronic_condition", "polypharmacy_load", "nti_excipient_shift"]
EvaluationStatus = Literal["normal", "adjust_per_scale", "danger_locked"]
RecipientRole = Literal["doctor", "caregiver", "volunteer"]
AlertType = Literal[
    "excipient_conflict",
    "danger_vitals_lock",
    "drift_review",
    "refill_dispatch",
    "nurse_assignment",
    "live_sync",
]
DeliveryStatus = Literal["sent", "simulated_offline", "failed"]
NurseHireStatus = Literal["pending", "confirmed", "declined", "cancelled"]


class ErrorResponse(BaseModel):
    detail: str
    error_code: str


class HealthResponse(BaseModel):
    status: Literal["ok"] = "ok"
    service: str = "cura-api"
    supabase_connected: bool
    telegram_mode: Literal["live", "simulated_offline"]


# --- Patients & Care Mode ---

class PatientSummary(BaseModel):
    id: str
    full_name: str
    age: int
    city: str
    pincode: str
    chronic_conditions: list[str]
    allergies: list[str]
    nurse_assisted_mode: bool
    dosage_locked: bool
    dosage_lock_reason: str | None = None
    doctor_name: str
    caregiver_name: str
    daily_sodium_limit_mg: float


class PatientDetail(PatientSummary):
    active_prescription_count: int
    unresolved_excipient_alerts: int


class PatientListResponse(BaseModel):
    patients: list[PatientSummary]


class PatientCreateRequest(BaseModel):
    full_name: str = Field(min_length=1)
    age: int = Field(ge=1, le=129)
    city: str = Field(min_length=1)
    pincode: str = Field(min_length=4, max_length=10)
    chronic_conditions: list[str] = Field(default_factory=list)
    allergies: list[str] = Field(default_factory=list)
    nurse_assisted_mode: bool = False
    doctor_name: str = Field(min_length=1)
    caregiver_name: str = Field(min_length=1)
    daily_sodium_limit_mg: float = Field(default=50.0, gt=0)
    doctor_telegram_chat_id: str = "SYNTH_DOC_CUSTOM"
    caregiver_telegram_chat_id: str = "SYNTH_CG_CUSTOM"


class CareModeUpdateRequest(BaseModel):
    nurse_assisted_mode: bool
    updated_by_role: ActorRole = "caregiver"


class CareModeUpdateResponse(BaseModel):
    patient_id: str
    nurse_assisted_mode: bool
    mode_label: Literal["Caregiver-Led Mode", "Nurse-Assisted Mode"]
    updated_at: datetime


# --- Universal Excipient Engine ---

class ExcipientItem(BaseModel):
    name: str
    category: Literal["binder", "sugar", "sodium", "dye", "allergen"]
    mg_per_unit: float = Field(ge=0)
    risk_tags: list[str] = Field(default_factory=list)


class CatalogMedication(BaseModel):
    brand_name: str
    aliases: list[str] = Field(default_factory=list)
    active_salt: str
    strength: str
    is_jan_aushadhi: bool
    is_nti_drug: bool
    source_dataset: str = "OpenFDA/DailyMed-mapped"
    excipients: list[ExcipientItem]


class CatalogResponse(BaseModel):
    items: list[CatalogMedication]


class ExcipientManualAnalyzeRequest(BaseModel):
    actor_role: ActorRole = "caregiver"
    brand_name: str = Field(min_length=1)
    active_salt: str | None = None
    strength: str | None = None
    doses_per_day: int = Field(default=1, ge=1, le=12)
    save_to_regimen: bool = True


class AnalyzedMedication(BaseModel):
    prescription_id: str | None = None
    brand_name: str
    active_salt: str
    strength: str
    doses_per_day: int
    is_jan_aushadhi: bool
    is_nti_drug: bool
    matched_in_dataset: bool
    excipients: list[ExcipientItem]


class ExcipientConflict(BaseModel):
    id: str
    severity: ConflictSeverity
    conflict_type: ConflictType
    excipient_name: str
    brand_name: str
    details: str
    escalated_to_doctor: bool = True


class PolypharmacyLoad(BaseModel):
    total_active_medications: int
    daily_excipient_sodium_mg: float
    daily_sodium_limit_mg: float
    sodium_limit_exceeded: bool
    daily_excipient_sugar_mg: float
    flagged_dyes: list[str]
    flagged_allergens: list[str]


class ExcipientAnalyzeResponse(BaseModel):
    patient_id: str
    extraction_source: Literal["manual", "ocr"]
    ocr_used: bool
    ocr_mock_fallback_used: bool = False
    analyzed_medications: list[AnalyzedMedication]
    conflicts: list[ExcipientConflict]
    polypharmacy_load: PolypharmacyLoad
    doctor_escalation_sent: bool
    telegram_message_id: str | None = None
    autonomous_swap_recommended: Literal[False] = False
    clinical_notice: str


class PrescriptionRecord(BaseModel):
    id: str
    patient_id: str
    brand_name: str
    active_salt: str
    strength: str
    doses_per_day: int
    is_jan_aushadhi: bool
    is_nti_drug: bool
    source: Literal["ocr", "manual", "seed"]
    excipients: list[ExcipientItem]
    active: bool = True
    created_at: datetime


class ExcipientProfileResponse(BaseModel):
    patient_id: str
    allergies: list[str]
    chronic_conditions: list[str]
    active_prescriptions: list[PrescriptionRecord]
    polypharmacy_load: PolypharmacyLoad
    unresolved_alerts: list[ExcipientConflict]


# --- Sliding-Scale Rules & Vitals ---

class DangerThresholds(BaseModel):
    max_systolic_bp: int = 180
    min_systolic_bp: int = 90
    max_diastolic_bp: int = 120
    min_fasting_glucose: int = 70
    max_fasting_glucose: int = 300
    min_spo2_percent: int = 92


class GlucoseBand(BaseModel):
    label: str
    min_mg_dl: int
    max_mg_dl: int
    status: Literal["normal", "adjust_per_scale"]
    instruction: str


class BpBand(BaseModel):
    label: str
    max_systolic: int
    max_diastolic: int
    status: Literal["normal", "adjust_per_scale"]
    instruction: str


class SlidingScaleRulesJson(BaseModel):
    danger_thresholds: DangerThresholds
    glucose_bands: list[GlucoseBand]
    bp_bands: list[BpBand]


class SlidingScaleRuleSet(BaseModel):
    approved_by_doctor: str
    approved_at: datetime
    rules_json: SlidingScaleRulesJson


class SlidingScaleUpdateRequest(BaseModel):
    approved_by_doctor: str = Field(min_length=2)
    unlock_dosage: bool = False
    rules_json: SlidingScaleRulesJson


class SlidingScaleUpdateResponse(BaseModel):
    patient_id: str
    dosage_locked: bool
    sliding_scale_rules: SlidingScaleRuleSet


class VitalsLogCreateRequest(BaseModel):
    logged_by_role: ActorRole
    logged_by_name: str = Field(min_length=1)
    systolic_bp: int = Field(ge=50, le=300)
    diastolic_bp: int = Field(ge=30, le=200)
    fasting_glucose_mg_dl: int = Field(ge=20, le=700)
    spo2_percent: int = Field(ge=50, le=100)
    med_stock_days_remaining: int = Field(ge=0, le=365)
    notes: str | None = None


class VitalsLogRecord(BaseModel):
    id: str
    patient_id: str
    logged_by_role: ActorRole
    logged_by_name: str
    systolic_bp: int
    diastolic_bp: int
    fasting_glucose_mg_dl: int
    spo2_percent: int
    med_stock_days_remaining: int
    evaluation_status: EvaluationStatus
    matched_rule_label: str
    dosage_instruction: str
    notes: str | None = None
    recorded_at: datetime


class DispatchedAlertRef(BaseModel):
    recipient_role: RecipientRole
    alert_type: AlertType
    telegram_message_id: str


class AutoRefillDispatchSummary(BaseModel):
    triggered: bool
    dispatch_id: str | None = None
    volunteer_name: str | None = None
    distance_km: float | None = None
    kendra_name: str | None = None


class VitalsLogCreateResponse(BaseModel):
    vitals_log: VitalsLogRecord
    dosage_locked: bool
    dosage_lock_reason: str | None = None
    alerts_dispatched: list[DispatchedAlertRef]
    auto_refill_dispatch: AutoRefillDispatchSummary


class VitalsHistoryResponse(BaseModel):
    patient_id: str
    dosage_locked: bool
    dosage_lock_reason: str | None = None
    sliding_scale_rules: SlidingScaleRuleSet
    logs: list[VitalsLogRecord]


# --- 10-Day Upward Vitals Drift (IsolationForest) ---

class DriftEvaluateRequest(BaseModel):
    window_days: int = Field(default=10, ge=10, le=30)


class DriftMetrics(BaseModel):
    systolic_bp_slope_per_day: float
    fasting_glucose_slope_per_day: float
    latest_systolic_bp: int
    latest_fasting_glucose: int
    anomaly_count_recent_3: int


class DriftEvaluateResponse(BaseModel):
    patient_id: str
    status: Literal["drift_detected", "stable", "insufficient_data"]
    readings_analyzed: int
    upward_drift_detected: bool
    metrics: DriftMetrics | None = None
    async_doctor_review_queued: bool
    telegram_message_id: str | None = None
    summary: str


# --- Timeline & Nurse Shift Handoff ---

class CareEventRecord(BaseModel):
    id: str
    event_type: Literal[
        "vitals",
        "excipient_alert",
        "dosage_lock",
        "dosage_unlock",
        "drift_review",
        "refill_dispatch",
        "shift_handoff",
        "care_mode_change",
        "nurse_hiring",
    ]
    actor_role: EventActorRole
    title: str
    summary: str
    severity: Severity
    metadata: dict[str, Any] = Field(default_factory=dict)
    created_at: datetime


class CareTimelineResponse(BaseModel):
    patient_id: str
    days: int
    events: list[CareEventRecord]


class HandoffLatestVitals(BaseModel):
    systolic_bp: int
    diastolic_bp: int
    fasting_glucose_mg_dl: int
    spo2_percent: int
    med_stock_days_remaining: int
    recorded_at: datetime


class HandoffAutoSummary(BaseModel):
    dosage_locked: bool
    dosage_lock_reason: str | None = None
    latest_vitals: HandoffLatestVitals | None = None
    unresolved_excipient_alerts_count: int
    active_refill_dispatches_count: int


class ShiftHandoffCreateRequest(BaseModel):
    outgoing_nurse_name: str = Field(min_length=2)
    shift_label: str = Field(min_length=2)
    handoff_notes: str = Field(min_length=2)
    pending_tasks: list[str] = Field(default_factory=list)


class ShiftHandoffRecord(BaseModel):
    id: str
    outgoing_nurse_name: str
    shift_label: str
    handoff_notes: str
    pending_tasks: list[str]
    snapshot_json: dict[str, Any] = Field(default_factory=dict)
    created_at: datetime


class ShiftHandoffResponse(BaseModel):
    patient_id: str
    nurse_assisted_mode: bool
    auto_summary: HandoffAutoSummary
    recent_handoffs: list[ShiftHandoffRecord]


# --- Jan Aushadhi Volunteer Refills ---

class VolunteerInfo(BaseModel):
    id: str
    full_name: str
    pincode: str
    nearest_jan_aushadhi_kendra: str
    verified: bool


class RefillDispatchRequest(BaseModel):
    medications_requested: list[str] = Field(min_length=1)
    stock_days_remaining: int = Field(ge=0, le=30)


class RefillDispatchResponse(BaseModel):
    dispatch_id: str
    patient_id: str
    volunteer: VolunteerInfo
    distance_km: float
    medications_requested: list[str]
    stock_days_remaining: int
    status: Literal["dispatched", "acknowledged", "completed"]
    telegram_message_id: str
    created_at: datetime


class RefillListResponse(BaseModel):
    patient_id: str
    dispatches: list[RefillDispatchResponse]


# --- Local Telegram Preview Fallback ---

class TelegramMessageRecord(BaseModel):
    id: str
    patient_id: str | None = None
    recipient_role: RecipientRole
    recipient_name: str
    chat_id: str
    alert_type: AlertType
    message_text: str
    delivery_status: DeliveryStatus
    error_detail: str | None = None
    created_at: datetime


class TelegramPreviewResponse(BaseModel):
    telegram_mode: Literal["live", "simulated_offline"]
    total: int
    messages: list[TelegramMessageRecord]


class TelegramClearResponse(BaseModel):
    cleared: bool


# --- Bengaluru Nurse Hiring Platform ---

class NurseOption(BaseModel):
    id: str
    name: str
    credentials: str
    experience_years: int
    specialty: str


class NurseClinic(BaseModel):
    id: str
    name: str
    category: str
    rating: float
    review_count: int
    city: str = "Bengaluru"
    localities: list[str]
    languages: list[str]
    specializations: list[str]
    shift_types: list[str]
    visiting_rate_inr: int
    live_in_rate_inr: int
    verified_badges: list[str]
    nurses: list[NurseOption]


class NurseClinicListResponse(BaseModel):
    clinics: list[NurseClinic]


class TreatingDoctorContact(BaseModel):
    name: str = Field(min_length=1)
    specialty: str = Field(min_length=1)
    phone: str = Field(min_length=4)


class NurseHireRequestCreate(BaseModel):
    patient_id: str = Field(min_length=1)
    clinic_id: str = Field(min_length=1)
    nurse_id: str = Field(min_length=1)
    caregiver_name: str = Field(min_length=1)
    specialization: str = Field(min_length=1)
    shift_type: Literal["Scheduled Visiting Nurse", "24/7 Live-In Nurse"]
    locality: str = Field(min_length=1)
    start_date: str = Field(min_length=4)
    care_notes: str = ""
    treating_doctors: list[TreatingDoctorContact] = Field(default_factory=list)


class NurseHireRequestAction(BaseModel):
    status: Literal["confirmed", "declined", "cancelled"]
    actor_role: Literal["nurse", "caregiver"] = "nurse"
    responder_name: str | None = None
    response_note: str | None = None


class NurseHireRequestRecord(BaseModel):
    id: str
    patient_id: str
    patient_name: str
    patient_city: str
    patient_conditions: list[str]
    patient_allergies: list[str]
    caregiver_name: str
    clinic_id: str
    clinic_name: str
    clinic_category: str
    nurse_id: str
    nurse_name: str
    nurse_credentials: str
    specialization: str
    shift_type: str
    locality: str
    rate_inr: int
    rate_unit: Literal["visit", "day"]
    start_date: str
    care_notes: str
    treating_doctors: list[TreatingDoctorContact] = Field(default_factory=list)
    status: NurseHireStatus
    response_note: str | None = None
    responded_by: str | None = None
    responded_at: datetime | None = None
    created_at: datetime


class NurseHireRequestListResponse(BaseModel):
    requests: list[NurseHireRequestRecord]


# --- Nursing Home & Visiting Nurse Marketplace ---

BookingStatus = Literal["confirmed", "cancelled"]


class MarketplaceNurseInfo(BaseModel):
    id: str
    nursing_home_id: str
    full_name: str
    qualification: str
    experience_years: int
    languages: list[str]
    specialties: list[str]
    shift_options: list[str]
    rate_per_shift_inr: int
    visit_rate_inr: int
    rating: float
    verified: bool = True
    available_today: bool = True


class NursingHomeListing(BaseModel):
    id: str
    name: str
    city: str
    locality: str
    pincode: str
    distance_km: float
    accreditation: str
    rating: float
    review_count: int
    established_year: int
    response_sla: str
    specialties: list[str]
    highlights: list[str]
    starting_rate_inr: int
    supports_live_in: bool
    nurses: list[MarketplaceNurseInfo]


class NursingHomeListResponse(BaseModel):
    nursing_homes: list[NursingHomeListing]


class NurseBookingCreateRequest(BaseModel):
    nursing_home_id: str = Field(min_length=1)
    nurse_id: str = Field(min_length=1)
    caregiver_name: str = Field(min_length=1)
    shift_type: str = Field(min_length=2)
    start_date: str = Field(min_length=4)
    duration_days: int = Field(default=7, ge=1, le=90)
    notes: str | None = None
    enable_nurse_assisted_mode: bool = True


class NurseBookingRecord(BaseModel):
    id: str
    patient_id: str
    nursing_home_id: str
    nursing_home_name: str
    nursing_home_locality: str
    nurse_id: str
    nurse_name: str
    nurse_qualification: str
    caregiver_name: str
    shift_type: str
    start_date: str
    duration_days: int
    estimated_total_inr: int
    notes: str | None = None
    status: BookingStatus
    nurse_assisted_mode_enabled: bool
    created_at: datetime


class NurseBookingListResponse(BaseModel):
    patient_id: str
    bookings: list[NurseBookingRecord]


# --- CURA AI Assistant Chatbot ---

class AssistantChatTurn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=4000)


class AssistantChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=2000)
    history: list[AssistantChatTurn] = Field(default_factory=list, max_length=12)
    user_role: Literal["visitor", "patient", "caregiver", "nurse"] = "visitor"
    patient_id: str | None = None
    current_page: str | None = None


class AssistantChatResponse(BaseModel):
    reply: str
    model_used: str
    patient_context_loaded: bool = False


class AssistantStatusResponse(BaseModel):
    configured: bool
    model: str
