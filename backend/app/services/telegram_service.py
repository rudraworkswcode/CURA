from __future__ import annotations

from collections import deque
from datetime import datetime, timezone
import logging
import os
import re
from typing import Any
from uuid import uuid4

import httpx

from app.config import get_settings
from app.db import CuraStore

logger = logging.getLogger(__name__)

_NUMERIC_CHAT_ID_RE = re.compile(r"^-?\d+$")

# In-process live sync state shared across REST endpoints and @cura1bot webhook handlers
_SYNC_VERSION = 1
_LIVE_UPDATES: deque[dict[str, Any]] = deque(maxlen=40)


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _resolve_bot_token() -> str:
    settings = get_settings()
    return (os.getenv("TELEGRAM_BOT_TOKEN") or settings.telegram_bot_token or "").strip()


def is_telegram_live_enabled() -> bool:
    settings = get_settings()
    token = _resolve_bot_token()
    if not token:
        return False
    dry_run_env = os.getenv("TELEGRAM_DRY_RUN")
    if dry_run_env is not None:
        return dry_run_env.strip().lower() not in ("1", "true", "yes", "on")
    return not settings.telegram_dry_run


def publish_live_update(
    *,
    title: str,
    summary: str,
    source: str,
    actor_role: str = "system",
    severity: str = "info",
    patient_id: str | None = None,
    event_type: str = "live_sync",
) -> dict[str, Any]:
    """Increment the global sync version and record an event so all web profiles refresh live."""
    global _SYNC_VERSION
    _SYNC_VERSION += 1
    entry = {
        "id": str(uuid4()),
        "version": _SYNC_VERSION,
        "title": title,
        "summary": summary,
        "source": source,
        "actor_role": actor_role,
        "severity": severity,
        "patient_id": patient_id,
        "event_type": event_type,
        "created_at": _now_iso(),
    }
    _LIVE_UPDATES.appendleft(entry)
    return entry


def get_live_sync_snapshot(store: CuraStore, limit: int = 12) -> dict[str, Any]:
    subscribers = store.select("telegram_subscribers")
    recent = list(_LIVE_UPDATES)[:limit]
    return {
        "sync_version": _SYNC_VERSION,
        "telegram_mode": "live" if is_telegram_live_enabled() else "simulated_offline",
        "connected_subscribers": len(subscribers),
        "subscribers": [
            {
                "chat_id": s["chat_id"],
                "username": s.get("username"),
                "first_name": s.get("first_name"),
                "active_patient_id": s.get("active_patient_id"),
                "last_seen_at": s.get("last_seen_at"),
            }
            for s in subscribers
        ],
        "latest_update": recent[0] if recent else None,
        "recent_updates": recent,
    }


def register_telegram_subscriber(
    store: CuraStore,
    *,
    chat_id: str | int,
    username: str | None = None,
    first_name: str | None = None,
    active_patient_id: str | None = None,
) -> dict[str, Any]:
    """Register or refresh a real Telegram chat_id for live bidirectional CURA updates."""
    chat_str = str(chat_id).strip()
    now_iso = _now_iso()
    existing = store.get_one("telegram_subscribers", {"chat_id": chat_str})
    if existing:
        patch: dict[str, Any] = {
            "username": username or existing.get("username"),
            "first_name": first_name or existing.get("first_name"),
            "last_seen_at": now_iso,
        }
        if active_patient_id:
            patch["active_patient_id"] = active_patient_id
        updated = store.update("telegram_subscribers", {"id": existing["id"]}, patch)
        return updated or existing

    patients = store.select("patients", order_by="created_at", desc=False)
    default_pid = active_patient_id or (patients[0]["id"] if patients else None)
    record = store.insert(
        "telegram_subscribers",
        {
            "chat_id": chat_str,
            "username": username,
            "first_name": first_name,
            "active_patient_id": default_pid,
            "connected_at": now_iso,
            "last_seen_at": now_iso,
        },
    )
    publish_live_update(
        title="Telegram Chatbot Connected",
        summary=f"{first_name or username or 'Care user'} connected live to @cura1bot (chat {chat_str}).",
        source="telegram_bot",
        actor_role="caregiver",
        severity="info",
        patient_id=default_pid,
        event_type="telegram_connected",
    )
    return record


def get_subscriber_active_patient_id(store: CuraStore, chat_id: str | int) -> str | None:
    sub = store.get_one("telegram_subscribers", {"chat_id": str(chat_id).strip()})
    if sub and sub.get("active_patient_id"):
        return sub["active_patient_id"]
    patients = store.select("patients", order_by="created_at", desc=False)
    return patients[0]["id"] if patients else None


