from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from app.config import get_settings
from app.db import CuraStore
from app.services.telegram_service import dispatch_telegram_alert
from app.services.volunteer_service import dispatch_nearest_volunteer

# HARD CLINICAL SAFETY GUARDRAIL:
# This module MUST remain 100% deterministic. Never import or call any LLM/GenAI SDK here.


def evaluate_vitals_deterministic(
    *,
    systolic_bp: int,
    diastolic_bp: int,
    fasting_glucose_mg_dl: int,
    spo2_percent: int,
    rules_json: dict[str, Any],
    already_locked: bool,
    existing_lock_reason: str | None,
    doctor_name: str,
) -> dict[str, Any]:
    """Pure deterministic evaluation against doctor-pre-approved sliding-scale JSON rules."""
    if already_locked:
        reason = existing_lock_reason or "Active danger-threshold lock"
        return {
            "evaluation_status": "danger_locked",
            "matched_rule_label": "DOSAGE_LOCK_ACTIVE",
            "dosage_instruction": (
                f"DOSAGE LOCKED ({reason}). Do not administer unapproved dosage adjustments; "
                f"await unlock from {doctor_name}."
            ),
            "breached_danger": False,
            "lock_reason": reason,
        }

    danger = rules_json["danger_thresholds"]
    breaches: list[str] = []
    if systolic_bp >= danger["max_systolic_bp"]:
        breaches.append(f"Systolic BP {systolic_bp} mmHg >= danger threshold {danger['max_systolic_bp']} mmHg")
    if systolic_bp <= danger["min_systolic_bp"]:
        breaches.append(f"Systolic BP {systolic_bp} mmHg <= danger threshold {danger['min_systolic_bp']} mmHg")
    if diastolic_bp >= danger["max_diastolic_bp"]:
        breaches.append(f"Diastolic BP {diastolic_bp} mmHg >= danger threshold {danger['max_diastolic_bp']} mmHg")
    if fasting_glucose_mg_dl <= danger["min_fasting_glucose"]:
        breaches.append(f"Fasting Glucose {fasting_glucose_mg_dl} mg/dL <= danger threshold {danger['min_fasting_glucose']} mg/dL")
    if fasting_glucose_mg_dl >= danger["max_fasting_glucose"]:
        breaches.append(f"Fasting Glucose {fasting_glucose_mg_dl} mg/dL >= danger threshold {danger['max_fasting_glucose']} mg/dL")
    if spo2_percent < danger["min_spo2_percent"]:
        breaches.append(f"SpO2 {spo2_percent}% < danger threshold {danger['min_spo2_percent']}%")

    if breaches:
        reason = "; ".join(breaches)
        return {
            "evaluation_status": "danger_locked",
            "matched_rule_label": "DANGER_THRESHOLD_BREACH",
            "dosage_instruction": (
                f"DOSAGE LOCKED: {reason}. Hold unapproved dosage changes and await immediate instructions from {doctor_name}."
            ),
            "breached_danger": True,
            "lock_reason": reason,
        }

    matched_glu = None
    for band in rules_json.get("glucose_bands", []):
        if band["min_mg_dl"] <= fasting_glucose_mg_dl <= band["max_mg_dl"]:
            matched_glu = band
            break

    matched_bp = None
    for band in rules_json.get("bp_bands", []):
        if systolic_bp <= band["max_systolic"] and diastolic_bp <= band["max_diastolic"]:
            matched_bp = band
            break

    labels: list[str] = []
    instructions: list[str] = []
    statuses: list[str] = []

    if matched_bp:
        labels.append(matched_bp["label"])
        instructions.append(matched_bp["instruction"])
        statuses.append(matched_bp["status"])
    if matched_glu:
        labels.append(matched_glu["label"])
        instructions.append(matched_glu["instruction"])
        statuses.append(matched_glu["status"])

    final_status = "adjust_per_scale" if "adjust_per_scale" in statuses else "normal"
    return {
        "evaluation_status": final_status,
        "matched_rule_label": " / ".join(labels) if labels else "BASELINE_PROTOCOL",
        "dosage_instruction": " ".join(instructions) if instructions else "Follow baseline doctor-approved prescription.",
        "breached_danger": False,
        "lock_reason": None,
    }


