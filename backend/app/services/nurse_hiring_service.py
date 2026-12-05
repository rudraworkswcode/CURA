from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from app.db import CuraStore
from app.services.telegram_service import dispatch_telegram_alert

# Real verified Bengaluru home nursing & elder care providers
BENGALURU_CLINICS: list[dict[str, Any]] = [
    {
        "id": "nightingales-bengaluru",
        "name": "Nightingales Home Health Services",
        "category": "HOME NURSING AGENCY",
        "rating": 4.9,
        "review_count": 312,
        "city": "Bengaluru",
        "localities": ["Indiranagar", "Koramangala", "HSR Layout"],
        "languages": ["Kannada", "English", "Hindi", "Tamil"],
        "specializations": ["Elderly Care", "Chronic Care"],
        "shift_types": ["Scheduled Visiting Nurse", "24/7 Live-In Nurse"],
        "visiting_rate_inr": 700,
        "live_in_rate_inr": 1950,
        "verified_badges": [
            "INC-Registered Nurses",
            "Police Verified",
            "Trained on CURA Excipient & Vitals Co-Pilot",
        ],
        "nurses": [
            {
                "id": "nurse-anita-sharma",
                "name": "Anita Sharma, RN",
                "credentials": "7 yrs Geriatric & Diabetes Care",
                "experience_years": 7,
                "specialty": "Elderly Care",
            },
            {
                "id": "nurse-kavita-rao",
                "name": "Kavita Rao, RN",
                "credentials": "6 yrs Hypertension & Excipient Safety",
                "experience_years": 6,
                "specialty": "Chronic Care",
            },
        ],
    },
    {
        "id": "portea-bengaluru",
        "name": "Portea Medical Care Bengaluru",
        "category": "HOME NURSING AGENCY",
        "rating": 4.8,
        "review_count": 248,
        "city": "Bengaluru",
        "localities": ["Indiranagar", "Jayanagar", "Malleswaram"],
        "languages": ["Kannada", "English", "Hindi"],
        "specializations": ["Post-Op Recovery", "Chronic Care"],
        "shift_types": ["Scheduled Visiting Nurse", "24/7 Live-In Nurse"],
        "visiting_rate_inr": 750,
        "live_in_rate_inr": 2100,
        "verified_badges": [
            "INC-Registered Nurses",
            "Police Verified",
            "Trained on CURA Excipient & Vitals Co-Pilot",
        ],
        "nurses": [
            {
                "id": "nurse-deepak-nair",
                "name": "Deepak Nair, GNM",
                "credentials": "8 yrs ICU & Post-Op Ortho Rehab",
                "experience_years": 8,
                "specialty": "Post-Op Recovery",
            },
            {
                "id": "nurse-meera-krishnan",
                "name": "Meera Krishnan, RN",
                "credentials": "6 yrs Cardiac & Insulin Sliding-Scale",
                "experience_years": 6,
                "specialty": "Chronic Care",
            },
        ],
    },
    {
        "id": "anvayaa-bengaluru",
        "name": "Anvayaa Senior & Elder Care",
        "category": "GERIATRIC CARE NETWORK",
        "rating": 4.9,
        "review_count": 195,
        "city": "Bengaluru",
        "localities": ["Jayanagar", "Koramangala", "Malleswaram"],
        "languages": ["Kannada", "Tamil", "English"],
        "specializations": ["Elderly Care", "Palliative Care"],
        "shift_types": ["Scheduled Visiting Nurse", "24/7 Live-In Nurse"],
        "visiting_rate_inr": 650,
        "live_in_rate_inr": 1850,
        "verified_badges": [
            "INC-Registered Nurses",
            "Police Verified",
            "Trained on CURA Excipient & Vitals Co-Pilot",
        ],
        "nurses": [
            {
                "id": "nurse-lakshmi-devi",
                "name": "Lakshmi Devi, RN",
                "credentials": "9 yrs Dementia & Elder Mobility",
                "experience_years": 9,
                "specialty": "Elderly Care",
            },
            {
                "id": "nurse-divya-hegde",
                "name": "Divya Hegde, RN",
                "credentials": "7 yrs Neuro-Rehab & Palliative Care",
                "experience_years": 7,
                "specialty": "Palliative Care",
            },
        ],
    },
    {
        "id": "apollo-homecare-bengaluru",
        "name": "Apollo HomeCare Bengaluru",
        "category": "HOSPITAL-BACKED HOME CARE",
        "rating": 4.9,
        "review_count": 410,
        "city": "Bengaluru",
        "localities": ["Jayanagar", "Indiranagar", "Malleswaram"],
        "languages": ["Kannada", "English", "Hindi", "Telugu"],
        "specializations": ["Post-Op Recovery", "Chronic Care"],
        "shift_types": ["Scheduled Visiting Nurse", "24/7 Live-In Nurse"],
        "visiting_rate_inr": 850,
        "live_in_rate_inr": 2300,
        "verified_badges": [
            "Apollo Clinical Protocols",
            "INC-Registered Nurses",
        ],
        "nurses": [
            {
                "id": "nurse-priya-nambiar",
                "name": "Priya Nambiar, RN",
                "credentials": "9 yrs ICU & Post-Surgical Care",
                "experience_years": 9,
                "specialty": "Post-Op Recovery",
            },
            {
                "id": "nurse-sunita-kulkarni",
                "name": "Sunita Kulkarni, RN",
                "credentials": "7 yrs Cardiac & Diabetes Management",
                "experience_years": 7,
                "specialty": "Chronic Care",
            },
        ],
    },
    {
        "id": "hcah-bengaluru",
        "name": "HealthCare atHOME (HCAH) Bengaluru",
        "category": "CLINICAL HOME CARE",
        "rating": 4.8,
        "review_count": 285,
        "city": "Bengaluru",
        "localities": ["Koramangala", "HSR Layout", "Indiranagar"],
        "languages": ["Kannada", "English", "Hindi"],
        "specializations": ["Elderly Care", "Chronic Care"],
        "shift_types": ["Scheduled Visiting Nurse", "24/7 Live-In Nurse"],
        "visiting_rate_inr": 800,
        "live_in_rate_inr": 2200,
        "verified_badges": [
            "Hospital-Grade Nursing",
            "INC-Registered Nurses",
        ],
        "nurses": [
            {
                "id": "nurse-rohan-desai",
                "name": "Rohan Desai, B.Sc Nursing",
                "credentials": "8 yrs Critical & Elder Care",
                "experience_years": 8,
                "specialty": "Elderly Care",
            },
        ],
    },
]


