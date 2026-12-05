from __future__ import annotations

from typing import Any
import numpy as np
from sklearn.ensemble import IsolationForest

from app.db import CuraStore
from app.services.telegram_service import dispatch_telegram_alert


def compute_upward_drift(vitals_chronological: list[dict[str, Any]], window_days: int = 10) -> dict[str, Any]:
    """Run Scikit-learn IsolationForest + deterministic upward-slope verification over trailing 10+ days."""
    count = len(vitals_chronological)
    if count < 10:
        return {
            "status": "insufficient_data",
            "readings_analyzed": count,
            "upward_drift_detected": False,
            "metrics": None,
            "summary": f"At least 10 vitals readings are required for 10-day drift detection (found {count}).",
        }

    series = vitals_chronological[-max(window_days, 12):]
    features = np.array(
        [[r["systolic_bp"], r["diastolic_bp"], r["fasting_glucose_mg_dl"]] for r in series],
        dtype=float,
    )

    model = IsolationForest(contamination=0.2, random_state=42)
    predictions = model.fit_predict(features)
    recent_anomalies = int(np.sum(predictions[-3:] == -1))

    trailing_10 = series[-10:]
    x_idx = np.arange(len(trailing_10), dtype=float)
    bp_values = np.array([r["systolic_bp"] for r in trailing_10], dtype=float)
    glu_values = np.array([r["fasting_glucose_mg_dl"] for r in trailing_10], dtype=float)

    bp_slope = round(float(np.polyfit(x_idx, bp_values, 1)[0]), 2)
    glu_slope = round(float(np.polyfit(x_idx, glu_values, 1)[0]), 2)
    latest_bp = int(trailing_10[-1]["systolic_bp"])
    latest_glu = int(trailing_10[-1]["fasting_glucose_mg_dl"])

    bp_upward = bp_slope >= 1.5 and latest_bp >= 140
    glu_upward = glu_slope >= 3.0 and latest_glu >= 130
    upward_drift_detected = (recent_anomalies >= 1) and (bp_upward or glu_upward)

    metrics = {
        "systolic_bp_slope_per_day": bp_slope,
        "fasting_glucose_slope_per_day": glu_slope,
        "latest_systolic_bp": latest_bp,
        "latest_fasting_glucose": latest_glu,
        "anomaly_count_recent_3": recent_anomalies,
    }

    if upward_drift_detected:
        summary = (
            f"10-day upward drift detected in systolic BP ({bp_slope:+.2f} mmHg/day, latest {latest_bp}) "
            f"and fasting glucose ({glu_slope:+.2f} mg/dL/day, latest {latest_glu})."
        )
        status = "drift_detected"
    else:
        summary = (
            f"No sustained 10-day upward vitals drift detected "
            f"(BP slope {bp_slope:+.2f} mmHg/day, glucose slope {glu_slope:+.2f} mg/dL/day)."
        )
        status = "stable"

    return {
        "status": status,
        "readings_analyzed": len(series),
        "upward_drift_detected": upward_drift_detected,
        "metrics": metrics,
        "summary": summary,
    }


async def evaluate_and_queue_drift_review(
    store: CuraStore,
    patient: dict[str, Any],
    window_days: int = 10,
) -> dict[str, Any]:
    patient_id = patient["id"]
    logs = store.select("vitals_logs", filters={"patient_id": patient_id}, order_by="recorded_at", desc=False)
    result = compute_upward_drift(logs, window_days=window_days)

    telegram_msg_id: str | None = None
    review_queued = False

    if result["upward_drift_detected"]:
        m = result["metrics"]
        msg_text = (
            f"[CURA ASYNC DRIFT REVIEW]\n"
            f"Patient: {patient['full_name']} ({patient['age']}, {patient['city']})\n"
            f"Detection: Scikit-learn IsolationForest flagged {m['anomaly_count_recent_3']} recent anomalies "
            f"with sustained 10-day upward drift.\n"
            f"Systolic BP Slope: {m['systolic_bp_slope_per_day']:+.2f} mmHg/day (latest {m['latest_systolic_bp']} mmHg)\n"
            f"Fasting Glucose Slope: {m['fasting_glucose_slope_per_day']:+.2f} mg/dL/day (latest {m['latest_fasting_glucose']} mg/dL)\n"
            f"Action: Queued for asynchronous physician review. Dosages NOT locked (no acute danger breach)."
        )
        tg = await dispatch_telegram_alert(
            store,
            patient_id=patient_id,
            recipient_role="doctor",
            recipient_name=patient["doctor_name"],
            chat_id=patient["doctor_telegram_chat_id"],
            alert_type="drift_review",
            message_text=msg_text,
        )
        telegram_msg_id = tg["id"]
        review_queued = True
        store.insert(
            "care_events",
            {
                "patient_id": patient_id,
                "event_type": "drift_review",
                "actor_role": "system",
                "title": "10-Day Upward Vitals Drift Detected",
                "summary": f"{result['summary']} Asynchronous review queued for {patient['doctor_name']}.",
                "severity": "warning",
                "metadata": {"metrics": m, "telegram_message_id": telegram_msg_id},
            },
        )
        result["summary"] = f"{result['summary']} Asynchronous review queued for {patient['doctor_name']} via Telegram."

    return {
        "patient_id": patient_id,
        "status": result["status"],
        "readings_analyzed": result["readings_analyzed"],
        "upward_drift_detected": result["upward_drift_detected"],
        "metrics": result["metrics"],
        "async_doctor_review_queued": review_queued,
        "telegram_message_id": telegram_msg_id,
        "summary": result["summary"],
    }