async def log_and_evaluate_vitals(
    store: CuraStore,
    patient: dict[str, Any],
    rule_row: dict[str, Any],
    payload: dict[str, Any],
) -> dict[str, Any]:
    patient_id = patient["id"]
    eval_result = evaluate_vitals_deterministic(
        systolic_bp=payload["systolic_bp"],
        diastolic_bp=payload["diastolic_bp"],
        fasting_glucose_mg_dl=payload["fasting_glucose_mg_dl"],
        spo2_percent=payload["spo2_percent"],
        rules_json=rule_row["rules_json"],
        already_locked=bool(patient.get("dosage_locked")),
        existing_lock_reason=patient.get("dosage_lock_reason"),
        doctor_name=patient["doctor_name"],
    )

    vitals_record = store.insert(
        "vitals_logs",
        {
            "patient_id": patient_id,
            "logged_by_role": payload["logged_by_role"],
            "logged_by_name": payload["logged_by_name"],
            "systolic_bp": payload["systolic_bp"],
            "diastolic_bp": payload["diastolic_bp"],
            "fasting_glucose_mg_dl": payload["fasting_glucose_mg_dl"],
            "spo2_percent": payload["spo2_percent"],
            "med_stock_days_remaining": payload["med_stock_days_remaining"],
            "evaluation_status": eval_result["evaluation_status"],
            "matched_rule_label": eval_result["matched_rule_label"],
            "dosage_instruction": eval_result["dosage_instruction"],
            "notes": payload.get("notes"),
        },
    )

    alerts_dispatched: list[dict[str, Any]] = []
    dosage_locked = bool(patient.get("dosage_locked"))
    dosage_lock_reason = patient.get("dosage_lock_reason")

    if eval_result["breached_danger"]:
        dosage_locked = True
        dosage_lock_reason = eval_result["lock_reason"]
        store.update(
            "patients",
            {"id": patient_id},
            {
                "dosage_locked": True,
                "dosage_lock_reason": dosage_lock_reason,
                "dosage_locked_at": datetime.now(timezone.utc).isoformat(),
            },
        )
        alert_body = (
            f"[CURA DANGER ALERT — DOSAGE LOCKED]\n"
            f"Patient: {patient['full_name']} ({patient['age']}, {patient['city']})\n"
            f"Logged By: {payload['logged_by_name']} ({payload['logged_by_role']})\n"
            f"Readings: BP {payload['systolic_bp']}/{payload['diastolic_bp']} mmHg | "
            f"Glucose {payload['fasting_glucose_mg_dl']} mg/dL | SpO2 {payload['spo2_percent']}%\n"
            f"Breach: {dosage_lock_reason}\n"
            f"Status: All medication dosage adjustments are LOCKED pending physician verification."
        )
        doc_msg = await dispatch_telegram_alert(
            store,
            patient_id=patient_id,
            recipient_role="doctor",
            recipient_name=patient["doctor_name"],
            chat_id=patient["doctor_telegram_chat_id"],
            alert_type="danger_vitals_lock",
            message_text=alert_body,
        )
        cg_msg = await dispatch_telegram_alert(
            store,
            patient_id=patient_id,
            recipient_role="caregiver",
            recipient_name=patient["caregiver_name"],
            chat_id=patient["caregiver_telegram_chat_id"],
            alert_type="danger_vitals_lock",
            message_text=alert_body,
        )
        alerts_dispatched.extend(
            [
                {"recipient_role": "doctor", "alert_type": "danger_vitals_lock", "telegram_message_id": doc_msg["id"]},
                {"recipient_role": "caregiver", "alert_type": "danger_vitals_lock", "telegram_message_id": cg_msg["id"]},
            ]
        )
        store.insert(
            "care_events",
            {
                "patient_id": patient_id,
                "event_type": "dosage_lock",
                "actor_role": payload["logged_by_role"],
                "title": "DOSAGE LOCKED: Danger Threshold Breached",
                "summary": f"{dosage_lock_reason}. Instant Telegram alerts sent to {patient['doctor_name']} and {patient['caregiver_name']}.",
                "severity": "critical",
                "metadata": {"vitals_log_id": vitals_record["id"]},
            },
        )
    else:
        store.insert(
            "care_events",
            {
                "patient_id": patient_id,
                "event_type": "vitals",
                "actor_role": payload["logged_by_role"],
                "title": f"Vitals Logged ({payload['systolic_bp']}/{payload['diastolic_bp']} mmHg, {payload['fasting_glucose_mg_dl']} mg/dL)",
                "summary": eval_result["dosage_instruction"],
                "severity": "warning" if eval_result["evaluation_status"] == "adjust_per_scale" else "info",
                "metadata": {"vitals_log_id": vitals_record["id"], "stock_days": payload["med_stock_days_remaining"]},
            },
        )

    # Low-stock automatic Jan Aushadhi Kendra volunteer dispatch
    settings = get_settings()
    auto_refill: dict[str, Any] = {"triggered": False}
    if payload["med_stock_days_remaining"] <= settings.low_stock_threshold_days:
        active_rx = store.select("prescriptions", filters={"patient_id": patient_id, "active": True})
        med_names = [f"{rx['active_salt']} {rx['strength']}" for rx in active_rx] or ["Scheduled Diabetes/BP Regimen"]
        refill_res = await dispatch_nearest_volunteer(
            store,
            patient=patient,
            medications_requested=med_names,
            stock_days_remaining=payload["med_stock_days_remaining"],
        )
        if refill_res:
            auto_refill = {
                "triggered": True,
                "dispatch_id": refill_res["dispatch_id"],
                "volunteer_name": refill_res["volunteer"]["full_name"],
                "distance_km": refill_res["distance_km"],
                "kendra_name": refill_res["volunteer"]["nearest_jan_aushadhi_kendra"],
            }

    return {
        "vitals_log": vitals_record,
        "dosage_locked": dosage_locked,
        "dosage_lock_reason": dosage_lock_reason,
        "alerts_dispatched": alerts_dispatched,
        "auto_refill_dispatch": auto_refill,
    }
