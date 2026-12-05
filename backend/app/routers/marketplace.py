from __future__ import annotations

from copy import deepcopy
from datetime import datetime, timezone
from typing import Any
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Query

from app.db import CuraStore, get_store
from app.routers.patients import require_patient
from app.schemas import (
    NurseBookingCreateRequest,
    NurseBookingListResponse,
    NurseBookingRecord,
    NursingHomeListResponse,
    NursingHomeListing,
)

router = APIRouter(tags=["Nursing Home & Nurse Marketplace"])

NURSING_HOMES_CATALOG: list[dict[str, Any]] = [
    {
        "id": "nh-sahyadri-pune",
        "name": "Sahyadri Senior Care & Nursing Home",
        "city": "Pune",
        "locality": "Shivajinagar · Deccan Gymkhana",
        "pincode": "411004",
        "distance_km": 1.4,
        "accreditation": "NABH Accredited Home Care",
        "rating": 4.9,
        "review_count": 142,
        "established_year": 2016,
        "response_sla": "Nurse arrival within 90 mins",
        "specialties": [
            "Diabetes & Hypertension",
            "Medication & Excipient Safety",
            "Post-Hospitalization Recovery",
        ],
        "highlights": [
            "24/7 physician-on-call escalation",
            "Daily digital vitals & shift handoff sync",
            "Zero-substitution excipient verification trained",
        ],
        "starting_rate_inr": 850,
        "supports_live_in": True,
        "nurses": [
            {
                "id": "nurse-kavita-rao",
                "nursing_home_id": "nh-sahyadri-pune",
                "full_name": "Nurse Kavita Rao",
                "qualification": "B.Sc Nursing · RN-MH-4092",
                "experience_years": 8,
                "languages": ["Marathi", "Hindi", "English"],
                "specialties": ["Diabetes & Insulin Care", "BP Drift Monitoring", "Geriatric Vitals"],
                "shift_options": ["Morning Shift (08:00-16:00)", "Evening Shift (16:00-22:00)", "Single Home Visit"],
                "rate_per_shift_inr": 950,
                "visit_rate_inr": 550,
                "rating": 4.9,
                "verified": True,
                "available_today": True,
            },
            {
                "id": "nurse-snehal-kulkarni",
                "nursing_home_id": "nh-sahyadri-pune",
                "full_name": "Nurse Snehal Kulkarni",
                "qualification": "GNM · Geriatric Care Diploma",
                "experience_years": 6,
                "languages": ["Marathi", "Hindi"],
                "specialties": ["Night Vitals Watch", "Hypoglycemia Prevention", "Bedside Care"],
                "shift_options": ["Evening Shift (16:00-22:00)", "Night Shift (22:00-08:00)"],
                "rate_per_shift_inr": 850,
                "visit_rate_inr": 500,
                "rating": 4.8,
                "verified": True,
                "available_today": True,
            },
        ],
    },
    {
        "id": "nh-deccan-geriatric",
        "name": "Deccan Geriatric & Home Nursing Centre",
        "city": "Pune",
        "locality": "Kothrud · Paud Road",
        "pincode": "411038",
        "distance_km": 3.1,
        "accreditation": "ISO 9001 Clinical Elder Care",
        "rating": 4.8,
        "review_count": 98,
        "established_year": 2018,
        "response_sla": "Same-day shift start",
        "specialties": [
            "Polypharmacy & NTI Drugs",
            "Mobility & Fall Prevention",
            "24-Hour Live-in Nursing",
        ],
        "highlights": [
            "Dedicated thyroid & cardiac NTI medication monitoring",
            "Multilingual geriatric nurses",
            "Flexible 7-day and 30-day respite packages",
        ],
        "starting_rate_inr": 800,
        "supports_live_in": True,
        "nurses": [
            {
                "id": "nurse-pradeep-deshpande",
                "nursing_home_id": "nh-deccan-geriatric",
                "full_name": "Nurse Pradeep Deshpande",
                "qualification": "B.Sc Nursing · ICU & Elder Care",
                "experience_years": 10,
                "languages": ["Marathi", "Hindi", "English"],
                "specialties": ["Post-ICU Home Care", "Hypertension Crisis Watch", "24-Hour Live-in"],
                "shift_options": ["Morning Shift (08:00-16:00)", "24-Hour Live-in"],
                "rate_per_shift_inr": 1100,
                "visit_rate_inr": 650,
                "rating": 4.9,
                "verified": True,
                "available_today": True,
            },
            {
                "id": "nurse-ashwini-more",
                "nursing_home_id": "nh-deccan-geriatric",
                "full_name": "Nurse Ashwini More",
                "qualification": "ANM · Chronic Care Specialist",
                "experience_years": 5,
                "languages": ["Marathi", "Hindi"],
                "specialties": ["Daily Meds & Sugar Checks", "Jan Aushadhi Regimen Support"],
                "shift_options": ["Morning Shift (08:00-16:00)", "Single Home Visit"],
                "rate_per_shift_inr": 800,
                "visit_rate_inr": 450,
                "rating": 4.7,
                "verified": True,
                "available_today": True,
            },
        ],
    },
    {
        "id": "nh-arogya-niketan-pune",
        "name": "Arogya Niketan Elder Care & Nursing Home",
        "city": "Pune",
        "locality": "Baner · Balewadi High Street",
        "pincode": "411045",
        "distance_km": 5.8,
        "accreditation": "State Registered Nursing Home",
        "rating": 4.7,
        "review_count": 63,
        "established_year": 2019,
        "response_sla": "Within 3 hours",
        "specialties": [
            "Assisted Living & Home Visits",
            "Diabetes & Dietary Care",
            "Post-Hospitalization Recovery",
        ],
        "highlights": [
            "Short-term respite stays & home transition nurses",
            "In-house dietitian coordination for low-sodium regimens",
            "Weekly family & doctor summary reports",
        ],
        "starting_rate_inr": 900,
        "supports_live_in": True,
        "nurses": [
            {
                "id": "nurse-meera-patwardhan",
                "nursing_home_id": "nh-arogya-niketan-pune",
                "full_name": "Nurse Meera Patwardhan",
                "qualification": "GNM · Diabetic Foot & Vitals Care",
                "experience_years": 7,
                "languages": ["Marathi", "Hindi", "English"],
                "specialties": ["Diabetes & Dietary Care", "Wound Dressing", "Vitals Logging"],
                "shift_options": ["Morning Shift (08:00-16:00)", "Evening Shift (16:00-22:00)", "24-Hour Live-in"],
                "rate_per_shift_inr": 900,
                "visit_rate_inr": 520,
                "rating": 4.8,
                "verified": True,
                "available_today": True,
            },
        ],
    },
    {
        "id": "nh-jayanagar-wellness",
        "name": "Jayanagar Elder Wellness & Nursing Home",
        "city": "Bengaluru",
        "locality": "Jayanagar 4th Block",
        "pincode": "560011",
        "distance_km": 0.9,
        "accreditation": "QAI Certified Home Health",
        "rating": 4.9,
        "review_count": 164,
        "established_year": 2015,
        "response_sla": "Nurse arrival within 60 mins",
        "specialties": [
            "Diabetes & Hypertension",
            "Cardiac & SpO2 Telemetry",
            "Memory & Dementia Support",
        ],
        "highlights": [
            "1 km from Jayanagar PMBJP Jan Aushadhi Kendra",
            "Strict adherence to doctor-approved sliding scales",
            "Background-verified senior nursing staff",
        ],
        "starting_rate_inr": 900,
        "supports_live_in": True,
        "nurses": [
            {
                "id": "nurse-lakshmi-narayanan",
                "nursing_home_id": "nh-jayanagar-wellness",
                "full_name": "Nurse Lakshmi Narayanan",
                "qualification": "B.Sc Nursing · RN-KA-7814",
                "experience_years": 9,
                "languages": ["Kannada", "Tamil", "English", "Hindi"],
                "specialties": ["Hypertension & SpO2", "Sulfite-Safe Medication Audit", "Shift Handoffs"],
                "shift_options": ["Morning Shift (08:00-16:00)", "Evening Shift (16:00-22:00)", "24-Hour Live-in"],
                "rate_per_shift_inr": 1050,
                "visit_rate_inr": 600,
                "rating": 4.9,
                "verified": True,
                "available_today": True,
            },
            {
                "id": "nurse-divya-gowda",
                "nursing_home_id": "nh-jayanagar-wellness",
                "full_name": "Nurse Divya Gowda",
                "qualification": "GNM · Geriatric & Palliative Care",
                "experience_years": 7,
                "languages": ["Kannada", "English"],
                "specialties": ["Night Monitoring", "Fasting Glucose Checks", "Single Home Visit"],
                "shift_options": ["Night Shift (22:00-08:00)", "Single Home Visit"],
                "rate_per_shift_inr": 900,
                "visit_rate_inr": 550,
                "rating": 4.8,
                "verified": True,
                "available_today": True,
            },
        ],
    },
    {
        "id": "nh-indiranagar-guild",
        "name": "Indiranagar Rehab & Visiting Nurse Guild",
        "city": "Bengaluru",
        "locality": "Indiranagar · 100 Feet Road",
        "pincode": "560038",
        "distance_km": 6.4,
        "accreditation": "NABH Accredited Home Nursing",
        "rating": 4.7,
        "review_count": 76,
        "established_year": 2017,
        "response_sla": "Same-day shift start",
        "specialties": [
            "Post-Hospitalization Recovery",
            "Polypharmacy & NTI Drugs",
            "24-Hour Live-in Nursing",
        ],
        "highlights": [
            "Critical-care trained nurses for complex regimens",
            "Real-time caregiver Telegram & timeline updates",
            "Zero hidden agency fees",
        ],
        "starting_rate_inr": 1200,
        "supports_live_in": True,
        "nurses": [
            {
                "id": "nurse-joseph-mathew",
                "nursing_home_id": "nh-indiranagar-guild",
                "full_name": "Nurse Joseph Mathew",
                "qualification": "M.Sc Critical Care Nursing",
                "experience_years": 11,
                "languages": ["English", "Malayalam", "Kannada", "Hindi"],
                "specialties": ["Post-Hospitalization", "Complex Polypharmacy", "24-Hour Live-in"],
                "shift_options": ["Morning Shift (08:00-16:00)", "24-Hour Live-in", "Single Home Visit"],
                "rate_per_shift_inr": 1300,
                "visit_rate_inr": 750,
                "rating": 4.9,
                "verified": True,
                "available_today": True,
            },
        ],
    },
]

