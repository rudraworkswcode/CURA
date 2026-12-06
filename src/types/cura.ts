export type ActorRole = "caregiver" | "nurse";
export type AppUserRole = "caregiver" | "nurse";
export type EventActorRole = "caregiver" | "nurse" | "system" | "doctor";
export type Severity = "info" | "warning" | "critical";
export type ConflictSeverity = "warning" | "critical";
export type ConflictType =
  | "allergy"
  | "chronic_condition"
  | "polypharmacy_load"
  | "nti_excipient_shift";
export type EvaluationStatus = "normal" | "adjust_per_scale" | "danger_locked";
export type RecipientRole = "doctor" | "caregiver" | "volunteer";
export type AlertType =
  | "excipient_conflict"
  | "danger_vitals_lock"
  | "drift_review"
  | "refill_dispatch"
  | "nurse_assignment"
  | "live_sync";
export type DeliveryStatus = "sent" | "simulated_offline" | "failed";
export type NurseHireStatus = "pending" | "confirmed" | "declined" | "cancelled";
export type ExcipientCategory = "binder" | "sugar" | "sodium" | "dye" | "allergen";

export interface HealthResponse {
  status: "ok";
  service: string;
  supabase_connected: boolean;
  telegram_mode: "live" | "simulated_offline";
}

export interface PatientSummary {
  id: string;
  full_name: string;
  age: number;
  city: string;
  pincode: string;
  chronic_conditions: string[];
  allergies: string[];
  nurse_assisted_mode: boolean;
  dosage_locked: boolean;
  dosage_lock_reason?: string | null;
  doctor_name: string;
  caregiver_name: string;
  daily_sodium_limit_mg: number;
}

export interface PatientDetail extends PatientSummary {
  active_prescription_count: number;
  unresolved_excipient_alerts: number;
}

export interface PatientListResponse {
  patients: PatientSummary[];
}

export interface PatientCreateRequest {
  full_name: string;
  age: number;
  city: string;
  pincode: string;
  chronic_conditions: string[];
  allergies: string[];
  nurse_assisted_mode: boolean;
  doctor_name: string;
  caregiver_name: string;
  daily_sodium_limit_mg: number;
  doctor_telegram_chat_id?: string;
  caregiver_telegram_chat_id?: string;
}

export interface CareModeUpdateResponse {
  patient_id: string;
  nurse_assisted_mode: boolean;
  mode_label: "Caregiver-Led Mode" | "Nurse-Assisted Mode";
  updated_at: string;
}

export interface ExcipientItem {
  name: string;
  category: ExcipientCategory;
  mg_per_unit: number;
  risk_tags: string[];
}

export interface CatalogMedication {
  brand_name: string;
  aliases: string[];
  active_salt: string;
  strength: string;
  dosage_form?: string;
  is_jan_aushadhi: boolean;
  is_nti_drug: boolean;
  source_dataset?: string;
  excipients: ExcipientItem[];
}

export interface CatalogResponse {
  items: CatalogMedication[];
}

export interface ExcipientManualAnalyzeRequest {
  actor_role: ActorRole;
  brand_name: string;
  active_salt?: string | null;
  strength?: string | null;
  doses_per_day: number;
  save_to_regimen: boolean;
}

export interface AnalyzedMedication {
  prescription_id?: string | null;
  brand_name: string;
  active_salt: string;
  strength: string;
  doses_per_day: number;
  is_jan_aushadhi: boolean;
  is_nti_drug: boolean;
  matched_in_dataset: boolean;
  excipients: ExcipientItem[];
}

export interface ExcipientConflict {
  id: string;
  severity: ConflictSeverity;
  conflict_type: ConflictType;
  excipient_name: string;
  brand_name: string;
  details: string;
  escalated_to_doctor: boolean;
}

