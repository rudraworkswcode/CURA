from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException

from app.db import CuraStore, get_store
from app.routers.patients import require_patient
from app.schemas import RefillDispatchRequest, RefillDispatchResponse, RefillListResponse, VolunteerInfo
from app.services.volunteer_service import dispatch_nearest_volunteer

router = APIRouter(prefix="/patients/{patient_id}/refills", tags=["Jan Aushadhi Volunteer Refills"])


@router.post("/dispatch", response_model=RefillDispatchResponse, status_code=201)
async def create_refill_dispatch(
    patient_id: str,
    body: RefillDispatchRequest,
    store: CuraStore = Depends(get_store),
) -> RefillDispatchResponse:
    patient = require_patient(store, patient_id)
    res = await dispatch_nearest_volunteer(
        store,
        patient=patient,
        medications_requested=body.medications_requested,
        stock_days_remaining=body.stock_days_remaining,
    )
    if not res:
        raise HTTPException(
            status_code=503,
            detail={"detail": "No verified community volunteers are currently available.", "error_code": "NO_VERIFIED_VOLUNTEER"},
        )
    return RefillDispatchResponse(**res)


@router.get("", response_model=RefillListResponse)
def list_refill_dispatches(
    patient_id: str,
    store: CuraStore = Depends(get_store),
) -> RefillListResponse:
    require_patient(store, patient_id)
    rows = store.select("refill_dispatches", filters={"patient_id": patient_id}, order_by="created_at", desc=True)
    volunteers = {v["id"]: v for v in store.select("volunteers")}
    tg_msgs = store.select("telegram_messages", filters={"patient_id": patient_id, "alert_type": "refill_dispatch"}, order_by="created_at", desc=True)
    fallback_tg_id = tg_msgs[0]["id"] if tg_msgs else "00000000-0000-0000-0000-000000000000"

    dispatches: list[RefillDispatchResponse] = []
    for r in rows:
        vol = volunteers.get(r["volunteer_id"])
        if not vol:
            continue
        dispatches.append(
            RefillDispatchResponse(
                dispatch_id=r["id"],
                patient_id=r["patient_id"],
                volunteer=VolunteerInfo(
                    id=vol["id"],
                    full_name=vol["full_name"],
                    pincode=vol["pincode"],
                    nearest_jan_aushadhi_kendra=vol["nearest_jan_aushadhi_kendra"],
                    verified=vol["verified"],
                ),
                distance_km=float(r["distance_km"]),
                medications_requested=r.get("medications_requested", []),
                stock_days_remaining=int(r["stock_days_remaining"]),
                status=r["status"],
                telegram_message_id=fallback_tg_id,
                created_at=r["created_at"],
            )
        )
    return RefillListResponse(patient_id=patient_id, dispatches=dispatches)
