from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query

from app.db import CuraStore, get_store
from app.routers.patients import require_patient
from app.schemas import (
    CareTimelineResponse,
    HandoffAutoSummary,
    HandoffLatestVitals,
    ShiftHandoffCreateRequest,
    ShiftHandoffRecord,
    ShiftHandoffResponse,
)
from app.services.telegram_service import broadcast_live_profile_ping

router = APIRouter(prefix="/patients/{patient_id}", tags=["Timeline & Shift Handoff"])


def _build_handoff_snapshot(store: CuraStore, patient: dict) -> dict:
    patient_id = patient["id"]
    latest_list = store.select("vitals_logs", filters={"patient_id": patient_id}, order_by="recorded_at", desc=True, limit=1)
    latest_vitals = None
    if latest_list:
        v = latest_list[0]
        latest_vitals = {
            "systolic_bp": v["systolic_bp"],
            "diastolic_bp": v["diastolic_bp"],
            "fasting_glucose_mg_dl": v["fasting_glucose_mg_dl"],
            "spo2_percent": v["spo2_percent"],
            "med_stock_days_remaining": v["med_stock_days_remaining"],
            "recorded_at": v["recorded_at"],
        }
    alerts = store.select("excipient_alerts", filters={"patient_id": patient_id, "resolved": False})
    dispatches = store.select("refill_dispatches", filters={"patient_id": patient_id, "status": "dispatched"})
    return {
        "dosage_locked": bool(patient.get("dosage_locked")),
        "dosage_lock_reason": patient.get("dosage_lock_reason"),
        "latest_vitals": latest_vitals,
        "unresolved_excipient_alerts_count": len(alerts),
        "active_refill_dispatches_count": len(dispatches),
    }


@router.get("/timeline", response_model=CareTimelineResponse)
def get_care_timeline(
    patient_id: str,
    days: int = Query(default=14, ge=1, le=90),
    store: CuraStore = Depends(get_store),
) -> CareTimelineResponse:
    require_patient(store, patient_id)
    events = store.select("care_events", filters={"patient_id": patient_id}, order_by="created_at", desc=True, limit=100)
    return CareTimelineResponse(patient_id=patient_id, days=days, events=events)


@router.get("/handoff", response_model=ShiftHandoffResponse)
def get_shift_handoff(
    patient_id: str,
    store: CuraStore = Depends(get_store),
) -> ShiftHandoffResponse:
    patient = require_patient(store, patient_id)
    if not patient.get("nurse_assisted_mode"):
        raise HTTPException(
            status_code=409,
            detail={
                "detail": "Shift Handoff is available only in Nurse-Assisted Mode.",
                "error_code": "NURSE_MODE_DISABLED",
            },
        )
    snapshot = _build_handoff_snapshot(store, patient)
    recent = store.select("shift_handoffs", filters={"patient_id": patient_id}, order_by="created_at", desc=True, limit=10)
    return ShiftHandoffResponse(
        patient_id=patient_id,
        nurse_assisted_mode=True,
        auto_summary=HandoffAutoSummary(
            dosage_locked=snapshot["dosage_locked"],
            dosage_lock_reason=snapshot["dosage_lock_reason"],
            latest_vitals=HandoffLatestVitals(**snapshot["latest_vitals"]) if snapshot["latest_vitals"] else None,
            unresolved_excipient_alerts_count=snapshot["unresolved_excipient_alerts_count"],
            active_refill_dispatches_count=snapshot["active_refill_dispatches_count"],
        ),
        recent_handoffs=[ShiftHandoffRecord(**h) for h in recent],
    )


@router.post("/handoff", response_model=ShiftHandoffRecord, status_code=201)
async def create_shift_handoff(
    patient_id: str,
    body: ShiftHandoffCreateRequest,
    store: CuraStore = Depends(get_store),
) -> ShiftHandoffRecord:
    patient = require_patient(store, patient_id)
    if not patient.get("nurse_assisted_mode"):
        raise HTTPException(
            status_code=409,
            detail={
                "detail": "Shift Handoff is available only in Nurse-Assisted Mode.",
                "error_code": "NURSE_MODE_DISABLED",
            },
        )
    snapshot = _build_handoff_snapshot(store, patient)
    row = store.insert(
        "shift_handoffs",
        {
            "patient_id": patient_id,
            "outgoing_nurse_name": body.outgoing_nurse_name,
            "shift_label": body.shift_label,
            "handoff_notes": body.handoff_notes,
            "pending_tasks": body.pending_tasks,
            "snapshot_json": snapshot,
        },
    )
    store.insert(
        "care_events",
        {
            "patient_id": patient_id,
            "event_type": "shift_handoff",
            "actor_role": "nurse",
            "title": f"Shift Handoff: {body.shift_label}",
            "summary": f"{body.outgoing_nurse_name}: {body.handoff_notes}",
            "severity": "info",
            "metadata": {"handoff_id": row["id"], "pending_tasks": body.pending_tasks},
        },
    )
    await broadcast_live_profile_ping(
        store,
        patient=patient,
        actor_role="nurse",
        title=f"Shift Handoff: {body.shift_label}",
        message_text=(
            f"[CURA SHIFT HANDOFF]\n"
            f"Patient: {patient['full_name']}\n"
            f"Nurse: {body.outgoing_nurse_name} ({body.shift_label})\n"
            f"Notes: {body.handoff_notes}\n"
            f"Pending Tasks: {', '.join(body.pending_tasks) or 'None'}"
        ),
    )
    return ShiftHandoffRecord(**row)