export interface PolypharmacyLoad {
  total_active_medications: number;
  daily_excipient_sodium_mg: number;
  daily_sodium_limit_mg: number;
  sodium_limit_exceeded: boolean;
  daily_excipient_sugar_mg: number;
  flagged_dyes: string[];
  flagged_allergens: string[];
}

export interface ExcipientAnalyzeResponse {
  patient_id: string;
  extraction_source: "manual" | "ocr";
  ocr_used: boolean;
  ocr_mock_fallback_used: boolean;
  analyzed_medications: AnalyzedMedication[];
  conflicts: ExcipientConflict[];
  polypharmacy_load: PolypharmacyLoad;
  doctor_escalation_sent: boolean;
  telegram_message_id?: string | null;
  autonomous_swap_recommended: false;
  clinical_notice: string;
}

export interface PrescriptionRecord {
  id: string;
  patient_id: string;
  brand_name: string;
  active_salt: string;
  strength: string;
  doses_per_day: number;
  is_jan_aushadhi: boolean;
  is_nti_drug: boolean;
  source: "ocr" | "manual" | "seed";
  excipients: ExcipientItem[];
  active: boolean;
  created_at: string;
}

export interface ExcipientProfileResponse {
  patient_id: string;
  allergies: string[];
  chronic_conditions: string[];
  active_prescriptions: PrescriptionRecord[];
  polypharmacy_load: PolypharmacyLoad;
  unresolved_alerts: ExcipientConflict[];
}

export interface ExcipientRemoveResponse extends ExcipientProfileResponse {
  removed_prescription_id: string;
  removed_brand_name: string;
}

export interface DangerThresholds {
  max_systolic_bp: number;
  min_systolic_bp: number;
  max_diastolic_bp: number;
  min_fasting_glucose: number;
  max_fasting_glucose: number;
  min_spo2_percent: number;
}

export interface GlucoseBand {
  label: string;
  min_mg_dl: number;
  max_mg_dl: number;
  status: "normal" | "adjust_per_scale";
  instruction: string;
}

export interface BpBand {
  label: string;
  max_systolic: number;
  max_diastolic: number;
  status: "normal" | "adjust_per_scale";
  instruction: string;
}

export interface SlidingScaleRulesJson {
  danger_thresholds: DangerThresholds;
  glucose_bands: GlucoseBand[];
  bp_bands: BpBand[];
}

export interface SlidingScaleRuleSet {
  approved_by_doctor: string;
  approved_at: string;
  rules_json: SlidingScaleRulesJson;
}

export interface SlidingScaleUpdateRequest {
  approved_by_doctor: string;
  unlock_dosage: boolean;
  rules_json: SlidingScaleRulesJson;
}

export interface SlidingScaleUpdateResponse {
  patient_id: string;
  dosage_locked: boolean;
  sliding_scale_rules: SlidingScaleRuleSet;
}

export interface VitalsLogCreateRequest {
  logged_by_role: ActorRole;
  logged_by_name: string;
  systolic_bp: number;
  diastolic_bp: number;
  fasting_glucose_mg_dl: number;
  spo2_percent: number;
  med_stock_days_remaining: number;
  notes?: string | null;
}

export interface VitalsLogRecord {
  id: string;
  patient_id: string;
  logged_by_role: ActorRole;
  logged_by_name: string;
  systolic_bp: number;
  diastolic_bp: number;
  fasting_glucose_mg_dl: number;
  spo2_percent: number;
  med_stock_days_remaining: number;
  evaluation_status: EvaluationStatus;
  matched_rule_label: string;
  dosage_instruction: string;
  notes?: string | null;
  recorded_at: string;
}

export interface DispatchedAlertRef {
  recipient_role: RecipientRole;
  alert_type: AlertType;
  telegram_message_id: string;
}

export interface VitalsLogCreateResponse {
  vitals_log: VitalsLogRecord;
  dosage_locked: boolean;
  dosage_lock_reason?: string | null;
  alerts_dispatched: DispatchedAlertRef[];
}

