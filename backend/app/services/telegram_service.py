from __future__ import annotations

from typing import Any
import httpx

from app.config import get_settings
from app.db import CuraStore


def _resolve_chat_id(recipient_role: str, default_chat_id: str) -> str:
    settings = get_settings()
    override = {
        "doctor": settings.telegram_doctor_chat_id,
        "caregiver": settings.telegram_caregiver_chat_id,
        "volunteer": settings.telegram_volunteer_chat_id,
    }.get(recipient_role, "")
    return override.strip() or default_chat_id


async def dispatch_telegram_alert(
    store: CuraStore,
    *,
    patient_id: str | None,
    recipient_role: str,
    recipient_name: str,
    chat_id: str,
    alert_type: str,
    message_text: str,
) -> dict[str, Any]:
    """Always persists outbound Telegram payload to telegram_messages; sends live via httpx if configured."""
    settings = get_settings()
    resolved_chat_id = _resolve_chat_id(recipient_role, chat_id)
    delivery_status = "simulated_offline"
    error_detail: str | None = None

    if settings.telegram_live_enabled:
        url = f"https://api.telegram.org/bot{settings.telegram_bot_token}/sendMessage"
        try:
            async with httpx.AsyncClient(timeout=8.0) as client:
                resp = await client.post(
                    url,
                    json={"chat_id": resolved_chat_id, "text": message_text},
                )
            if resp.status_code == 200 and resp.json().get("ok"):
                delivery_status = "sent"
            else:
                delivery_status = "failed"
                error_detail = f"HTTP {resp.status_code}: {resp.text[:200]}"
        except Exception as exc:
            delivery_status = "failed"
            error_detail = str(exc)[:200]

    return store.insert(
        "telegram_messages",
        {
            "patient_id": patient_id,
            "recipient_role": recipient_role,
            "recipient_name": recipient_name,
            "chat_id": resolved_chat_id,
            "alert_type": alert_type,
            "message_text": message_text,
            "delivery_status": delivery_status,
            "error_detail": error_detail,
        },
    )
