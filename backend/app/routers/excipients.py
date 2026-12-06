from __future__ import annotations

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from pydantic import BaseModel

from app.db import CuraStore, get_store
from app.routers.patients import require_patient
from app.schemas import (
    ActorRole,
    CatalogMedication,
    ExcipientAnalyzeResponse,
    ExcipientManualAnalyzeRequest,
    ExcipientProfileResponse,
)
from app.services.excipient_service import (
    analyze_medications_for_patient,
    compute_polypharmacy_load,
    lookup_medication,
    remove_medication_from_regimen,
    search_catalog,
)
from app.services.ocr_service import (
    MissingGeminiApiKeyError,
    OcrServiceError,
    extract_medications_from_image,
    resolve_image_mime_type,
)
from app.services.telegram_service import broadcast_live_profile_ping

MAX_IMAGE_BYTES = 10 * 1024 * 1024  # 10 MB

router = APIRouter(tags=["Universal Excipient Engine"])


class CatalogMedicationOut(CatalogMedication):
    dosage_form: str = "Tablet"


class CatalogResponseOut(BaseModel):
    items: list[CatalogMedicationOut]


class ExcipientRemoveResponse(ExcipientProfileResponse):
    removed_prescription_id: str
    removed_brand_name: str


@router.get("/excipients/catalog", response_model=CatalogResponseOut)
def get_excipient_catalog(q: str = Query(default="", description="Search Indian brand or active salt")) -> CatalogResponseOut:
    items = search_catalog(q)
    return CatalogResponseOut(items=[CatalogMedicationOut(**item) for item in items])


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


@router.delete(
    "/patients/{patient_id}/excipients/prescriptions/{prescription_id}",
    response_model=ExcipientRemoveResponse,
)
async def delete_patient_prescription(
    patient_id: str,
    prescription_id: str,
    store: CuraStore = Depends(get_store),
) -> ExcipientRemoveResponse:
    patient = require_patient(store, patient_id)
    updated = remove_medication_from_regimen(store, patient, prescription_id)
    if updated is None:
        raise HTTPException(
            status_code=404,
            detail={
                "detail": f"Active medication {prescription_id} not found for patient {patient_id}.",
                "error_code": "PRESCRIPTION_NOT_FOUND",
            },
        )
    poly = updated["polypharmacy_load"]
    await broadcast_live_profile_ping(
        store,
        patient=patient,
        actor_role="caregiver",
        title=f"Medication Removed: {updated['removed_brand_name']}",
        message_text=(
            f"[CURA REGIMEN UPDATED]\n"
            f"Patient: {patient['full_name']}\n"
            f"Removed: {updated['removed_brand_name']}\n"
            f"Recalculated Load: Sodium {poly['daily_excipient_sodium_mg']}/{poly['daily_sodium_limit_mg']} mg | "
            f"Sugars {poly['daily_excipient_sugar_mg']} mg | Active Alerts: {len(updated['unresolved_alerts'])}"
        ),
    )
    return ExcipientRemoveResponse(**updated)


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
    if body.save_to_regimen and not result["doctor_escalation_sent"] and result["analyzed_medications"]:
        med = result["analyzed_medications"][0]
        await broadcast_live_profile_ping(
            store,
            patient=patient,
            actor_role=body.actor_role,
            title=f"Medication Checked: {med['brand_name']}",
            message_text=(
                f"[CURA EXCIPIENT CHECK — CLEAR]\n"
                f"Patient: {patient['full_name']}\n"
                f"Checked By: {body.actor_role.title()}\n"
                f"Medication: {med['brand_name']} ({med['active_salt']})\n"
                f"Status: No allergy or chronic-condition excipient conflicts detected."
            ),
        )
    return ExcipientAnalyzeResponse(**result)


