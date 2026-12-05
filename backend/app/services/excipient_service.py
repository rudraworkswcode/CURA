from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path
from typing import Any

from app.db import CuraStore
from app.services.telegram_service import dispatch_telegram_alert

DATASET_PATH = Path(__file__).resolve().parent.parent / "data" / "indian_excipients.json"
DIABETIC_SUGAR_POLYPHARMACY_LIMIT_MG = 250.0


@lru_cache
def load_excipient_catalog() -> list[dict[str, Any]]:
    with DATASET_PATH.open("r", encoding="utf-8") as fh:
        return json.load(fh)


def search_catalog(query: str = "") -> list[dict[str, Any]]:
    catalog = load_excipient_catalog()
    q = query.strip().lower()
    if not q:
        return catalog
    results: list[dict[str, Any]] = []
    for entry in catalog:
        haystack = " ".join(
            [entry["brand_name"], entry["active_salt"], *entry.get("aliases", [])]
        ).lower()
        if q in haystack:
            results.append(entry)
    return results


def lookup_medication(brand_name: str, active_salt: str | None = None) -> dict[str, Any] | None:
    catalog = load_excipient_catalog()
    b_norm = brand_name.strip().lower()
    for entry in catalog:
        if entry["brand_name"].lower() == b_norm:
            return entry
        if any(alias.lower() == b_norm for alias in entry.get("aliases", [])):
            return entry
    # Substring fallback on brand name
    for entry in catalog:
        if b_norm and (b_norm in entry["brand_name"].lower() or entry["brand_name"].lower() in b_norm):
            return entry
    # Fallback on active salt if provided
    if active_salt:
        s_norm = active_salt.strip().lower()
        for entry in catalog:
            if s_norm in entry["active_salt"].lower():
                return entry
    return None


def compute_polypharmacy_load(
    prescriptions: list[dict[str, Any]],
    daily_sodium_limit_mg: float,
) -> dict[str, Any]:
    total_sodium = 0.0
    total_sugar = 0.0
    dyes: set[str] = set()
    allergens: set[str] = set()

    for rx in prescriptions:
        doses = max(1, int(rx.get("doses_per_day", 1)))
        for exc in rx.get("excipients", []):
            cat = exc.get("category", "")
            mg = float(exc.get("mg_per_unit", 0.0)) * doses
            tags = {t.lower() for t in exc.get("risk_tags", [])}
            if cat == "sodium" or "hypertension_sodium" in tags:
                total_sodium += mg
            if cat == "sugar" or "diabetes_hidden_sugar" in tags:
                total_sugar += mg
            if cat == "dye":
                dyes.add(exc["name"])
            if cat == "allergen":
                allergens.add(exc["name"])

    total_sodium = round(total_sodium, 2)
    total_sugar = round(total_sugar, 2)
    return {
        "total_active_medications": len(prescriptions),
        "daily_excipient_sodium_mg": total_sodium,
        "daily_sodium_limit_mg": round(float(daily_sodium_limit_mg), 2),
        "sodium_limit_exceeded": total_sodium > float(daily_sodium_limit_mg),
        "daily_excipient_sugar_mg": total_sugar,
        "flagged_dyes": sorted(dyes),
        "flagged_allergens": sorted(allergens),
    }