_BOOKINGS_BY_PATIENT: dict[str, list[dict[str, Any]]] = {}


def reset_marketplace_bookings() -> None:
    _BOOKINGS_BY_PATIENT.clear()


def _find_home_and_nurse(nursing_home_id: str, nurse_id: str) -> tuple[dict[str, Any], dict[str, Any]]:
    for home in NURSING_HOMES_CATALOG:
        if home["id"] == nursing_home_id:
            for nurse in home["nurses"]:
                if nurse["id"] == nurse_id:
                    return home, nurse
            raise HTTPException(
                status_code=404,
                detail={"detail": f"Nurse {nurse_id} not found in nursing home {nursing_home_id}.", "error_code": "NURSE_NOT_FOUND"},
            )
    raise HTTPException(
        status_code=404,
        detail={"detail": f"Nursing home {nursing_home_id} not found.", "error_code": "NURSING_HOME_NOT_FOUND"},
    )


def _estimate_booking_total(nurse: dict[str, Any], shift_type: str, duration_days: int) -> int:
    s_lower = shift_type.lower()
    if "single" in s_lower or "visit" in s_lower:
        return int(nurse["visit_rate_inr"]) * duration_days
    if "24" in s_lower or "live-in" in s_lower:
        return int(round(nurse["rate_per_shift_inr"] * 2.2)) * duration_days
    return int(nurse["rate_per_shift_inr"]) * duration_days


