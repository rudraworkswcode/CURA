from __future__ import annotations

from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException

from app.db import CuraStore, DEFAULT_SLIDING_SCALE_JSON, get_store
from app.schemas import (
    CareModeUpdateRequest,
    CareModeUpdateResponse,
    PatientCreateRequest,
    PatientDetail,
    PatientListResponse,
    PatientSummary,
)
from app.services.telegram_service import broadcast_live_profile_ping

router = APIRouter(prefix="/patients", tags=["Patients & Care Mode"])

_CITY_COORDS: dict[str, tuple[float, float]] = {
    "pune": (18.5204, 73.8567),
    "bengaluru": (12.9716, 77.5946),
    "bangalore": (12.9716, 77.5946),
    "mumbai": (19.0760, 72.8777),
    "delhi": (28.6139, 77.2090),
    "new delhi": (28.6139, 77.2090),
    "chennai": (13.0827, 80.2707),
    "hyderabad": (17.3850, 78.4867),
}


def require_patient(store: CuraStore, patient_id: str) -> dict:
    patient = store.get_one("patients", {"id": patient_id})
    if not patient:
        raise HTTPException(
            status_code=404,
            detail={"detail": f"Patient {patient_id} not found", "error_code": "PATIENT_NOT_FOUND"},
        )
    return patient


@router.get("", response_model=PatientListResponse)
def list_patients(store: CuraStore = Depends(get_store)) -> PatientListResponse:
    rows = store.select("patients", order_by="created_at", desc=False)
    return PatientListResponse(patients=[PatientSummary(**r) for r in rows])


@router.post("", response_model=PatientSummary, status_code=201)
def create_patient(
    body: PatientCreateRequest,
    store: CuraStore = Depends(get_store),
) -> PatientSummary:
    lat, lon = _CITY_COORDS.get(body.city.strip().lower(), (20.5937, 78.9629))
    created = store.insert(
        "patients",
        {
            "full_name": body.full_name.strip(),
            "age": body.age,
            "city": body.city.strip(),
            "pincode": body.pincode.strip(),
            "latitude": lat,
            "longitude": lon,
            "chronic_conditions": [c.strip() for c in body.chronic_conditions if c.strip()],
            "allergies": [a.strip().lower() for a in body.allergies if a.strip()],
            "nurse_assisted_mode": body.nurse_assisted_mode,
            "dosage_locked": False,
            "dosage_lock_reason": None,
            "dosage_locked_at": None,
            "doctor_name": body.doctor_name.strip(),
            "doctor_telegram_chat_id": body.doctor_telegram_chat_id.strip() or "SYNTH_DOC_CUSTOM",
            "caregiver_name": body.caregiver_name.strip() or "Self-managed",
            "caregiver_telegram_chat_id": body.caregiver_telegram_chat_id.strip() or "SYNTH_CG_CUSTOM",
            "daily_sodium_limit_mg": body.daily_sodium_limit_mg,
        },
    )
    store.insert(
        "sliding_scale_rules",
        {
            "patient_id": created["id"],
            "approved_by_doctor": body.doctor_name.strip(),
            "rules_json": DEFAULT_SLIDING_SCALE_JSON,
        },
    )
    store.insert(
        "care_events",
        {
            "patient_id": created["id"],
            "event_type": "care_mode_change",
            "actor_role": "caregiver",
            "title": "Patient Care Profile Created",
            "summary": f"{created['full_name']} onboarded by {created['caregiver_name']} in {'Nurse-Assisted Mode' if created['nurse_assisted_mode'] else 'Caregiver-Led Mode'}.",
            "severity": "info",
            "metadata": {"nurse_assisted_mode": created["nurse_assisted_mode"]},
        },
    )
    return PatientSummary(**created)


@router.get("/{patient_id}", response_model=PatientDetail)
def get_patient(patient_id: str, store: CuraStore = Depends(get_store)) -> PatientDetail:
    patient = require_patient(store, patient_id)
    active_rx = store.select("prescriptions", filters={"patient_id": patient_id, "active": True})
    alerts = store.select("excipient_alerts", filters={"patient_id": patient_id, "resolved": False})
    return PatientDetail(
        **patient,
        active_prescription_count=len(active_rx),
        unresolved_excipient_alerts=len(alerts),
    )


@router.patch("/{patient_id}/care-mode", response_model=CareModeUpdateResponse)
async def update_care_mode(
    patient_id: str,
    body: CareModeUpdateRequest,
    store: CuraStore = Depends(get_store),
) -> CareModeUpdateResponse:
    patient = require_patient(store, patient_id)
    store.update("patients", {"id": patient_id}, {"nurse_assisted_mode": body.nurse_assisted_mode})
    mode_label = "Nurse-Assisted Mode" if body.nurse_assisted_mode else "Caregiver-Led Mode"
    now = datetime.now(timezone.utc)
    store.insert(
        "care_events",
        {
            "patient_id": patient_id,
            "event_type": "care_mode_change",
            "actor_role": body.updated_by_role,
            "title": f"Switched to {mode_label}",
            "summary": f"Visiting Nurse service {'enabled' if body.nurse_assisted_mode else 'disabled'} on care plan.",
            "severity": "info",
            "metadata": {"nurse_assisted_mode": body.nurse_assisted_mode},
        },
    )
    await broadcast_live_profile_ping(
        store,
        patient=patient,
        actor_role=body.updated_by_role,
        title=f"Care Plan Switched to {mode_label}",
        message_text=(
            f"[CURA CARE PLAN UPDATED]\n"
            f"Patient: {patient['full_name']}\n"
            f"Mode: {mode_label} (updated by {body.updated_by_role.title()})"
        ),
    )
    return CareModeUpdateResponse(
        patient_id=patient_id,
        nurse_assisted_mode=body.nurse_assisted_mode,
        mode_label=mode_label,
        updated_at=now,
    )