def _resolve_chat_id(recipient_role: str, default_chat_id: str) -> str:
    settings = get_settings()
    override = {
        "doctor": os.getenv("TELEGRAM_DOCTOR_CHAT_ID") or settings.telegram_doctor_chat_id,
        "caregiver": os.getenv("TELEGRAM_CAREGIVER_CHAT_ID") or settings.telegram_caregiver_chat_id,
        "volunteer": os.getenv("TELEGRAM_VOLUNTEER_CHAT_ID") or settings.telegram_volunteer_chat_id,
    }.get(recipient_role, "")
    return (override or "").strip() or default_chat_id


def _collect_live_numeric_chat_ids(store: CuraStore, resolved_chat_id: str) -> list[str]:
    targets: list[str] = []
    if resolved_chat_id and _NUMERIC_CHAT_ID_RE.match(resolved_chat_id):
        targets.append(resolved_chat_id)
    for sub in store.select("telegram_subscribers"):
        cid = str(sub.get("chat_id", "")).strip()
        if cid and _NUMERIC_CHAT_ID_RE.match(cid) and cid not in targets:
            targets.append(cid)
    return targets


async def send_telegram_bot_message(
    chat_id: str,
    text: str,
    *,
    reply_markup: dict[str, Any] | None = None,
) -> tuple[bool, str | None]:
    """Send one live message via Telegram Bot API."""
    token = _resolve_bot_token()
    if not token:
        return False, "TELEGRAM_BOT_TOKEN not configured"
    url = f"https://api.telegram.org/bot{token}/sendMessage"
    payload: dict[str, Any] = {"chat_id": chat_id, "text": text}
    if reply_markup:
        payload["reply_markup"] = reply_markup
    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.post(url, json=payload)
        if resp.status_code == 200 and resp.json().get("ok"):
            return True, None
        return False, f"HTTP {resp.status_code}: {resp.text[:200]}"
    except Exception as exc:
        return False, str(exc)[:200]


async def dispatch_telegram_alert(
    store: CuraStore,
    *,
    patient_id: str | None,
    recipient_role: str,
    recipient_name: str,
    chat_id: str,
    alert_type: str,
    message_text: str,
    reply_markup: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Persist outbound Telegram payload and push live via @cura1bot to all connected Telegram chats."""
    resolved_chat_id = _resolve_chat_id(recipient_role, chat_id)
    delivery_status = "simulated_offline"
    error_detail: str | None = None

    if is_telegram_live_enabled():
        live_targets = _collect_live_numeric_chat_ids(store, resolved_chat_id)
        if live_targets:
            sent_any = False
            errors: list[str] = []
            for target_cid in live_targets:
                ok, err = await send_telegram_bot_message(target_cid, message_text, reply_markup=reply_markup)
                if ok:
                    sent_any = True
                elif err:
                    errors.append(f"{target_cid}: {err}")
            if sent_any:
                delivery_status = "sent"
                resolved_chat_id = live_targets[0]
                if errors:
                    error_detail = "; ".join(errors)[:200]
            else:
                delivery_status = "failed"
                error_detail = "; ".join(errors)[:200]
        else:
            delivery_status = "simulated_offline"
            error_detail = "No active Telegram chat connected yet — send /start to @cura1bot to receive live pings."

    record = store.insert(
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

    first_line = message_text.splitlines()[0] if message_text else alert_type
    publish_live_update(
        title=first_line.strip("[] ")[:80],
        summary=f"{recipient_role.title()} alert ({delivery_status}) for {recipient_name}",
        source="cura_app",
        actor_role=recipient_role,
        severity="critical" if alert_type in ("danger_vitals_lock", "excipient_conflict") else "info",
        patient_id=patient_id,
        event_type=alert_type,
    )
    return record


async def broadcast_live_profile_ping(
    store: CuraStore,
    *,
    patient: dict[str, Any],
    actor_role: str,
    title: str,
    message_text: str,
    reply_markup: dict[str, Any] | None = None,
) -> dict[str, Any] | None:
    """Broadcast live cross-profile app activity to @cura1bot and bump live web sync.

    During offline dry-run mode (e.g., unit tests), only updates the live sync feed without
    adding extra rows to telegram_messages so deterministic alert-count assertions stay exact.
    """
    publish_live_update(
        title=title,
        summary=message_text.splitlines()[-1][:140] if message_text else title,
        source="cura_app",
        actor_role=actor_role,
        severity="info",
        patient_id=patient["id"],
        event_type="live_sync",
    )

    if not is_telegram_live_enabled():
        return None

    return await dispatch_telegram_alert(
        store,
        patient_id=patient["id"],
        recipient_role="caregiver",
        recipient_name=patient.get("caregiver_name", "Care Team"),
        chat_id=patient.get("caregiver_telegram_chat_id", ""),
        alert_type="live_sync",
        message_text=message_text,
        reply_markup=reply_markup,
    )