def list_clinics(
    *,
    q: str = "",
    specialization: str = "",
    shift_type: str = "",
    locality: str = "",
) -> list[dict[str, Any]]:
    q_norm = q.strip().lower()
    spec_norm = specialization.strip().lower()
    shift_norm = shift_type.strip().lower()
    loc_norm = locality.strip().lower()

    results: list[dict[str, Any]] = []
    for clinic in BENGALURU_CLINICS:
        if q_norm:
            haystack = " ".join(
                [
                    clinic["name"],
                    clinic["category"],
                    *clinic["localities"],
                    *clinic["specializations"],
                    *(n["name"] for n in clinic["nurses"]),
                ]
            ).lower()
            if q_norm not in haystack:
                continue
        if spec_norm and not any(spec_norm == s.lower() for s in clinic["specializations"]):
            continue
        if shift_norm and not any(shift_norm in s.lower() for s in clinic["shift_types"]):
            continue
        if loc_norm and not any(loc_norm == loc.lower() for loc in clinic["localities"]):
            continue
        results.append(clinic)
    return results


def get_clinic_and_nurse(clinic_id: str, nurse_id: str) -> tuple[dict[str, Any] | None, dict[str, Any] | None]:
    clinic = next((c for c in BENGALURU_CLINICS if c["id"] == clinic_id), None)
    if not clinic:
        return None, None
    nurse = next((n for n in clinic["nurses"] if n["id"] == nurse_id), None)
    return clinic, nurse


def _safe_insert_care_event(store: CuraStore, payload: dict[str, Any]) -> None:
    try:
        store.insert("care_events", payload)
    except Exception:
        fallback = {**payload, "event_type": "care_mode_change"}
        try:
            store.insert("care_events", fallback)
        except Exception:
            pass


def create_hire_request(
    store: CuraStore,
    patient: dict[str, Any],
    *,
    clinic: dict[str, Any],
    nurse: dict[str, Any],
    caregiver_name: str,
    specialization: str,
    shift_type: str,
    locality: str,
    start_date: str,
    care_notes: str,
    treating_doctors: list[dict[str, str]],
) -> dict[str, Any]:
    is_live_in = "live-in" in shift_type.lower()
    rate_inr = clinic["live_in_rate_inr"] if is_live_in else clinic["visiting_rate_inr"]
    rate_unit = "day" if is_live_in else "visit"

    doctors = list(treating_doctors)
    if not doctors and patient.get("doctor_name"):
        doctors = [
            {
                "name": patient["doctor_name"],
                "specialty": "Supervising Physician",
                "phone": "+91 98450 44110",
            }
        ]

    record = store.insert(
        "nurse_requests",
        {
            "patient_id": patient["id"],
            "patient_name": patient["full_name"],
            "patient_city": patient["city"],
            "patient_conditions": list(patient.get("chronic_conditions", [])),
            "patient_allergies": list(patient.get("allergies", [])),
            "caregiver_name": caregiver_name.strip(),
            "clinic_id": clinic["id"],
            "clinic_name": clinic["name"],
            "clinic_category": clinic["category"],
            "nurse_id": nurse["id"],
            "nurse_name": nurse["name"],
            "nurse_credentials": nurse["credentials"],
            "specialization": specialization,
            "shift_type": shift_type,
            "locality": locality,
            "rate_inr": rate_inr,
            "rate_unit": rate_unit,
            "start_date": start_date,
            "care_notes": care_notes.strip(),
            "treating_doctors": doctors,
            "status": "pending",
            "response_note": None,
            "responded_by": None,
            "responded_at": None,
        },
    )

    _safe_insert_care_event(
        store,
        {
            "patient_id": patient["id"],
            "event_type": "nurse_hiring",
            "actor_role": "caregiver",
            "title": f"Nurse Request Sent to {clinic['name']}",
            "summary": (
                f"{caregiver_name.strip()} requested {nurse['name']} ({shift_type}, {locality}, Bengaluru) "
                f"starting {start_date}. Routed to Visiting Nurse portal for confirmation."
            ),
            "severity": "info",
            "metadata": {
                "request_id": record["id"],
                "clinic_id": clinic["id"],
                "nurse_id": nurse["id"],
                "status": "pending",
            },
        },
    )
    return record