@router.get("/marketplace/nursing-homes", response_model=NursingHomeListResponse)
def list_nursing_homes(
    city: str = Query(default="", description="Filter by city (e.g. Pune, Bengaluru)"),
    specialty: str = Query(default="", description="Filter by clinical specialty"),
    q: str = Query(default="", description="Search nursing home, locality, or nurse name"),
) -> NursingHomeListResponse:
    c_low = city.strip().lower()
    s_low = specialty.strip().lower()
    q_low = q.strip().lower()

    results: list[NursingHomeListing] = []
    for home in NURSING_HOMES_CATALOG:
        if c_low and home["city"].lower() != c_low:
            continue
        if s_low:
            home_specs = " ".join(home["specialties"] + [sp for n in home["nurses"] for sp in n["specialties"]]).lower()
            if s_low not in home_specs:
                continue
        if q_low:
            haystack = " ".join(
                [
                    home["name"],
                    home["city"],
                    home["locality"],
                    home["accreditation"],
                    *home["specialties"],
                    *[n["full_name"] for n in home["nurses"]],
                    *[n["qualification"] for n in home["nurses"]],
                ]
            ).lower()
            if q_low not in haystack:
                continue
        results.append(NursingHomeListing(**deepcopy(home)))

    return NursingHomeListResponse(nursing_homes=results)


