from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query

from app.db import CuraStore, get_store
from app.routers.patients import require_patient
from app.schemas import (
    NurseClinic,
    NurseClinicListResponse,
    NurseHireRequestAction,
    NurseHireRequestCreate,
    NurseHireRequestListResponse,
    NurseHireRequestRecord,
    NurseHireStatus,
)
from app.services.nurse_hiring_service import (
    create_hire_request,
    get_clinic_and_nurse,
    list_clinics,
    list_hire_requests,
    update_hire_request_status,
)
from app.services.telegram_service import broadcast_live_profile_ping

router = APIRouter(prefix="/nurse-hiring", tags=["Bengaluru Nurse Hiring Platform"])


@router.get("/clinics", response_model=NurseClinicListResponse)
def get_bengaluru_clinics(
    q: str = Query(default="", description="Search Bengaluru clinic, nurse, or locality"),
    specialization: str = Query(default=""),
    shift_type: str = Query(default=""),
    locality: str = Query(default=""),
) -> NurseClinicListResponse:
    clinics = list_clinics(
        q=q,
        specialization=specialization,
        shift_type=shift_type,
        locality=locality,
    )
    return NurseClinicListResponse(clinics=[NurseClinic(**c) for c in clinics])


@router.get("/requests", response_model=NurseHireRequestListResponse)
def get_nurse_hire_requests(
    patient_id: str | None = Query(default=None),
    status: NurseHireStatus | None = Query(default=None),
    clinic_id: str | None = Query(default=None),
    store: CuraStore = Depends(get_store),
) -> NurseHireRequestListResponse:
    rows = list_hire_requests(store, patient_id=patient_id, status=status, clinic_id=clinic_id)
    return NurseHireRequestListResponse(requests=[NurseHireRequestRecord(**r) for r in rows])


@router.post("/requests", response_model=NurseHireRequestRecord, status_code=201)
async def create_nurse_hire_request(
    body: NurseHireRequestCreate,
    store: CuraStore = Depends(get_store),
) -> NurseHireRequestRecord:
    patient = require_patient(store, body.patient_id)
    clinic, nurse = get_clinic_and_nurse(body.clinic_id, body.nurse_id)
    if not clinic:
        raise HTTPException(
            status_code=404,
            detail={"detail": f"Bengaluru clinic '{body.clinic_id}' not found.", "error_code": "CLINIC_NOT_FOUND"},
        )
    if not nurse:
        raise HTTPException(
            status_code=404,
            detail={
                "detail": f"Nurse '{body.nurse_id}' not found under clinic '{clinic['name']}'.",
                "error_code": "NURSE_NOT_FOUND",
            },
        )

    record = create_hire_request(
        store,
        patient,
        clinic=clinic,
        nurse=nurse,
        caregiver_name=body.caregiver_name,
        specialization=body.specialization,
        shift_type=body.shift_type,
        locality=body.locality,
        start_date=body.start_date,
        care_notes=body.care_notes,
        treating_doctors=[d.model_dump() for d in body.treating_doctors],
    )
    await broadcast_live_profile_ping(
        store,
        patient=patient,
        actor_role="caregiver",
        title=f"New Nurse Request: {nurse['name']} ({clinic['name']})",
        message_text=(
            f"[CURA NEW BENGALURU NURSE REQUEST]\n"
            f"Patient: {patient['full_name']} ({patient['city']})\n"
            f"Caregiver: {body.caregiver_name}\n"
            f"Clinic: {clinic['name']} ({body.locality}, Bengaluru)\n"
            f"Nurse: {nurse['name']} · {body.shift_type} · Starts {body.start_date}\n"
            f"Rate: ₹{record['rate_inr']}/{record['rate_unit']}\n"
            f"Tap below to confirm or decline directly from Telegram:"
        ),
        reply_markup={
            "inline_keyboard": [
                [
                    {"text": f"✅ Confirm {nurse['name'].split(',')[0]}", "callback_data": f"confirm_req:{record['id']}"},
                    {"text": "❌ Decline", "callback_data": f"decline_req:{record['id']}"},
                ]
            ]
        },
    )
    return NurseHireRequestRecord(**record)


@router.patch("/requests/{request_id}", response_model=NurseHireRequestRecord)
async def respond_to_nurse_hire_request(
    request_id: str,
    body: NurseHireRequestAction,
    store: CuraStore = Depends(get_store),
) -> NurseHireRequestRecord:
    existing = store.get_one("nurse_requests", {"id": request_id})
    if not existing:
        raise HTTPException(
            status_code=404,
            detail={"detail": f"Nurse hire request '{request_id}' not found.", "error_code": "HIRE_REQUEST_NOT_FOUND"},
        )
    if existing["status"] != "pending":
        raise HTTPException(
            status_code=409,
            detail={
                "detail": f"Request is already '{existing['status']}' and cannot be changed to '{body.status}'.",
                "error_code": "INVALID_STATUS_TRANSITION",
            },
        )
    if body.status in ("confirmed", "declined") and body.actor_role != "nurse":
        raise HTTPException(
            status_code=403,
            detail={
                "detail": "Only a Visiting Nurse can confirm or decline an incoming care request.",
                "error_code": "NURSE_ROLE_REQUIRED",
            },
        )
    if body.status == "cancelled" and body.actor_role != "caregiver":
        raise HTTPException(
            status_code=403,
            detail={
                "detail": "Only a Caregiver can cancel a pending hiring request.",
                "error_code": "CAREGIVER_ROLE_REQUIRED",
            },
        )

    updated = await update_hire_request_status(
        store,
        existing,
        new_status=body.status,
        actor_role=body.actor_role,
        responder_name=body.responder_name,
        response_note=body.response_note,
    )
    if body.status in ("declined", "cancelled"):
        patient = store.get_one("patients", {"id": updated["patient_id"]})
        if patient:
            await broadcast_live_profile_ping(
                store,
                patient=patient,
                actor_role=body.actor_role,
                title=f"Nurse Request {body.status.title()} ({updated['clinic_name']})",
                message_text=(
                    f"[CURA NURSE REQUEST {body.status.upper()}]\n"
                    f"Patient: {patient['full_name']}\n"
                    f"Clinic: {updated['clinic_name']} · Nurse: {updated['nurse_name']}\n"
                    f"Note: {updated.get('response_note') or 'Updated in CURA portal.'}"
                ),
            )
    return NurseHireRequestRecord(**updated)