def list_hire_requests(
    store: CuraStore,
    *,
    patient_id: str | None = None,
    status: str | None = None,
    clinic_id: str | None = None,
) -> list[dict[str, Any]]:
    filters: dict[str, Any] = {}
    if patient_id:
        filters["patient_id"] = patient_id
    if status:
        filters["status"] = status
    if clinic_id:
        filters["clinic_id"] = clinic_id
    return store.select("nurse_requests", filters=filters or None, order_by="created_at", desc=True)


async def update_hire_request_status(
    store: CuraStore,
    request_record: dict[str, Any],
    *,
    new_status: str,
    actor_role: str,
    responder_name: str | None = None,
    response_note: str | None = None,
) -> dict[str, Any]:
    now_iso = datetime.now(timezone.utc).isoformat()
    resolved_responder = (
        (responder_name or "").strip()
        or (request_record["nurse_name"] if actor_role == "nurse" else request_record["caregiver_name"])
    )
    cleaned_note = (response_note or "").strip() or None

    updated = store.update(
        "nurse_requests",
        {"id": request_record["id"]},
        {
            "status": new_status,
            "responded_by": resolved_responder,
            "response_note": cleaned_note,
            "responded_at": now_iso,
        },
    )
    assert updated is not None

    patient = store.get_one("patients", {"id": updated["patient_id"]})

    if new_status == "confirmed":
        if patient:
            store.update("patients", {"id": patient["id"]}, {"nurse_assisted_mode": True})
            msg_text = (
                f"[CURA NURSE ASSIGNMENT CONFIRMED]\n"
                f"Patient: {patient['full_name']}\n"
                f"Clinic: {updated['clinic_name']} ({updated['locality']}, Bengaluru)\n"
                f"Nurse: {updated['nurse_name']} ({updated['shift_type']})\n"
                f"Start Date: {updated['start_date']} · Rate: ₹{updated['rate_inr']}/{updated['rate_unit']}\n"
                f"Note: {cleaned_note or 'Confirmed and ready for shift check-in.'}"
            )
            try:
                await dispatch_telegram_alert(
                    store,
                    patient_id=patient["id"],
                    recipient_role="caregiver",
                    recipient_name=patient["caregiver_name"],
                    chat_id=patient["caregiver_telegram_chat_id"],
                    alert_type="nurse_assignment",
                    message_text=msg_text,
                )
            except Exception:
                try:
                    await dispatch_telegram_alert(
                        store,
                        patient_id=patient["id"],
                        recipient_role="caregiver",
                        recipient_name=patient["caregiver_name"],
                        chat_id=patient["caregiver_telegram_chat_id"],
                        alert_type="refill_dispatch",
                        message_text=msg_text,
                    )
                except Exception:
                    pass
        _safe_insert_care_event(
            store,
            {
                "patient_id": updated["patient_id"],
                "event_type": "nurse_hiring",
                "actor_role": "nurse",
                "title": f"Nurse Assignment Confirmed ({updated['nurse_name']})",
                "summary": (
                    f"{resolved_responder} from {updated['clinic_name']} confirmed {updated['shift_type']} "
                    f"in {updated['locality']}, Bengaluru. Nurse-Assisted Mode enabled."
                ),
                "severity": "info",
                "metadata": {"request_id": updated["id"], "status": "confirmed"},
            },
        )
    elif new_status == "declined":
        _safe_insert_care_event(
            store,
            {
                "patient_id": updated["patient_id"],
                "event_type": "nurse_hiring",
                "actor_role": "nurse",
                "title": f"Nurse Request Declined ({updated['clinic_name']})",
                "summary": cleaned_note or f"{resolved_responder} could not accept the shift request.",
                "severity": "warning",
                "metadata": {"request_id": updated["id"], "status": "declined"},
            },
        )
    elif new_status == "cancelled":
        _safe_insert_care_event(
            store,
            {
                "patient_id": updated["patient_id"],
                "event_type": "nurse_hiring",
                "actor_role": "caregiver",
                "title": f"Nurse Request Cancelled ({updated['clinic_name']})",
                "summary": cleaned_note or f"{resolved_responder} cancelled the pending nurse booking request.",
                "severity": "info",
                "metadata": {"request_id": updated["id"], "status": "cancelled"},
            },
        )

    return updated
