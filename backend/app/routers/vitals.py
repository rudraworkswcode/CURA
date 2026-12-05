from __future__ import annotations

from datetime import datetime, timezone
from fastapi import APIRouter, Body, Depends, HTTPException, Query

from app.db import CuraStore, DEFAULT_SLIDING_SCALE_JSON, get_store
from app.routers.patients import require_patient
from app.schemas import (
    DriftEvaluateRequest,
    DriftEvaluateResponse,
    SlidingScaleRuleSet,
    SlidingScaleUpdateRequest,
    SlidingScaleUpdateResponse,
    VitalsHistoryResponse,
    VitalsLogCreateRequest,
    VitalsLogCreateResponse,
)
from app.services.drift_service import evaluate_and_queue_drift_review
from app.services.sliding_scale_service import log_and_evaluate_vitals
from app.services.telegram_service import broadcast_live_profile_ping

router = APIRouter(prefix="/patients/{patient_id}", tags=["Vitals, Sliding-Scale & Drift"])


def _get_or_default_rules(store: CuraStore, patient: dict) -> dict:
    rule_row = store.get_one("sliding_scale_rules", {"patient_id": patient["id"]})
    if rule_row:
        return rule_row
    return {
        "patient_id": patient["id"],
        "approved_by_doctor": patient["doctor_name"],
        "approved_at": datetime.now(timezone.utc).isoformat(),
        "rules_json": DEFAULT_SLIDING_SCALE_JSON,
    }


@router.post("/vitals", response_model=VitalsLogCreateResponse, status_code=201)
async def create_vitals_log(
    patient_id: str,
    body: VitalsLogCreateRequest,
    store: CuraStore = Depends(get_store),
) -> VitalsLogCreateResponse:
    patient = require_patient(store, patient_id)
    if body.logged_by_role == "nurse" and not patient.get("nurse_assisted_mode"):
        raise HTTPException(
            status_code=409,
            detail={
                "detail": "Visiting Nurse mode is disabled for this patient. Switch care plan to Nurse-Assisted Mode first.",
                "error_code": "NURSE_MODE_DISABLED",
            },
        )

    rule_row = _get_or_default_rules(store, patient)
    result = await log_and_evaluate_vitals(store, patient, rule_row, body.model_dump())
    if not result["alerts_dispatched"]:
        vlog = result["vitals_log"]
        await broadcast_live_profile_ping(
            store,
            patient=patient,
            actor_role=body.logged_by_role,
            title=f"Vitals Logged: {body.systolic_bp}/{body.diastolic_bp} mmHg, {body.fasting_glucose_mg_dl} mg/dL",
            message_text=(
                f"[CURA VITALS SYNC — {body.logged_by_role.upper()}]\n"
                f"Patient: {patient['full_name']}\n"
                f"Logged By: {body.logged_by_name}\n"
                f"BP: {body.systolic_bp}/{body.diastolic_bp} mmHg | Sugar: {body.fasting_glucose_mg_dl} mg/dL | "
                f"SpO2: {body.spo2_percent}% | Stock: {body.med_stock_days_remaining}d\n"
                f"Guidance: {vlog['dosage_instruction']}"
            ),
        )
    return VitalsLogCreateResponse(**result)


@router.get("/vitals", response_model=VitalsHistoryResponse)
def list_vitals_logs(
    patient_id: str,
    days: int = Query(default=14, ge=1, le=90),
    store: CuraStore = Depends(get_store),
) -> VitalsHistoryResponse:
    patient = require_patient(store, patient_id)
    rule_row = _get_or_default_rules(store, patient)
    logs = store.select("vitals_logs", filters={"patient_id": patient_id}, order_by="recorded_at", desc=True, limit=days * 4)
    return VitalsHistoryResponse(
        patient_id=patient_id,
        dosage_locked=bool(patient.get("dosage_locked")),
        dosage_lock_reason=patient.get("dosage_lock_reason"),
        sliding_scale_rules=SlidingScaleRuleSet(
            approved_by_doctor=rule_row["approved_by_doctor"],
            approved_at=rule_row["approved_at"],
            rules_json=rule_row["rules_json"],
        ),
        logs=logs,
    )


@router.put("/sliding-scale", response_model=SlidingScaleUpdateResponse)
async def update_sliding_scale(
    patient_id: str,
    body: SlidingScaleUpdateRequest,
    store: CuraStore = Depends(get_store),
) -> SlidingScaleUpdateResponse:
    patient = require_patient(store, patient_id)
    now_iso = datetime.now(timezone.utc).isoformat()
    existing = store.get_one("sliding_scale_rules", {"patient_id": patient_id})
    rule_payload = {
        "approved_by_doctor": body.approved_by_doctor,
        "approved_at": now_iso,
        "rules_json": body.rules_json.model_dump(),
    }
    if existing:
        updated_rule = store.update("sliding_scale_rules", {"patient_id": patient_id}, rule_payload)
    else:
        updated_rule = store.insert("sliding_scale_rules", {"patient_id": patient_id, **rule_payload})

    dosage_locked = bool(patient.get("dosage_locked"))
    if body.unlock_dosage and dosage_locked:
        store.update(
            "patients",
            {"id": patient_id},
            {"dosage_locked": False, "dosage_lock_reason": None, "dosage_locked_at": None},
        )
        dosage_locked = False
        store.insert(
            "care_events",
            {
                "patient_id": patient_id,
                "event_type": "dosage_unlock",
                "actor_role": "doctor",
                "title": "Dosage Lock Cleared by Supervising Doctor",
                "summary": f"{body.approved_by_doctor} reviewed vitals and unlocked sliding-scale dosing.",
                "severity": "info",
                "metadata": {"approved_by_doctor": body.approved_by_doctor},
            },
        )
        await broadcast_live_profile_ping(
            store,
            patient=patient,
            actor_role="doctor",
            title=f"Dosage Lock Cleared ({patient['full_name']})",
            message_text=(
                f"[CURA DOSAGE UNLOCKED]\n"
                f"Patient: {patient['full_name']}\n"
                f"Doctor: {body.approved_by_doctor} reviewed vitals and unlocked sliding-scale dosing."
            ),
        )

    return SlidingScaleUpdateResponse(
        patient_id=patient_id,
        dosage_locked=dosage_locked,
        sliding_scale_rules=SlidingScaleRuleSet(**updated_rule),
    )


@router.post("/drift/evaluate", response_model=DriftEvaluateResponse)
async def evaluate_patient_drift(
    patient_id: str,
    body: DriftEvaluateRequest = Body(default_factory=DriftEvaluateRequest),
    store: CuraStore = Depends(get_store),
) -> DriftEvaluateResponse:
    patient = require_patient(store, patient_id)
    result = await evaluate_and_queue_drift_review(store, patient, window_days=body.window_days)
    return DriftEvaluateResponse(**result)
