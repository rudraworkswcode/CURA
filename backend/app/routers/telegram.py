from __future__ import annotations

from fastapi import APIRouter, Depends, Query

from app.config import get_settings
from app.db import CuraStore, get_store
from app.schemas import RecipientRole, TelegramClearResponse, TelegramMessageRecord, TelegramPreviewResponse

router = APIRouter(prefix="/telegram", tags=["Offline Telegram Preview"])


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