async def _process_prescription_images(
    files: list[UploadFile],
    patient_id: str,
    actor_role: ActorRole,
    save_to_regimen: bool,
    store: CuraStore,
) -> ExcipientAnalyzeResponse:
    patient = require_patient(store, patient_id)
    if not files:
        raise HTTPException(
            status_code=400,
            detail={"detail": "Upload at least one JPG, PNG, or WEBP image.", "error_code": "MISSING_IMAGE"},
        )
    if len(files) > 10:
        raise HTTPException(
            status_code=400,
            detail={"detail": "You can upload up to 10 prescription images per scan.", "error_code": "TOO_MANY_IMAGES"},
        )

    all_extracted: list[dict] = []
    any_mock = False

    for file in files:
        normalized_mime = resolve_image_mime_type(file.content_type, file.filename)
        if not normalized_mime:
            raise HTTPException(
                status_code=400,
                detail={
                    "detail": f"File '{file.filename or 'image'}' must be a JPG, PNG, or WEBP image.",
                    "error_code": "INVALID_IMAGE_TYPE",
                },
            )
        image_bytes = await file.read()
        if not image_bytes:
            raise HTTPException(
                status_code=400,
                detail={"detail": f"Uploaded image '{file.filename or 'image'}' is empty.", "error_code": "EMPTY_IMAGE"},
            )
        if len(image_bytes) > MAX_IMAGE_BYTES:
            raise HTTPException(
                status_code=413,
                detail={
                    "detail": f"Uploaded image '{file.filename or 'image'}' exceeds the 10 MB size limit.",
                    "error_code": "IMAGE_TOO_LARGE",
                },
            )

        try:
            extracted, used_mock = extract_medications_from_image(
                image_bytes,
                mime_type=normalized_mime,
            )
            any_mock = any_mock or used_mock
            all_extracted.extend(extracted or [])
        except MissingGeminiApiKeyError as exc:
            raise HTTPException(
                status_code=exc.status_code,
                detail={"detail": str(exc), "error_code": exc.error_code},
            ) from exc
        except OcrServiceError as exc:
            raise HTTPException(
                status_code=exc.status_code,
                detail={"detail": str(exc), "error_code": exc.error_code},
            ) from exc
        except Exception as exc:
            raise HTTPException(
                status_code=502,
                detail={"detail": f"Gemini Vision OCR extraction failed: {exc}", "error_code": "OCR_FAILED"},
            ) from exc

    if not all_extracted:
        raise HTTPException(
            status_code=422,
            detail={
                "detail": "No recognisable drugs were detected in the uploaded image(s). Upload clearer prescription or medicine strip photos.",
                "error_code": "OCR_NO_MEDS_FOUND",
            },
        )

    matched_items: list[dict] = []
    unmatched_names: list[str] = []
    seen_brands: set[str] = set()
    seen_unmatched: set[str] = set()

    for raw in all_extracted:
        match = lookup_medication(raw["brand_name"], raw.get("active_salt"))
        if match:
            canonical_key = match["brand_name"].lower()
            if canonical_key in seen_brands:
                continue
            seen_brands.add(canonical_key)
            matched_items.append(
                {
                    "brand_name": match["brand_name"],
                    "active_salt": match["active_salt"],
                    "strength": raw.get("strength") or match["strength"],
                    "doses_per_day": raw.get("doses_per_day", 1),
                }
            )
        else:
            name_key = raw["brand_name"].strip().lower()
            if name_key and name_key not in seen_unmatched:
                seen_unmatched.add(name_key)
                unmatched_names.append(raw["brand_name"])

    if not matched_items:
        detected_preview = ", ".join(unmatched_names[:5])
        raise HTTPException(
            status_code=422,
            detail={
                "detail": (
                    f"No recognisable Indian medicines from the excipient catalog were found "
                    f"(detected text: {detected_preview})."
                ),
                "error_code": "OCR_NO_RECOGNISABLE_DRUGS",
            },
        )

    result = await analyze_medications_for_patient(
        store,
        patient,
        matched_items,
        actor_role=actor_role,
        extraction_source="ocr",
        ocr_used=True,
        ocr_mock_fallback_used=any_mock,
        save_to_regimen=save_to_regimen,
    )
    if len(files) > 1:
        result["clinical_notice"] = (
            f"Cross-verified {len(files)} prescription images ({len(matched_items)} unique medicines matched). "
            f"{result['clinical_notice']}"
        )
    if unmatched_names:
        result["clinical_notice"] = (
            f"{result['clinical_notice']} Unrecognised OCR items skipped: {', '.join(unmatched_names)}."
        )
    if save_to_regimen and not result["doctor_escalation_sent"] and result["analyzed_medications"]:
        brands_str = ", ".join(m["brand_name"] for m in result["analyzed_medications"])
        await broadcast_live_profile_ping(
            store,
            patient=patient,
            actor_role=actor_role,
            title=f"OCR Scan Clear: {brands_str}",
            message_text=(
                f"[CURA OCR SCAN — CLEAR]\n"
                f"Patient: {patient['full_name']}\n"
                f"Extracted via Gemini Vision ({len(files)} photo{'s' if len(files) > 1 else ''}): {brands_str}\n"
                f"Status: No allergy or chronic-condition excipient conflicts detected."
            ),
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
    return await _process_prescription_images([file], patient_id, actor_role, save_to_regimen, store)


@router.post("/patients/{patient_id}/excipients/analyze-images", response_model=ExcipientAnalyzeResponse)
async def analyze_prescription_images(
    patient_id: str,
    files: list[UploadFile] = File(...),
    actor_role: ActorRole = Form(default="caregiver"),
    save_to_regimen: bool = Form(default=True),
    store: CuraStore = Depends(get_store),
) -> ExcipientAnalyzeResponse:
    return await _process_prescription_images(files, patient_id, actor_role, save_to_regimen, store)