export interface VitalsHistoryResponse {
  patient_id: string;
  dosage_locked: boolean;
  dosage_lock_reason?: string | null;
  sliding_scale_rules: SlidingScaleRuleSet;
  logs: VitalsLogRecord[];
}

export interface DriftMetrics {
  systolic_bp_slope_per_day: number;
  fasting_glucose_slope_per_day: number;
  latest_systolic_bp: number;
  latest_fasting_glucose: number;
  anomaly_count_recent_3: number;
}

export interface DriftEvaluateResponse {
  patient_id: string;
  status: "drift_detected" | "stable" | "insufficient_data";
  readings_analyzed: number;
  upward_drift_detected: boolean;
  metrics?: DriftMetrics | null;
  async_doctor_review_queued: boolean;
  telegram_message_id?: string | null;
  summary: string;
}

export interface CareEventRecord {
  id: string;
  event_type:
    | "vitals"
    | "excipient_alert"
    | "dosage_lock"
    | "dosage_unlock"
    | "drift_review"
    | "refill_dispatch"
    | "shift_handoff"
    | "care_mode_change"
    | "nurse_hiring";
  actor_role: EventActorRole;
  title: string;
  summary: string;
  severity: Severity;
  metadata?: Record<string, unknown>;
  created_at: string;
}

export interface CareTimelineResponse {
  patient_id: string;
  days: number;
  events: CareEventRecord[];
}

export interface HandoffLatestVitals {
  systolic_bp: number;
  diastolic_bp: number;
  fasting_glucose_mg_dl: number;
  spo2_percent: number;
  med_stock_days_remaining: number;
  recorded_at: string;
}

export interface HandoffAutoSummary {
  dosage_locked: boolean;
  dosage_lock_reason?: string | null;
  latest_vitals?: HandoffLatestVitals | null;
  unresolved_excipient_alerts_count: number;
  active_refill_dispatches_count: number;
}

export interface ShiftHandoffCreateRequest {
  outgoing_nurse_name: string;
  shift_label: string;
  handoff_notes: string;
  pending_tasks: string[];
}

export interface ShiftHandoffRecord {
  id: string;
  outgoing_nurse_name: string;
  shift_label: string;
  handoff_notes: string;
  pending_tasks: string[];
  snapshot_json?: Record<string, unknown>;
  created_at: string;
}

export interface ShiftHandoffResponse {
  patient_id: string;
  nurse_assisted_mode: boolean;
  auto_summary: HandoffAutoSummary;
  recent_handoffs: ShiftHandoffRecord[];
}

export interface TreatingDoctorContact {
  name: string;
  specialty: string;
  phone: string;
}

export interface NurseHireRequestRecord {
  id: string;
  patient_id: string;
  patient_name: string;
  patient_city: string;
  patient_conditions: string[];
  patient_allergies: string[];
  caregiver_name: string;
  clinic_id: string;
  clinic_name: string;
  clinic_category: string;
  nurse_id: string;
  nurse_name: string;
  nurse_credentials: string;
  specialization: string;
  shift_type: string;
  locality: string;
  rate_inr: number;
  rate_unit: "visit" | "day";
  start_date: string;
  care_notes: string;
  treating_doctors: TreatingDoctorContact[];
  status: NurseHireStatus;
  response_note?: string | null;
  responded_by?: string | null;
  responded_at?: string | null;
  created_at: string;
}

export interface NurseHireRequestListResponse {
  requests: NurseHireRequestRecord[];
}

export interface NurseHireRequestAction {
  status: "confirmed" | "declined" | "cancelled";
  actor_role: "nurse" | "caregiver";
  responder_name?: string | null;
  response_note?: string | null;
}

export interface NurseOption {
  id: string;
  name: string;
  credentials: string;
  experience_years: number;
  specialty: string;
}

export interface NurseClinic {
  id: string;
  name: string;
  category: string;
  rating: number;
  review_count: number;
  city: string;
  localities: string[];
  languages: string[];
  specializations: string[];
  shift_types: string[];
  visiting_rate_inr: number;
  live_in_rate_inr: number;
  verified_badges: string[];
  nurses: NurseOption[];
}