async def analyze_medications_for_patient(
    store: CuraStore,
    patient: dict[str, Any],
    items: list[dict[str, Any]],
    *,
    actor_role: str,
    extraction_source: str,
    ocr_used: bool,
    ocr_mock_fallback_used: bool = False,
    save_to_regimen: bool = True,
) -> dict[str, Any]:
    """Deterministic excipient extraction, allergy/condition/NTI/polypharmacy cross-check, and doctor escalation.

    Clinical safety rule: NEVER recommends or swaps prescription drugs autonomously.
    """
    patient_id = patient["id"]
    allergies = [a.lower().strip() for a in patient.get("allergies", [])]
    conditions = {c.lower().strip() for c in patient.get("chronic_conditions", [])}
    existing_rx = store.select("prescriptions", filters={"patient_id": patient_id, "active": True})

    analyzed_meds: list[dict[str, Any]] = []
    new_conflicts: list[dict[str, Any]] = []
    working_regimen = list(existing_rx)

    for raw in items:
        brand_input = raw["brand_name"].strip()
        doses_per_day = max(1, int(raw.get("doses_per_day", 1)))
        match = lookup_medication(brand_input, raw.get("active_salt"))

        if match:
            brand_name = match["brand_name"]
            active_salt = match["active_salt"]
            strength = raw.get("strength") or match["strength"]
            is_jan_aushadhi = bool(match["is_jan_aushadhi"])
            is_nti_drug = bool(match["is_nti_drug"])
            excipients = match["excipients"]
            matched = True
        else:
            brand_name = brand_input
            active_salt = raw.get("active_salt") or "Unknown Active Salt"
            strength = raw.get("strength") or "Unspecified"
            is_jan_aushadhi = "jan aushadhi" in brand_name.lower() or "pmbjp" in brand_name.lower()
            is_nti_drug = "levothyroxine" in active_salt.lower()
            excipients = []
            matched = False

        saved_rx_id: str | None = None
        rx_payload = {
            "patient_id": patient_id,
            "brand_name": brand_name,
            "active_salt": active_salt,
            "strength": strength,
            "doses_per_day": doses_per_day,
            "is_jan_aushadhi": is_jan_aushadhi,
            "is_nti_drug": is_nti_drug,
            "source": extraction_source,
            "excipients": excipients,
            "active": True,
        }
        if save_to_regimen:
            inserted_rx = store.insert("prescriptions", rx_payload)
            saved_rx_id = inserted_rx["id"]
            working_regimen.append(inserted_rx)
        else:
            working_regimen.append(rx_payload)

        analyzed_meds.append(
            {
                "prescription_id": saved_rx_id,
                "brand_name": brand_name,
                "active_salt": active_salt,
                "strength": strength,
                "doses_per_day": doses_per_day,
                "is_jan_aushadhi": is_jan_aushadhi,
                "is_nti_drug": is_nti_drug,
                "matched_in_dataset": matched,
                "excipients": excipients,
            }
        )

        # 1. Allergy & Chronic Condition checks per excipient
        for exc in excipients:
            exc_name = exc["name"]
            exc_lower = exc_name.lower()
            exc_cat = exc.get("category", "")
            exc_tags = [t.lower() for t in exc.get("risk_tags", [])]

            for allergy in allergies:
                if allergy and (allergy in exc_lower or any(allergy in t for t in exc_tags)):
                    alert = store.insert(
                        "excipient_alerts",
                        {
                            "patient_id": patient_id,
                            "prescription_id": saved_rx_id,
                            "severity": "critical",
                            "conflict_type": "allergy",
                            "excipient_name": exc_name,
                            "brand_name": brand_name,
                            "details": f"Matches patient documented allergy: {allergy}.",
                            "escalated_to_doctor": True,
                            "resolved": False,
                        },
                    )
                    new_conflicts.append(alert)

            if "diabetes_t2" in conditions and (exc_cat == "sugar" or "diabetes_hidden_sugar" in exc_tags):
                if float(exc.get("mg_per_unit", 0)) * doses_per_day >= 50.0:
                    alert = store.insert(
                        "excipient_alerts",
                        {
                            "patient_id": patient_id,
                            "prescription_id": saved_rx_id,
                            "severity": "warning",
                            "conflict_type": "chronic_condition",
                            "excipient_name": exc_name,
                            "brand_name": brand_name,
                            "details": f"Hidden sugar excipient ({exc.get('mg_per_unit', 0)} mg/tablet) flagged for Type 2 Diabetes.",
                            "escalated_to_doctor": True,
                            "resolved": False,
                        },
                    )
                    new_conflicts.append(alert)

            if "hypertension" in conditions and (exc_cat == "sodium" or "hypertension_sodium" in exc_tags):
                if float(exc.get("mg_per_unit", 0)) * doses_per_day >= 15.0:
                    alert = store.insert(
                        "excipient_alerts",
                        {
                            "patient_id": patient_id,
                            "prescription_id": saved_rx_id,
                            "severity": "warning",
                            "conflict_type": "chronic_condition",
                            "excipient_name": exc_name,
                            "brand_name": brand_name,
                            "details": f"Sodium-bearing excipient ({exc.get('mg_per_unit', 0)} mg/tablet) flagged for Hypertension.",
                            "escalated_to_doctor": True,
                            "resolved": False,
                        },
                    )
                    new_conflicts.append(alert)

        # 2. NTI Formulation / Excipient Shift Check (e.g., Levothyroxine brand/generic change)
        if is_nti_drug:
            same_salt_other_brands = [
                rx["brand_name"]
                for rx in existing_rx
                if rx.get("active_salt", "").lower() == active_salt.lower()
                and rx.get("brand_name", "").lower() != brand_name.lower()
            ]
            if same_salt_other_brands:
                primary_exc = excipients[0]["name"] if excipients else "Excipient Matrix"
                alert = store.insert(
                    "excipient_alerts",
                    {
                        "patient_id": patient_id,
                        "prescription_id": saved_rx_id,
                        "severity": "warning",
                        "conflict_type": "nti_excipient_shift",
                        "excipient_name": primary_exc,
                        "brand_name": brand_name,
                        "details": (
                            f"Narrow Therapeutic Index (NTI) formulation differs from active "
                            f"{same_salt_other_brands[0]}; doctor review and TSH monitoring required."
                        ),
                        "escalated_to_doctor": True,
                        "resolved": False,
                    },
                )
                new_conflicts.append(alert)

    # 3. Cumulative Polypharmacy Load Check
    poly_load = compute_polypharmacy_load(working_regimen, float(patient.get("daily_sodium_limit_mg", 50.0)))
    primary_brand = analyzed_meds[0]["brand_name"] if analyzed_meds else "Regimen"
    if poly_load["sodium_limit_exceeded"] and "hypertension" in conditions:
        alert = store.insert(
            "excipient_alerts",
            {
                "patient_id": patient_id,
                "prescription_id": analyzed_meds[0]["prescription_id"] if analyzed_meds else None,
                "severity": "critical" if poly_load["daily_excipient_sodium_mg"] >= poly_load["daily_sodium_limit_mg"] * 1.3 else "warning",
                "conflict_type": "polypharmacy_load",
                "excipient_name": "Cumulative Excipient Sodium",
                "brand_name": primary_brand,
                "details": (
                    f"Cumulative daily excipient sodium ({poly_load['daily_excipient_sodium_mg']} mg) "
                    f"exceeds patient limit ({poly_load['daily_sodium_limit_mg']} mg) across "
                    f"{poly_load['total_active_medications']} active medications."
                ),
                "escalated_to_doctor": True,
                "resolved": False,
            },
        )
        new_conflicts.append(alert)

    if "diabetes_t2" in conditions and poly_load["daily_excipient_sugar_mg"] > DIABETIC_SUGAR_POLYPHARMACY_LIMIT_MG:
        alert = store.insert(
            "excipient_alerts",
            {
                "patient_id": patient_id,
                "prescription_id": analyzed_meds[0]["prescription_id"] if analyzed_meds else None,
                "severity": "warning",
                "conflict_type": "polypharmacy_load",
                "excipient_name": "Cumulative Excipient Sugars",
                "brand_name": primary_brand,
                "details": (
                    f"Cumulative daily hidden excipient sugars ({poly_load['daily_excipient_sugar_mg']} mg) "
                    f"exceed {DIABETIC_SUGAR_POLYPHARMACY_LIMIT_MG} mg diabetic threshold."
                ),
                "escalated_to_doctor": True,
                "resolved": False,
            },
        )
        new_conflicts.append(alert)

    # 4. Immediate Telegram Escalation to Supervising Doctor (NEVER recommends swaps)
    telegram_msg_id: str | None = None
    doctor_escalation_sent = False
    if new_conflicts:
        lines = [
            f"[CURA EXCIPIENT ESCALATION]",
            f"Patient: {patient['full_name']} ({patient['age']}, {patient['city']})",
            f"Checked By: {actor_role.title()} ({extraction_source.upper()})",
            f"Medications Analyzed: {', '.join(m['brand_name'] for m in analyzed_meds)}",
            "Conflicts Flagged:",
        ]
        for c in new_conflicts[:6]:
            lines.append(f"- [{c['severity'].upper()} / {c['conflict_type']}] {c['excipient_name']} ({c['brand_name']}): {c['details']}")
        lines.append(
            f"Polypharmacy Load: Sodium {poly_load['daily_excipient_sodium_mg']}/{poly_load['daily_sodium_limit_mg']} mg | "
            f"Sugars {poly_load['daily_excipient_sugar_mg']} mg"
        )
        lines.append("Action Required: Supervising physician review requested. CURA has NOT recommended or swapped any drug.")

        tg_record = await dispatch_telegram_alert(
            store,
            patient_id=patient_id,
            recipient_role="doctor",
            recipient_name=patient["doctor_name"],
            chat_id=patient["doctor_telegram_chat_id"],
            alert_type="excipient_conflict",
            message_text="\n".join(lines),
        )
        telegram_msg_id = tg_record["id"]
        doctor_escalation_sent = True

        highest_sev = "critical" if any(c["severity"] == "critical" for c in new_conflicts) else "warning"
        store.insert(
            "care_events",
            {
                "patient_id": patient_id,
                "event_type": "excipient_alert",
                "actor_role": actor_role,
                "title": f"Excipient Conflict Escalated ({len(new_conflicts)} flag{'s' if len(new_conflicts) != 1 else ''})",
                "summary": f"{new_conflicts[0]['excipient_name']} in {new_conflicts[0]['brand_name']}. Escalated to {patient['doctor_name']}.",
                "severity": highest_sev,
                "metadata": {"telegram_message_id": telegram_msg_id, "conflict_count": len(new_conflicts)},
            },
        )

        notice = (
            f"Do not alter or substitute medications independently. "
            f"Conflict details have been escalated to {patient['doctor_name']} via Telegram."
        )
    else:
        notice = "No excipient conflicts detected against documented allergies or chronic conditions. Follow supervising doctor instructions."

    return {
        "patient_id": patient_id,
        "extraction_source": extraction_source,
        "ocr_used": ocr_used,
        "ocr_mock_fallback_used": ocr_mock_fallback_used,
        "analyzed_medications": analyzed_meds,
        "conflicts": new_conflicts,
        "polypharmacy_load": poly_load,
        "doctor_escalation_sent": doctor_escalation_sent,
        "telegram_message_id": telegram_msg_id,
        "autonomous_swap_recommended": False,
        "clinical_notice": notice,
    }
