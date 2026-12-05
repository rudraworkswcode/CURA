from __future__ import annotations

import os
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, Request

from app.config import get_settings
from app.db import CuraStore, get_store
from app.schemas import RecipientRole, TelegramClearResponse, TelegramMessageRecord, TelegramPreviewResponse

router = APIRouter(prefix="/telegram", tags=["Telegram Bot & Offline Preview"])


@router.get("/preview", response_model=TelegramPreviewResponse)
def get_telegram_preview(
    patient_id: str | None = Query(default=None),
    recipient_role: RecipientRole | None = Query(default=None),
    limit: int = Query(default=30, ge=1, le=100),
    store: CuraStore = Depends(get_store),
) -> TelegramPreviewResponse:
    settings = get_settings()
    filters: dict[str, str] = {}
    if patient_id:
        filters["patient_id"] = patient_id
    if recipient_role:
        filters["recipient_role"] = recipient_role

    rows = store.select("telegram_messages", filters=filters, order_by="created_at", desc=True, limit=limit)
    return TelegramPreviewResponse(
        telegram_mode="live" if settings.telegram_live_enabled else "simulated_offline",
        total=len(rows),
        messages=[TelegramMessageRecord(**r) for r in rows],
    )


@router.delete("/preview", response_model=TelegramClearResponse)
def clear_telegram_preview(store: CuraStore = Depends(get_store)) -> TelegramClearResponse:
    store.delete_all("telegram_messages")
    return TelegramClearResponse(cleared=True)


@router.get("/bot-status")
def get_telegram_bot_status(request: Request) -> dict[str, Any]:
    settings = get_settings()
    token_configured = bool((os.getenv("TELEGRAM_BOT_TOKEN") or settings.telegram_bot_token or "").strip())
    ptb_app = getattr(request.app.state, "telegram_bot_app", None)
    return {
        "bot_configured": token_configured,
        "webhook_active": ptb_app is not None,
        "webhook_url": getattr(request.app.state, "telegram_webhook_url", None),
        "bot_username": getattr(request.app.state, "telegram_bot_username", None),
        "error": getattr(request.app.state, "telegram_bot_error", None),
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
