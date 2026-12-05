from __future__ import annotations

import math
from typing import Any

from app.db import CuraStore
from app.services.telegram_service import dispatch_telegram_alert


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    d_lat = math.radians(lat2 - lat1)
    d_lon = math.radians(lon2 - lon1)
    a = (
        math.sin(d_lat / 2) ** 2
        + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(d_lon / 2) ** 2
    )
    return round(2 * r * math.asin(math.sqrt(a)), 2)


def find_nearest_verified_volunteer(
    volunteers: list[dict[str, Any]],
    patient_lat: float,
    patient_lon: float,
) -> tuple[dict[str, Any], float] | None:
    eligible = [v for v in volunteers if v.get("verified") is True and v.get("available") is True]
    if not eligible:
        return None
    ranked = sorted(
        (
            (v, haversine_km(patient_lat, patient_lon, float(v["latitude"]), float(v["longitude"])))
            for v in eligible
        ),
        key=lambda pair: pair[1],
    )
    return ranked[0]


async def dispatch_nearest_volunteer(
    store: CuraStore,
    *,
    patient: dict[str, Any],
    medications_requested: list[str],
    stock_days_remaining: int,
) -> dict[str, Any] | None:
    volunteers = store.select("volunteers", filters={"verified": True, "available": True})
    nearest = find_nearest_verified_volunteer(
        volunteers,
        float(patient["latitude"]),
        float(patient["longitude"]),
    )
    if not nearest:
        return None

    volunteer, distance_km = nearest
    dispatch_row = store.insert(
        "refill_dispatches",
        {
            "patient_id": patient["id"],
            "volunteer_id": volunteer["id"],
            "medications_requested": medications_requested,
            "stock_days_remaining": stock_days_remaining,
            "distance_km": distance_km,
            "kendra_name": volunteer["nearest_jan_aushadhi_kendra"],
            "status": "dispatched",
        },
    )

    msg_text = (
        f"[CURA JAN AUSHADHI REFILL DISPATCH]\n"
        f"Volunteer: {volunteer['full_name']} (Verified, {distance_km} km away)\n"
        f"Patient Area: {patient['city']} - {patient['pincode']} ({patient['full_name']})\n"
        f"Remaining Stock: {stock_days_remaining} day(s)\n"
        f"Kendra: {volunteer['nearest_jan_aushadhi_kendra']}\n"
        f"Medications: {', '.join(medications_requested)}\n"
        f"Note: Confirm exact brand/excipient match with caregiver ({patient['caregiver_name']}) before dispensing."
    )
    tg = await dispatch_telegram_alert(
        store,
        patient_id=patient["id"],
        recipient_role="volunteer",
        recipient_name=volunteer["full_name"],
        chat_id=volunteer["telegram_chat_id"],
        alert_type="refill_dispatch",
        message_text=msg_text,
    )

    store.insert(
        "care_events",
        {
            "patient_id": patient["id"],
            "event_type": "refill_dispatch",
            "actor_role": "system",
            "title": f"Jan Aushadhi Volunteer Dispatched: {volunteer['full_name']}",
            "summary": f"Dispatched for {', '.join(medications_requested)} via {volunteer['nearest_jan_aushadhi_kendra']} ({distance_km} km).",
            "severity": "info",
            "metadata": {"dispatch_id": dispatch_row["id"], "telegram_message_id": tg["id"]},
        },
    )

    return {
        "dispatch_id": dispatch_row["id"],
        "patient_id": patient["id"],
        "volunteer": {
            "id": volunteer["id"],
            "full_name": volunteer["full_name"],
            "pincode": volunteer["pincode"],
            "nearest_jan_aushadhi_kendra": volunteer["nearest_jan_aushadhi_kendra"],
            "verified": volunteer["verified"],
        },
        "distance_km": distance_km,
        "medications_requested": medications_requested,
        "stock_days_remaining": stock_days_remaining,
        "status": dispatch_row["status"],
        "telegram_message_id": tg["id"],
        "created_at": dispatch_row["created_at"],
    }
