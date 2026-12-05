from __future__ import annotations

import os
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, Field

from app.config import get_settings
from app.db import CuraStore, get_store
from app.schemas import RecipientRole, TelegramClearResponse, TelegramMessageRecord, TelegramPreviewResponse
from app.services.telegram_service import (
    dispatch_telegram_alert,
    get_live_sync_snapshot,
    is_telegram_live_enabled,
)

router = APIRouter(prefix="/telegram", tags=["Telegram Bot & Live Sync"])


class TelegramLivePingRequest(BaseModel):
    patient_id: str | None = None
    actor_role: str = "caregiver"
    actor_name: str = "CURA User"
    message: str = Field(min_length=1, max_length=800)


@router.get("/preview", response_model=TelegramPreviewResponse)
def get_telegram_preview(
    patient_id: str | None = Query(default=None),
    recipient_role: RecipientRole | None = Query(default=None),
    limit: int = Query(default=30, ge=1, le=100),
    store: CuraStore = Depends(get_store),
) -> TelegramPreviewResponse:
    filters: dict[str, str] = {}
    if patient_id:
        filters["patient_id"] = patient_id
    if recipient_role:
        filters["recipient_role"] = recipient_role

    rows = store.select("telegram_messages", filters=filters, order_by="created_at", desc=True, limit=limit)
    return TelegramPreviewResponse(
        telegram_mode="live" if is_telegram_live_enabled() else "simulated_offline",
        total=len(rows),
        messages=[TelegramMessageRecord(**r) for r in rows],
    )


@router.delete("/preview", response_model=TelegramClearResponse)
def clear_telegram_preview(store: CuraStore = Depends(get_store)) -> TelegramClearResponse:
    store.delete_all("telegram_messages")
    return TelegramClearResponse(cleared=True)


@router.get("/bot-status")
def get_telegram_bot_status(request: Request, store: CuraStore = Depends(get_store)) -> dict[str, Any]:
    settings = get_settings()
    token_configured = bool((os.getenv("TELEGRAM_BOT_TOKEN") or settings.telegram_bot_token or "").strip())
    ptb_app = getattr(request.app.state, "telegram_bot_app", None)
    bot_username = getattr(request.app.state, "telegram_bot_username", None) or "cura1bot"
    snapshot = get_live_sync_snapshot(store, limit=5)
    return {
        "bot_configured": token_configured,
        "telegram_mode": snapshot["telegram_mode"],
        "webhook_active": ptb_app is not None,
        "webhook_url": getattr(request.app.state, "telegram_webhook_url", None),
        "bot_username": bot_username,
        "bot_link": f"https://t.me/{bot_username}",
        "connected_subscribers": snapshot["connected_subscribers"],
        "sync_version": snapshot["sync_version"],
        "error": getattr(request.app.state, "telegram_bot_error", None),
    }


@router.get("/live-feed")
def get_telegram_live_feed(
    request: Request,
    limit: int = Query(default=12, ge=1, le=30),
    store: CuraStore = Depends(get_store),
) -> dict[str, Any]:
    ptb_app = getattr(request.app.state, "telegram_bot_app", None)
    bot_username = getattr(request.app.state, "telegram_bot_username", None) or "cura1bot"
    snapshot = get_live_sync_snapshot(store, limit=limit)
    return {
        **snapshot,
        "webhook_active": ptb_app is not None,
        "bot_username": bot_username,
        "bot_link": f"https://t.me/{bot_username}",
    }


@router.post("/ping")
async def send_live_telegram_ping(
    body: TelegramLivePingRequest,
    store: CuraStore = Depends(get_store),
) -> dict[str, Any]:
    patient = store.get_one("patients", {"id": body.patient_id}) if body.patient_id else None
    patient_label = f"{patient['full_name']} ({patient['city']})" if patient else "CURA Care Workspace"
    text = (
        f"[CURA LIVE UPDATE — {body.actor_role.upper()} PORTAL]\n"
        f"From: {body.actor_name}\n"
        f"Patient: {patient_label}\n"
        f"Message: {body.message.strip()}"
    )
    record = await dispatch_telegram_alert(
        store,
        patient_id=body.patient_id,
        recipient_role="caregiver",
        recipient_name=body.actor_name,
        chat_id=patient.get("caregiver_telegram_chat_id", "") if patient else "",
        alert_type="live_sync",
        message_text=text,
    )
    snapshot = get_live_sync_snapshot(store, limit=1)
    return {
        "ok": True,
        "message_id": record["id"],
        "delivery_status": record["delivery_status"],
        "error_detail": record.get("error_detail"),
        "connected_subscribers": snapshot["connected_subscribers"],
        "telegram_mode": snapshot["telegram_mode"],
    }


@router.post("/webhook")
async def telegram_bot_webhook(request: Request) -> dict[str, bool]:
    ptb_app = getattr(request.app.state, "telegram_bot_app", None)
    if ptb_app is None:
        raise HTTPException(
            status_code=503,
            detail={
                "detail": "Telegram bot webhook is not initialized. Set TELEGRAM_BOT_TOKEN and RENDER_EXTERNAL_URL/TELEGRAM_WEBHOOK_URL.",
                "error_code": "TELEGRAM_BOT_NOT_INITIALIZED",
            },
        )
    from telegram import Update

    payload = await request.json()
    update = Update.de_json(payload, ptb_app.bot)
    await ptb_app.process_update(update)
    return {"ok": True}