export interface NurseClinicListResponse {
  clinics: NurseClinic[];
}

export interface NurseHireRequestCreate {
  patient_id: string;
  clinic_id: string;
  nurse_id: string;
  caregiver_name: string;
  specialization: string;
  shift_type: "Scheduled Visiting Nurse" | "24/7 Live-In Nurse";
  locality: string;
  start_date: string;
  care_notes: string;
  treating_doctors: TreatingDoctorContact[];
}

export interface NurseProfile {
  id: string;
  name: string;
  initials: string;
  clinicName: string;
  specialty: string;
  email: string;
  licenseId: string;
  shiftLabel: string;
  city: string;
}

export interface CaregiverProfile {
  id: string;
  name: string;
  initials: string;
  isSample: boolean;
  relation: string;
  age?: number;
  gender?: string;
  phone: string;
  city: string;
  pincode: string;
  email: string;
  password?: string;
  patientIds: string[];
  subtitle?: string;
  createdAt?: string;
}

export interface CustomCaregiverSignupInput {
  name: string;
  age: number;
  gender: string;
  phone: string;
  city: string;
  pincode: string;
  relation: string;
  email: string;
  password: string;
}

export interface PickedImageAsset {
  uri: string;
  fileName: string;
  mimeType: string;
  fileSize?: number;
}

export interface TelegramMessageRecord {
  id: string;
  patient_id?: string | null;
  recipient_role: RecipientRole;
  recipient_name: string;
  chat_id: string;
  alert_type: AlertType;
  message_text: string;
  delivery_status: DeliveryStatus;
  error_detail?: string | null;
  created_at: string;
}

export interface TelegramPreviewResponse {
  telegram_mode: "live" | "simulated_offline";
  total: number;
  messages: TelegramMessageRecord[];
}

export interface TelegramClearResponse {
  cleared: boolean;
}

export interface TelegramLiveUpdate {
  title: string;
  summary?: string | null;
  severity?: Severity;
  source?: string;
  created_at?: string;
}

export interface TelegramLiveFeedResponse {
  telegram_mode: "live" | "simulated_offline";
  webhook_active: boolean;
  bot_username: string;
  bot_link: string;
  connected_subscribers: number;
  sync_version: number;
  latest_update?: TelegramLiveUpdate | null;
}

export interface TelegramPingRequest {
  patient_id?: string | null;
  actor_role: string;
  actor_name: string;
  message: string;
}

export interface TelegramPingResponse {
  ok: boolean;
  message_id: string;
  delivery_status: string;
  error_detail?: string | null;
  connected_subscribers?: number;
  telegram_mode?: string;
}

export interface TelegramBotStatusResponse {
  bot_configured: boolean;
  telegram_mode: string;
  webhook_active: boolean;
  bot_username: string;
  bot_link: string;
  connected_subscribers: number;
  sync_version?: number;
}

export interface AssistantChatTurn {
  role: "user" | "assistant";
  content: string;
}

export interface AssistantChatRequest {
  message: string;
  history: AssistantChatTurn[];
  user_role: "visitor" | "patient" | "caregiver" | "nurse";
  patient_id?: string | null;
  current_page?: string | null;
}

export interface AssistantChatResponse {
  reply: string;
  model_used: string;
  patient_context_loaded: boolean;
}

export interface AssistantStatusResponse {
  configured: boolean;
  model: string;
}

export type NurseTabParamList = {
  Requests: undefined;
  Vitals: undefined;
  Excipients: undefined;
  Handoff: { initialView?: "handoff" | "timeline" } | undefined;
  SOS: undefined;
};

export type CaregiverTabParamList = {
  HireNurse: undefined;
  Excipients: undefined;
  Vitals: undefined;
  Timeline: undefined;
  Alerts: undefined;
};