@router.get("/patients/{patient_id}/nurse-bookings", response_model=NurseBookingListResponse)
def list_patient_nurse_bookings(
    patient_id: str,
    store: CuraStore = Depends(get_store),
) -> NurseBookingListResponse:
    require_patient(store, patient_id)
    bookings = [deepcopy(b) for b in _BOOKINGS_BY_PATIENT.get(patient_id, [])]
    bookings.sort(key=lambda b: b["created_at"], reverse=True)
    return NurseBookingListResponse(patient_id=patient_id, bookings=[NurseBookingRecord(**b) for b in bookings])


@router.post("/patients/{patient_id}/nurse-bookings", response_model=NurseBookingRecord, status_code=201)
def create_patient_nurse_booking(
    patient_id: str,
    body: NurseBookingCreateRequest,
    store: CuraStore = Depends(get_store),
) -> NurseBookingRecord:
    patient = require_patient(store, patient_id)
    home, nurse = _find_home_and_nurse(body.nursing_home_id, body.nurse_id)

    nurse_mode_enabled = bool(patient.get("nurse_assisted_mode"))
    if body.enable_nurse_assisted_mode and not nurse_mode_enabled:
        store.update("patients", {"id": patient_id}, {"nurse_assisted_mode": True})
        nurse_mode_enabled = True
        store.insert(
            "care_events",
            {
                "patient_id": patient_id,
                "event_type": "care_mode_change",
                "actor_role": "caregiver",
                "title": "Switched to Nurse-Assisted Mode via Marketplace",
                "summary": (
                    f"{body.caregiver_name} booked {nurse['full_name']} ({home['name']}) "
                    f"for {body.shift_type} starting {body.start_date}."
                ),
                "severity": "info",
                "metadata": {
                    "nurse_assisted_mode": True,
                    "nursing_home_id": home["id"],
                    "nurse_id": nurse["id"],
                },
            },
        )

    booking = {
        "id": str(uuid4()),
        "patient_id": patient_id,
        "nursing_home_id": home["id"],
        "nursing_home_name": home["name"],
        "nursing_home_locality": f"{home['locality']}, {home['city']}",
        "nurse_id": nurse["id"],
        "nurse_name": nurse["full_name"],
        "nurse_qualification": nurse["qualification"],
        "caregiver_name": body.caregiver_name.strip(),
        "shift_type": body.shift_type.strip(),
        "start_date": body.start_date.strip(),
        "duration_days": body.duration_days,
        "estimated_total_inr": _estimate_booking_total(nurse, body.shift_type, body.duration_days),
        "notes": body.notes.strip() if body.notes else None,
        "status": "confirmed",
        "nurse_assisted_mode_enabled": nurse_mode_enabled,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    _BOOKINGS_BY_PATIENT.setdefault(patient_id, []).append(booking)
    return NurseBookingRecord(**booking)


@router.patch("/patients/{patient_id}/nurse-bookings/{booking_id}/cancel", response_model=NurseBookingRecord)
def cancel_patient_nurse_booking(
    patient_id: str,
    booking_id: str,
    store: CuraStore = Depends(get_store),
) -> NurseBookingRecord:
    require_patient(store, patient_id)
    for booking in _BOOKINGS_BY_PATIENT.get(patient_id, []):
        if booking["id"] == booking_id:
            booking["status"] = "cancelled"
            return NurseBookingRecord(**deepcopy(booking))
    raise HTTPException(
        status_code=404,
        detail={"detail": f"Booking {booking_id} not found for patient {patient_id}.", "error_code": "BOOKING_NOT_FOUND"},
    )
