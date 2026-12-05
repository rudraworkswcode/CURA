from __future__ import annotations

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile

from app.db import CuraStore, get_store
from app.routers.patients import require_patient
from app.schemas import (
    ActorRole,
    CatalogMedication,
    CatalogResponse,
    ExcipientAnalyzeResponse,
    ExcipientManualAnalyzeRequest,
    ExcipientProfileResponse,
)
from app.services.excipient_service import (
    analyze_medications_for_patient,
    compute_polypharmacy_load,
    search_catalog,
)
from app.services.ocr_service import extract_medications_from_image

router = APIRouter(tags=["Universal Excipient Engine"])


@router.get("/excipients/catalog", response_model=CatalogResponse)
def get_excipient_catalog(q: str = Query(default="", description="Search Indian brand or active salt")) -> CatalogResponse:
    items = search_catalog(q)
    return CatalogResponse(items=[CatalogMedication(**item) for item in items])


@router.get("/patients/{patient_id}/excipients/profile", response_model=ExcipientProfileResponse)
def get_patient_excipient_profile(
    patient_id: str,
    store: CuraStore = Depends(get_store),
) -> ExcipientProfileResponse:
    patient = require_patient(store, patient_id)
    active_rx = store.select("prescriptions", filters={"patient_id": patient_id, "active": True}, order_by="created_at", desc=True)
    alerts = store.select("excipient_alerts", filters={"patient_id": patient_id, "resolved": False}, order_by="created_at", desc=True)
    poly = compute_polypharmacy_load(active_rx, float(patient.get("daily_sodium_limit_mg", 50.0)))
    return ExcipientProfileResponse(
        patient_id=patient_id,
        allergies=patient.get("allergies", []),
        chronic_conditions=patient.get("chronic_conditions", []),
        active_prescriptions=active_rx,
        polypharmacy_load=poly,
        unresolved_alerts=alerts,
    )


@router.post("/patients/{patient_id}/excipients/analyze", response_model=ExcipientAnalyzeResponse)
async def analyze_manual_excipients(
    patient_id: str,
    body: ExcipientManualAnalyzeRequest,
    store: CuraStore = Depends(get_store),
) -> ExcipientAnalyzeResponse:
    patient = require_patient(store, patient_id)
    result = await analyze_medications_for_patient(
        store,
        patient,
        [body.model_dump()],
        actor_role=body.actor_role,
        extraction_source="manual",
        ocr_used=False,
        save_to_regimen=body.save_to_regimen,
    )
    return ExcipientAnalyzeResponse(**result)


@router.post("/patients/{patient_id}/excipients/analyze-image", response_model=ExcipientAnalyzeResponse)
async def analyze_prescription_image(
    patient_id: str,
    file: UploadFile = File(...),
    actor_role: ActorRole = Form(default="caregiver"),
    save_to_regimen: bool = Form(default=True),
    store: CuraStore = Depends(get_store),
) -> ExcipientAnalyzeResponse:
    patient = require_patient(store, patient_id)
    if file.content_type and not file.content_type.startswith("image/"):
        raise HTTPException(
            status_code=400,
            detail={"detail": "Uploaded file must be an image (jpeg, png, webp).", "error_code": "INVALID_IMAGE_TYPE"},
        )
    image_bytes = await file.read()
    if not image_bytes:
        raise HTTPException(
            status_code=400,
            detail={"detail": "Uploaded image file is empty.", "error_code": "EMPTY_IMAGE"},
        )
    try:
        extracted, used_mock = extract_medications_from_image(
            image_bytes,
            mime_type=file.content_type or "image/jpeg",
        )
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail={"detail": f"Gemini Vision OCR extraction failed: {exc}", "error_code": "OCR_FAILED"},
        ) from exc

    if not extracted:
        raise HTTPException(
            status_code=422,
            detail={"detail": "No medications could be extracted from prescription image.", "error_code": "OCR_NO_MEDS_FOUND"},
        )

    result = await analyze_medications_for_patient(
        store,
        patient,
        extracted,
        actor_role=actor_role,
        extraction_source="ocr",
        ocr_used=True,
        ocr_mock_fallback_used=used_mock,
        save_to_regimen=save_to_regimen,
    )
    return ExcipientAnalyzeResponse(**result)
