from __future__ import annotations

from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException

from app.db import CuraStore, get_store
from app.schemas import (
    CareModeUpdateRequest,
    CareModeUpdateResponse,
    PatientDetail,
    PatientListResponse,
    PatientSummary,
)

router = APIRouter(prefix="/patients", tags=["Patients & Care Mode"])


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
def update_care_mode(
    patient_id: str,
    body: CareModeUpdateRequest,
    store: CuraStore = Depends(get_store),
) -> CareModeUpdateResponse:
    require_patient(store, patient_id)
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
    return CareModeUpdateResponse(
        patient_id=patient_id,
        nurse_assisted_mode=body.nurse_assisted_mode,
        mode_label=mode_label,
        updated_at=now,
    )
