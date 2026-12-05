from __future__ import annotations

from typing import Any

from app.db import CuraStore
from app.services.ocr_service import (
    FALLBACK_GEMINI_MODELS,
    MissingGeminiApiKeyError,
    _resolve_gemini_config,
)

ASSISTANT_SYSTEM_PROMPT = (
    "You are CURA Assistant, a calm, concise, safety-first elder-care guide for the CURA "
    "(Care, Upkeep & Relief Application System) platform for Indian seniors managing diabetes, "
    "hypertension, and polypharmacy.\n"
    "Strict clinical & safety rules you MUST ALWAYS follow:\n"
    "1. NEVER calculate, adjust, prescribe, or suggest medication dosages. State clearly that "
    "dosages are evaluated deterministically by CURA's doctor-pre-approved JSON sliding-scale rules.\n"
    "2. NEVER recommend swapping or substituting prescription drug brands. If an excipient conflict "
    "or allergy appears, instruct the user to escalate to their supervising doctor via CURA/Telegram.\n"
    "3. If danger vitals (e.g., BP >= 180/120, SpO2 < 92%, extreme glucose) or acute symptoms are "
    "mentioned, advise immediate contact with their doctor or emergency services and logging vitals in CURA.\n"
    "4. Format every response cleanly so it is effortless to scan in a chat panel:\n"
    "   - Open with a clear 1-sentence summary.\n"
    "   - Organize details using short Markdown section headings (`### Section`), bullet points with **Bold Labels:**, or numbered steps (`1.`, `2.`).\n"
    "   - Put safety statuses or threshold metrics in backticks (e.g., `BP >= 180/120`, `DOSAGE_LOCKED`).\n"
    "   - Keep paragraphs brief (1-2 sentences) and avoid long walls of text."
)


class AssistantServiceError(RuntimeError):
    """Structured error for Gemini assistant failures."""

    def __init__(self, message: str, *, error_code: str = "ASSISTANT_FAILED", status_code: int = 502):
        super().__init__(message)
        self.error_code = error_code
        self.status_code = status_code


def _build_patient_context(store: CuraStore, patient_id: str, user_role: str) -> str | None:
    if user_role == "visitor":
        return None

    patient = store.get_one("patients", {"id": patient_id})
    if not patient:
        return None

    # Enforce nurse assignment confirmation gating
    if user_role == "nurse":
        confirmed = store.select(
            "nurse_requests",
            filters={"patient_id": patient_id, "status": "confirmed"},
            limit=1,
        )
        if not confirmed:
            return None

    prescriptions = store.select("prescriptions", filters={"patient_id": patient_id, "active": True})
    alerts = store.select("excipient_alerts", filters={"patient_id": patient_id, "resolved": False})
    vitals = store.select("vitals_logs", filters={"patient_id": patient_id}, order_by="recorded_at", desc=True, limit=1)

    rx_lines = [
        f"- {rx['brand_name']} ({rx['active_salt']} {rx['strength']}, {rx['doses_per_day']}x/day; "
        f"excipients: {', '.join(e['name'] for e in (rx.get('excipients') or [])) or 'none listed'})"
        for rx in prescriptions[:10]
    ]
    latest_v = vitals[0] if vitals else None
    vitals_summary = (
        f"Latest vitals: BP {latest_v['systolic_bp']}/{latest_v['diastolic_bp']}, "
        f"Glucose {latest_v['fasting_glucose_mg_dl']} mg/dL, SpO2 {latest_v['spo2_percent']}%, "
        f"Stock {latest_v['med_stock_days_remaining']} days ({latest_v['evaluation_status']})"
        if latest_v
        else "Latest vitals: None logged yet"
    )

    return (
        f"Active patient summary:\n"
        f"- Name: {patient['full_name']} ({patient['age']} yrs, {patient['city']})\n"
        f"- Chronic conditions: {', '.join(patient.get('chronic_conditions') or []) or 'None listed'}\n"
        f"- Allergies: {', '.join(patient.get('allergies') or []) or 'None listed'}\n"
        f"- Care mode: {'Nurse-Assisted' if patient.get('nurse_assisted_mode') else 'Caregiver-Led'}\n"
        f"- Dosage locked: {'YES — ' + str(patient.get('dosage_lock_reason') or 'Danger threshold') if patient.get('dosage_locked') else 'No'}\n"
        f"- Supervising doctor: {patient['doctor_name']}\n"
        f"- Unresolved excipient alerts: {len(alerts)}\n"
        f"- {vitals_summary}\n"
        f"- Active prescriptions:\n" + ("\n".join(rx_lines) if rx_lines else "  None added yet")
    )


def _call_gemini_chat(
    *,
    api_key: str,
    model: str,
    system_prompt: str,
    contents: list[dict[str, Any]],
) -> tuple[str, str]:
    from google import genai
    from google.genai import types

    client = genai.Client(api_key=api_key)
    candidates: list[str] = []
    for candidate in (model, *FALLBACK_GEMINI_MODELS):
        if candidate and candidate not in candidates:
            candidates.append(candidate)

    last_exc: Exception | None = None
    for candidate_model in candidates:
        try:
            response = client.models.generate_content(
                model=candidate_model,
                contents=contents,
                config=types.GenerateContentConfig(
                    system_instruction=system_prompt,
                    temperature=0.35,
                    max_output_tokens=500,
                ),
            )
            text = (response.text or "").strip()
            if not text:
                raise AssistantServiceError("Gemini returned an empty response.")
            return text, candidate_model
        except AssistantServiceError:
            raise
        except Exception as exc:
            last_exc = exc
            err_text = str(exc).upper()
            if "404" in err_text or "NOT_FOUND" in err_text or "NO LONGER AVAILABLE" in err_text:
                continue
            raise

    assert last_exc is not None
    raise last_exc


def get_assistant_status() -> dict[str, Any]:
    api_key, model = _resolve_gemini_config()
    return {"configured": bool(api_key), "model": model}


def chat_with_assistant(
    store: CuraStore,
    *,
    message: str,
    history: list[dict[str, str]],
    user_role: str = "visitor",
    patient_id: str | None = None,
    current_page: str | None = None,
) -> dict[str, Any]:
    api_key, model = _resolve_gemini_config()
    if not api_key:
        raise MissingGeminiApiKeyError(
            "GEMINI_API_KEY is not configured. Add GEMINI_API_KEY to backend/.env (or Render environment) "
            "to enable the CURA AI Assistant."
        )

    patient_context = _build_patient_context(store, patient_id, user_role) if patient_id else None

    context_parts = [
        ASSISTANT_SYSTEM_PROMPT,
        f"User context: role={user_role}, page={current_page or 'home'}.",
    ]
    if patient_context:
        context_parts.append(patient_context)
    system_prompt = "\n\n".join(context_parts)

    contents: list[dict[str, Any]] = []
    for turn in history[-10:]:
        gemini_role = "model" if turn["role"] == "assistant" else "user"
        contents.append({"role": gemini_role, "parts": [{"text": turn["content"]}]})
    contents.append({"role": "user", "parts": [{"text": message.strip()}]})

    try:
        reply, model_used = _call_gemini_chat(
            api_key=api_key,
            model=model,
            system_prompt=system_prompt,
            contents=contents,
        )
    except (MissingGeminiApiKeyError, AssistantServiceError):
        raise
    except Exception as exc:
        raise AssistantServiceError(f"Gemini Assistant request failed: {exc}") from exc

    return {
        "reply": reply,
        "model_used": model_used,
        "patient_context_loaded": bool(patient_context),
    }
