from __future__ import annotations

import asyncio
from datetime import datetime, timezone
import html
import logging
import os
from pathlib import Path
import sys
from typing import Any

from dotenv import dotenv_values
from telegram import InlineKeyboardButton, InlineKeyboardMarkup, Update
from telegram.ext import (
    Application,
    CallbackQueryHandler,
    CommandHandler,
    ContextTypes,
    MessageHandler,
    filters,
)

BACKEND_ROOT = Path(__file__).resolve().parent
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.db import CuraStore, DEFAULT_SLIDING_SCALE_JSON, get_store
from app.services.excipient_service import (
    analyze_medications_for_patient,
    compute_polypharmacy_load,
    lookup_medication,
)
from app.services.nurse_hiring_service import list_hire_requests, update_hire_request_status
from app.services.ocr_service import OcrServiceError, extract_medications_from_image
from app.services.sliding_scale_service import log_and_evaluate_vitals
from app.services.telegram_service import (
    dispatch_telegram_alert,
    get_subscriber_active_patient_id,
    publish_live_update,
    register_telegram_subscriber,
)
from app.services.volunteer_service import dispatch_nearest_volunteer

logging.basicConfig(
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
    level=logging.INFO,
)
logger = logging.getLogger(__name__)

BACKEND_ENV_PATH = BACKEND_ROOT / ".env"

# Preserved helper state for standalone deterministic unit compatibility
PATIENT_STATE = {
    "name": "Ramesh Kulkarni (72M)",
    "nurse": "Nurse Kavita Rao",
    "latest_sys": 148,
    "latest_dia": 92,
    "latest_fbs": 235,
    "hold_bp_med": False,
    "hold_insulin": False,
}


def esc(value: Any) -> str:
    return html.escape(str(value or ""))


def now_str() -> str:
    return datetime.now().strftime("%I:%M %p")


def resolve_bot_token() -> str:
    """Resolve TELEGRAM_BOT_TOKEN from environment or gitignored backend/.env."""
    env_token = os.getenv("TELEGRAM_BOT_TOKEN", "").strip()
    if env_token:
        return env_token
    if BACKEND_ENV_PATH.exists():
        env_vals = dotenv_values(BACKEND_ENV_PATH)
        return (env_vals.get("TELEGRAM_BOT_TOKEN") or "").strip()
    return ""


def evaluate_adaptive_vitals(sys_bp: int, dia_bp: int, fbs: int) -> dict[str, Any]:
    """Deterministic clinical guardrail helper (zero LLM math)."""
    PATIENT_STATE["latest_sys"] = sys_bp
    PATIENT_STATE["latest_dia"] = dia_bp
    PATIENT_STATE["latest_fbs"] = fbs
    PATIENT_STATE["hold_bp_med"] = sys_bp < 100 or dia_bp < 65
    PATIENT_STATE["hold_insulin"] = fbs < 75
    schedule_recheck = fbs < 75 or (201 <= fbs <= 250)
    return {
        "hold_bp_med": PATIENT_STATE["hold_bp_med"],
        "hold_insulin": PATIENT_STATE["hold_insulin"],
        "schedule_recheck": schedule_recheck,
    }


def _get_store_and_patient(update: Update) -> tuple[CuraStore, dict[str, Any]]:
    store = get_store()
    chat = update.effective_chat
    user = update.effective_user
    if chat is not None:
        register_telegram_subscriber(
            store,
            chat_id=str(chat.id),
            username=getattr(user, "username", None),
            first_name=getattr(user, "first_name", None),
        )
        active_pid = get_subscriber_active_patient_id(store, chat.id)
    else:
        active_pid = None

    patient = store.get_one("patients", {"id": active_pid}) if active_pid else None
    if not patient:
        patients = store.select("patients", order_by="created_at", desc=False)
        patient = patients[0]
    return store, patient


def _get_rule_row(store: CuraStore, patient: dict[str, Any]) -> dict[str, Any]:
    row = store.get_one("sliding_scale_rules", {"patient_id": patient["id"]})
    if row:
        return row
    return {
        "patient_id": patient["id"],
        "approved_by_doctor": patient["doctor_name"],
        "approved_at": datetime.now(timezone.utc).isoformat(),
        "rules_json": DEFAULT_SLIDING_SCALE_JSON,
    }


def _main_menu_keyboard(pending_requests: int = 0) -> InlineKeyboardMarkup:
    req_label = f"👩‍⚕️ Nurse Requests ({pending_requests})" if pending_requests > 0 else "👩‍⚕️ Nurse Requests"
    return InlineKeyboardMarkup(
        [
            [
                InlineKeyboardButton("💉 Live Vitals & Scale", callback_data="check_dose"),
                InlineKeyboardButton("🧪 Excipient Audit", callback_data="excipient_alert"),
            ],
            [
                InlineKeyboardButton(req_label, callback_data="nurse_requests"),
                InlineKeyboardButton("📋 Shift Handoff", callback_data="shift_handoff"),
            ],
            [
                InlineKeyboardButton("📦 Dispatch Refill", callback_data="dispatch_refill"),
                InlineKeyboardButton("🔄 Switch Patient", callback_data="switch_patient"),
            ],
            [
                InlineKeyboardButton("🆘 Emergency Escalation", callback_data="emergency"),
            ],
        ]
    )


def _format_live_dashboard_text(store: CuraStore, patient: dict[str, Any]) -> tuple[str, int]:
    pid = patient["id"]
    latest_logs = store.select("vitals_logs", filters={"patient_id": pid}, order_by="recorded_at", desc=True, limit=1)
    active_rx = store.select("prescriptions", filters={"patient_id": pid, "active": True})
    alerts = store.select("excipient_alerts", filters={"patient_id": pid, "resolved": False})
    pending_reqs = list_hire_requests(store, status="pending")
    poly = compute_polypharmacy_load(active_rx, float(patient.get("daily_sodium_limit_mg", 50.0)))

    if latest_logs:
        v = latest_logs[0]
        vitals_line = (
            f"BP <b>{v['systolic_bp']}/{v['diastolic_bp']} mmHg</b> · "
            f"Sugar <b>{v['fasting_glucose_mg_dl']} mg/dL</b> · "
            f"SpO2 <b>{v['spo2_percent']}%</b> · Stock <b>{v['med_stock_days_remaining']}d</b>"
        )
    else:
        vitals_line = "No vitals logged yet"

    plan_label = "Nurse-Assisted" if patient.get("nurse_assisted_mode") else "Caregiver-Led"
    lock_line = (
        f"\n🛑 <b>DOSAGE LOCKED:</b> {esc(patient.get('dosage_lock_reason'))}"
        if patient.get("dosage_locked")
        else ""
    )

    text = (
        f"🩺 <b>CURA Live Care Co-Pilot (@cura1bot)</b>\n"
        f"✅ <i>Live bidirectional sync active across Patient, Caregiver &amp; Nurse portals</i>\n\n"
        f"<b>Active Patient:</b> {esc(patient['full_name'])} ({patient['age']}, {esc(patient['city'])})\n"
        f"<b>Care Plan:</b> {plan_label} · <b>Doctor:</b> {esc(patient['doctor_name'])}\n"
        f"<b>Latest Vitals:</b> {vitals_line}{lock_line}\n"
        f"<b>Regimen:</b> {len(active_rx)} active med(s) · "
        f"Sodium <b>{poly['daily_excipient_sodium_mg']}/{poly['daily_sodium_limit_mg']} mg</b> · "
        f"Alerts: <b>{len(alerts)}</b>\n"
        f"<b>Bengaluru Nurse Requests Pending:</b> {len(pending_reqs)}\n\n"
        f"<b>Live Commands (sync instantly to CURA web app):</b>\n"
        f"• <code>/vitals 148 92 235</code> → Log vitals &amp; evaluate doctor sliding scale\n"
        f"• <code>/checkdrug Losar 50</code> → Audit excipients &amp; sync to regimen\n"
        f"• <code>/requests</code> → View &amp; confirm Bengaluru nurse requests\n"
        f"• <code>/handoff Morning meds given</code> → Log live shift handoff\n"
        f"• <code>/patient</code> → Switch active patient\n"
        f"• Send any <b>prescription / medicine photo</b> for live Gemini Vision OCR"
    )
    return text, len(pending_reqs)


async def delayed_adaptive_reminder(bot, chat_id: int, delay_seconds: int, message_text: str) -> None:
    """Background asyncio task for post-dose re-check and snooze nudges."""
    try:
        await asyncio.sleep(delay_seconds)
        keyboard = InlineKeyboardMarkup(
            [
                [
                    InlineKeyboardButton("💉 View Latest Vitals", callback_data="check_dose"),
                    InlineKeyboardButton("⏰ Snooze 15s", callback_data="snooze_dose"),
                ]
            ]
        )
        await bot.send_message(
            chat_id=chat_id,
            text=message_text,
            parse_mode="HTML",
            reply_markup=keyboard,
        )
    except Exception as exc:
        logger.warning("Delayed adaptive reminder failed: %s", exc)


async def start_command(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    """Register Telegram chat for live CURA notifications and render live dashboard."""
    store, patient = _get_store_and_patient(update)
    text, pending_count = _format_live_dashboard_text(store, patient)
    await update.message.reply_text(
        text,
        parse_mode="HTML",
        reply_markup=_main_menu_keyboard(pending_count),
    )


async def switch_patient_command(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    """Switch active patient in Telegram between all patients in CuraStore."""
    store, current = _get_store_and_patient(update)
    patients = store.select("patients", order_by="created_at", desc=False)
    if len(patients) > 1:
        idx = next((i for i, p in enumerate(patients) if p["id"] == current["id"]), 0)
        next_patient = patients[(idx + 1) % len(patients)]
    else:
        next_patient = current

    if update.effective_chat is not None:
        register_telegram_subscriber(
            store,
            chat_id=str(update.effective_chat.id),
            username=getattr(update.effective_user, "username", None),
            first_name=getattr(update.effective_user, "first_name", None),
            active_patient_id=next_patient["id"],
        )

    text, pending_count = _format_live_dashboard_text(store, next_patient)
    await update.message.reply_text(
        f"🔄 Switched active patient to <b>{esc(next_patient['full_name'])}</b>.\n\n{text}",
        parse_mode="HTML",
        reply_markup=_main_menu_keyboard(pending_count),
    )


async def check_drug_command(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    """Usage: /checkdrug <brand or salt> — Real excipient & allergy check synced live to CURA."""
    store, patient = _get_store_and_patient(update)
    if not context.args:
        await update.message.reply_text(
            "Usage: <code>/checkdrug &lt;medicine name&gt;</code>\n"
            "Examples:\n"
            "• <code>/checkdrug Losar 50</code>\n"
            "• <code>/checkdrug Pan-D</code>\n"
            "• <code>/checkdrug Crocin Syrup</code>",
            parse_mode="HTML",
        )
        return

    drug_query = " ".join(context.args).strip()
    result = await analyze_medications_for_patient(
        store,
        patient,
        [{"brand_name": drug_query, "doses_per_day": 1}],
        actor_role="caregiver",
        extraction_source="manual",
        ocr_used=False,
        save_to_regimen=True,
    )
    med = result["analyzed_medications"][0]
    conflicts = result["conflicts"]
    poly = result["polypharmacy_load"]

    publish_live_update(
        title=f"Telegram Drug Audit: {med['brand_name']}",
        summary=f"Checked via @cura1bot ({len(conflicts)} conflict flag(s)) for {patient['full_name']}.",
        source="telegram_bot",
        actor_role="caregiver",
        severity="critical" if conflicts else "info",
        patient_id=patient["id"],
        event_type="excipient_alert" if conflicts else "live_sync",
    )

    exc_list = ", ".join(f"{e['name']} ({e['mg_per_unit']}mg)" for e in med["excipients"][:6]) or "No catalog excipients"
    if conflicts:
        conflict_lines = "\n".join(
            f"• <b>[{esc(c['severity'].upper())}] {esc(c['excipient_name'])}</b>: {esc(c['details'])}"
            for c in conflicts[:5]
        )
        header = f"🚨 <b>EXCIPIENT CONFLICTS FLAGGED ({len(conflicts)})</b>"
    else:
        conflict_lines = "• ✅ No allergy or chronic-condition excipient conflicts detected."
        header = "✅ <b>EXCIPIENT AUDIT CLEAR</b>"

    reply = (
        f"{header}\n"
        f"<b>Patient:</b> {esc(patient['full_name'])}\n"
        f"<b>Medication:</b> {esc(med['brand_name'])} ({esc(med['active_salt'])} · {esc(med['strength'])})\n"
        f"<b>Inactive Ingredients:</b> {esc(exc_list)}\n\n"
        f"<b>Findings:</b>\n{conflict_lines}\n\n"
        f"<b>Updated Daily Load:</b> Sodium <b>{poly['daily_excipient_sodium_mg']}/{poly['daily_sodium_limit_mg']} mg</b> · "
        f"Hidden Sugars <b>{poly['daily_excipient_sugar_mg']} mg</b>\n"
        f"🔄 <i>Synced live to Patient, Caregiver &amp; Nurse portals. CURA never autonomously swaps drugs.</i>"
    )
    await update.message.reply_text(reply, parse_mode="HTML")


async def log_vitals_command(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    """Usage: /vitals <sys> <dia> <sugar> [spo2] [stock_days] — Real deterministic sliding scale."""
    store, patient = _get_store_and_patient(update)
    try:
        if len(context.args) < 3:
            await update.message.reply_text(
                "Usage: <code>/vitals &lt;systolic&gt; &lt;diastolic&gt; &lt;sugar&gt; [spo2] [stock_days]</code>\n"
                "Examples:\n"
                "• <code>/vitals 148 92 235</code> (Elevated sliding scale)\n"
                "• <code>/vitals 186 114 215 96 2</code> (Danger breach lock + auto refill)",
                parse_mode="HTML",
            )
            return

        sys_bp = int(context.args[0])
        dia_bp = int(context.args[1])
        fbs = int(context.args[2])
        spo2 = int(context.args[3]) if len(context.args) >= 4 else 97
        stock = int(context.args[4]) if len(context.args) >= 5 else 7

        rule_row = _get_rule_row(store, patient)
        actor_name = getattr(update.effective_user, "first_name", None) or patient["caregiver_name"]
        result = await log_and_evaluate_vitals(
            store,
            patient,
            rule_row,
            {
                "logged_by_role": "caregiver",
                "logged_by_name": f"{actor_name} (via @cura1bot)",
                "systolic_bp": sys_bp,
                "diastolic_bp": dia_bp,
                "fasting_glucose_mg_dl": fbs,
                "spo2_percent": spo2,
                "med_stock_days_remaining": stock,
                "notes": "Logged live via Telegram @cura1bot",
            },
        )
        adaptive = evaluate_adaptive_vitals(sys_bp, dia_bp, fbs)
        vlog = result["vitals_log"]

        publish_live_update(
            title=f"Telegram Vitals: {sys_bp}/{dia_bp} mmHg, {fbs} mg/dL",
            summary=f"Logged via @cura1bot for {patient['full_name']} — {vlog['matched_rule_label']}",
            source="telegram_bot",
            actor_role="caregiver",
            severity="critical" if result["dosage_locked"] else "info",
            patient_id=patient["id"],
            event_type="dosage_lock" if result["dosage_locked"] else "vitals",
        )

        refill_note = ""
        if result["auto_refill_dispatch"].get("triggered"):
            auto = result["auto_refill_dispatch"]
            refill_note = (
                f"\n📦 <b>Auto Jan Aushadhi Refill Dispatched:</b> {esc(auto['volunteer_name'])} "
                f"({auto['distance_km']} km) → {esc(auto['kendra_name'])}"
            )

        recheck_note = ""
        if adaptive["schedule_recheck"] and update.effective_chat is not None:
            recheck_note = "\n⏱️ <i>Adaptive re-check timer armed (follow-up ping in 20s).</i>"
            asyncio.create_task(
                delayed_adaptive_reminder(
                    context.bot,
                    update.effective_chat.id,
                    20,
                    f"⏱️ <b>Adaptive Post-Dose Re-Check ({esc(patient['full_name'])})</b>\n"
                    f"Follow-up window reached after Sugar <b>{fbs} mg/dL</b>. "
                    f"Log fresh vitals anytime via <code>/vitals</code>.",
                )
            )

        lock_banner = "🛑 <b>DOSAGE LOCKED</b>\n" if result["dosage_locked"] else "✅ <b>EVALUATED</b>\n"
        msg = (
            f"📊 <b>Vitals Logged &amp; Synced to CURA App</b>\n"
            f"{lock_banner}"
            f"<b>Patient:</b> {esc(patient['full_name'])}\n"
            f"<b>Readings:</b> BP <b>{sys_bp}/{dia_bp} mmHg</b> · Sugar <b>{fbs} mg/dL</b> · "
            f"SpO2 <b>{spo2}%</b> · Stock <b>{stock}d</b>\n"
            f"<b>Rule:</b> <code>{esc(vlog['matched_rule_label'])}</code>\n"
            f"<b>Doctor Guidance:</b> {esc(vlog['dosage_instruction'])}"
            f"{refill_note}{recheck_note}\n"
            f"🔄 <i>All open Patient, Caregiver &amp; Nurse views updated live.</i>"
        )
        await update.message.reply_text(msg, parse_mode="HTML")
    except ValueError:
        await update.message.reply_text(
            "Please enter numeric readings, e.g. <code>/vitals 142 88 190</code>",
            parse_mode="HTML",
        )


async def requests_command(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    """List Bengaluru nurse hiring requests with one-tap Confirm/Decline buttons."""
    store, _patient = _get_store_and_patient(update)
    text, markup = _build_nurse_requests_view(store)
    await update.message.reply_text(text, parse_mode="HTML", reply_markup=markup)


def _build_nurse_requests_view(store: CuraStore) -> tuple[str, InlineKeyboardMarkup]:
    reqs = list_hire_requests(store)[:6]
    if not reqs:
        return (
            "👩‍⚕️ <b>Bengaluru Nurse Hiring Requests</b>\n"
            "No nurse requests yet. Caregivers can request a nurse from any of the 3 Bengaluru clinics in CURA.",
            _main_menu_keyboard(0),
        )

    lines = ["👩‍⚕️ <b>Bengaluru Nurse Hiring Requests (Live)</b>\n"]
    buttons: list[list[InlineKeyboardButton]] = []
    for req in reqs:
        icon = "⏳" if req["status"] == "pending" else "✅" if req["status"] == "confirmed" else "❌"
        lines.append(
            f"{icon} <b>{esc(req['patient_name'])}</b> — {esc(req['nurse_name'])} ({esc(req['clinic_name'])})\n"
            f"   {esc(req['shift_type'])} · {esc(req['locality'])}, Bengaluru · ₹{req['rate_inr']}/{req['rate_unit']} · "
            f"<b>{esc(req['status'].upper())}</b>"
        )
        if req["status"] == "pending":
            short_name = req["patient_name"].split()[0]
            buttons.append(
                [
                    InlineKeyboardButton(
                        f"✅ Confirm {short_name} ({req['nurse_name'].split(',')[0]})",
                        callback_data=f"confirm_req:{req['id']}",
                    ),
                    InlineKeyboardButton("❌ Decline", callback_data=f"decline_req:{req['id']}"),
                ]
            )
    buttons.append([InlineKeyboardButton("🏠 Back to Main Menu", callback_data="main_menu")])
    return "\n\n".join(lines), InlineKeyboardMarkup(buttons)


async def handoff_command(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    """View live shift handoff summary or log a new shift handoff note straight to CURA."""
    store, patient = _get_store_and_patient(update)
    pid = patient["id"]

    if context.args:
        note_text = " ".join(context.args).strip()
        nurse_label = getattr(update.effective_user, "first_name", None) or "Nurse Kavita Rao"
        row = store.insert(
            "shift_handoffs",
            {
                "patient_id": pid,
                "outgoing_nurse_name": f"{nurse_label} (via @cura1bot)",
                "shift_label": f"Telegram Shift Handoff ({now_str()})",
                "handoff_notes": note_text,
                "pending_tasks": ["Verify next scheduled dose & BP reading"],
                "snapshot_json": {},
            },
        )
        store.insert(
            "care_events",
            {
                "patient_id": pid,
                "event_type": "shift_handoff",
                "actor_role": "nurse",
                "title": f"Telegram Shift Handoff ({now_str()})",
                "summary": f"{nurse_label}: {note_text}",
                "severity": "info",
                "metadata": {"handoff_id": row["id"], "source": "telegram_bot"},
            },
        )
        publish_live_update(
            title=f"Shift Handoff Logged via @cura1bot",
            summary=f"{nurse_label} for {patient['full_name']}: {note_text}",
            source="telegram_bot",
            actor_role="nurse",
            severity="info",
            patient_id=pid,
            event_type="shift_handoff",
        )
        await update.message.reply_text(
            f"📋 <b>Shift Handoff Saved &amp; Synced Live!</b>\n"
            f"<b>Patient:</b> {esc(patient['full_name'])}\n"
            f"<b>Notes:</b> {esc(note_text)}\n"
            f"🔄 <i>Visible immediately on Nurse Shift Handoff &amp; Caregiver Care Timeline.</i>",
            parse_mode="HTML",
        )
        return

    text = _format_handoff_summary(store, patient)
    await update.message.reply_text(text, parse_mode="HTML")


def _format_handoff_summary(store: CuraStore, patient: dict[str, Any]) -> str:
    pid = patient["id"]
    latest_vitals = store.select("vitals_logs", filters={"patient_id": pid}, order_by="recorded_at", desc=True, limit=1)
    alerts = store.select("excipient_alerts", filters={"patient_id": pid, "resolved": False})
    handoffs = store.select("shift_handoffs", filters={"patient_id": pid}, order_by="created_at", desc=True, limit=3)
    refills = store.select("refill_dispatches", filters={"patient_id": pid, "status": "dispatched"})

    v_text = (
        f"BP {latest_vitals[0]['systolic_bp']}/{latest_vitals[0]['diastolic_bp']} mmHg · "
        f"Sugar {latest_vitals[0]['fasting_glucose_mg_dl']} mg/dL · Stock {latest_vitals[0]['med_stock_days_remaining']}d"
        if latest_vitals
        else "No readings recorded"
    )
    notes_lines = (
        "\n".join(
            f"• <b>{esc(h['outgoing_nurse_name'])}</b> ({esc(h['shift_label'])}): {esc(h['handoff_notes'])}"
            for h in handoffs
        )
        or "• No shift notes yet. Send <code>/handoff &lt;your shift notes&gt;</code> to add one."
    )
    return (
        f"📋 <b>CURA LIVE SHIFT HANDOFF ({now_str()})</b>\n"
        f"<b>Patient:</b> {esc(patient['full_name'])}\n"
        f"<b>Latest Vitals:</b> {v_text}\n"
        f"<b>Dosage Status:</b> {'🛑 LOCKED' if patient.get('dosage_locked') else '✅ Active / Unlocked'}\n"
        f"<b>Unresolved Excipient Alerts:</b> {len(alerts)} · <b>Active Refills:</b> {len(refills)}\n\n"
        f"<b>Recent Shift Notes:</b>\n{notes_lines}"
    )


async def handle_button_click(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    """Handle interactive inline button clicks connected directly to CuraStore."""
    query = update.callback_query
    await query.answer()
    store, patient = _get_store_and_patient(update)
    pid = patient["id"]
    data = query.data or ""

    if data == "main_menu":
        text, pending_count = _format_live_dashboard_text(store, patient)
        await query.edit_message_text(text=text, parse_mode="HTML", reply_markup=_main_menu_keyboard(pending_count))
        return

    if data == "switch_patient":
        patients = store.select("patients", order_by="created_at", desc=False)
        idx = next((i for i, p in enumerate(patients) if p["id"] == pid), 0)
        next_patient = patients[(idx + 1) % len(patients)] if len(patients) > 1 else patient
        if update.effective_chat is not None:
            register_telegram_subscriber(
                store,
                chat_id=str(update.effective_chat.id),
                active_patient_id=next_patient["id"],
            )
        text, pending_count = _format_live_dashboard_text(store, next_patient)
        await query.edit_message_text(text=text, parse_mode="HTML", reply_markup=_main_menu_keyboard(pending_count))
        return

    if data == "check_dose":
        logs = store.select("vitals_logs", filters={"patient_id": pid}, order_by="recorded_at", desc=True, limit=1)
        if logs:
            v = logs[0]
            body = (
                f"💉 <b>Live Vitals &amp; Doctor Sliding Scale ({esc(patient['full_name'])})</b>\n"
                f"• BP: <b>{v['systolic_bp']}/{v['diastolic_bp']} mmHg</b> · Sugar: <b>{v['fasting_glucose_mg_dl']} mg/dL</b>\n"
                f"• SpO2: <b>{v['spo2_percent']}%</b> · Stock: <b>{v['med_stock_days_remaining']} days</b>\n"
                f"• Rule: <code>{esc(v['matched_rule_label'])}</code>\n"
                f"• Guidance: {esc(v['dosage_instruction'])}\n\n"
                f"Send <code>/vitals &lt;sys&gt; &lt;dia&gt; &lt;sugar&gt;</code> anytime to log a new reading."
            )
        else:
            body = f"💉 No vitals logged yet for {esc(patient['full_name'])}. Send <code>/vitals 132 82 124</code>."
        kb = InlineKeyboardMarkup(
            [
                [
                    InlineKeyboardButton("⏰ Snooze Reminder (15s)", callback_data="snooze_dose"),
                    InlineKeyboardButton("🏠 Menu", callback_data="main_menu"),
                ]
            ]
        )
        await query.edit_message_text(text=body, parse_mode="HTML", reply_markup=kb)
        return

    if data == "snooze_dose":
        if query.message is not None:
            asyncio.create_task(
                delayed_adaptive_reminder(
                    context.bot,
                    query.message.chat_id,
                    15,
                    f"🔔 <b>Adaptive Dose Reminder ({esc(patient['full_name'])})</b>\n"
                    f"15-second demo snooze completed. Please log vitals via <code>/vitals</code> or confirm dose.",
                )
            )
        await query.edit_message_text(
            text="⏰ <b>Reminder Snoozed</b> — CURA will send a follow-up nudge in 15 seconds.",
            parse_mode="HTML",
            reply_markup=InlineKeyboardMarkup([[InlineKeyboardButton("🏠 Menu", callback_data="main_menu")]]),
        )
        return

    if data == "excipient_alert":
        active_rx = store.select("prescriptions", filters={"patient_id": pid, "active": True})
        alerts = store.select("excipient_alerts", filters={"patient_id": pid, "resolved": False})
        poly = compute_polypharmacy_load(active_rx, float(patient.get("daily_sodium_limit_mg", 50.0)))
        meds_str = ", ".join(rx["brand_name"] for rx in active_rx) or "None"
        alert_lines = (
            "\n".join(
                f"• <b>[{esc(a['severity'].upper())}] {esc(a['excipient_name'])}</b> ({esc(a['brand_name'])}): {esc(a['details'])}"
                for a in alerts[:5]
            )
            or "• ✅ No unresolved excipient alerts."
        )
        text = (
            f"🧪 <b>Live Excipient Profile ({esc(patient['full_name'])})</b>\n"
            f"<b>Known Allergies:</b> {esc(', '.join(patient.get('allergies', [])) or 'None')}\n"
            f"<b>Active Meds ({len(active_rx)}):</b> {esc(meds_str)}\n"
            f"<b>Daily Sodium:</b> {poly['daily_excipient_sodium_mg']}/{poly['daily_sodium_limit_mg']} mg\n"
            f"<b>Hidden Sugars:</b> {poly['daily_excipient_sugar_mg']} mg\n\n"
            f"<b>Active Flags:</b>\n{alert_lines}\n\n"
            f"Run <code>/checkdrug Losar 50</code> or send a prescription photo to scan live."
        )
        await query.edit_message_text(
            text=text,
            parse_mode="HTML",
            reply_markup=InlineKeyboardMarkup([[InlineKeyboardButton("🏠 Menu", callback_data="main_menu")]]),
        )
        return

    if data == "nurse_requests":
        text, markup = _build_nurse_requests_view(store)
        await query.edit_message_text(text=text, parse_mode="HTML", reply_markup=markup)
        return

    if data.startswith("confirm_req:") or data.startswith("decline_req:"):
        decision = "confirmed" if data.startswith("confirm_req:") else "declined"
        req_id = data.split(":", 1)[1]
        req = store.get_one("nurse_requests", {"id": req_id})
        if not req:
            await query.edit_message_text(
                text="⚠️ Request not found.",
                reply_markup=InlineKeyboardMarkup([[InlineKeyboardButton("🏠 Menu", callback_data="main_menu")]]),
            )
            return
        if req["status"] != "pending":
            await query.edit_message_text(
                text=f"ℹ️ Request for <b>{esc(req['patient_name'])}</b> is already <b>{esc(req['status'].upper())}</b>.",
                parse_mode="HTML",
                reply_markup=InlineKeyboardMarkup([[InlineKeyboardButton("👩‍⚕️ View Requests", callback_data="nurse_requests")]]),
            )
            return

        responder = getattr(update.effective_user, "first_name", None) or req["nurse_name"]
        updated = await update_hire_request_status(
            store,
            req,
            new_status=decision,
            actor_role="nurse",
            responder_name=f"{responder} (via @cura1bot)",
            response_note=(
                f"Confirmed live via Telegram @cura1bot for {req['shift_type']} in {req['locality']}."
                if decision == "confirmed"
                else "Declined live via Telegram @cura1bot."
            ),
        )
        publish_live_update(
            title=f"Telegram Nurse Request {decision.title()}",
            summary=f"{updated['nurse_name']} ({updated['clinic_name']}) {decision} {updated['patient_name']}'s request via @cura1bot.",
            source="telegram_bot",
            actor_role="nurse",
            severity="info" if decision == "confirmed" else "warning",
            patient_id=updated["patient_id"],
            event_type="nurse_hiring",
        )
        badge = "✅ <b>ASSIGNMENT CONFIRMED</b>" if decision == "confirmed" else "❌ <b>REQUEST DECLINED</b>"
        await query.edit_message_text(
            text=(
                f"{badge}\n"
                f"<b>Patient:</b> {esc(updated['patient_name'])}\n"
                f"<b>Clinic:</b> {esc(updated['clinic_name'])} ({esc(updated['locality'])}, Bengaluru)\n"
                f"<b>Nurse:</b> {esc(updated['nurse_name'])}\n"
                f"🔄 <i>Caregiver, Nurse &amp; Patient web portals updated immediately!</i>"
            ),
            parse_mode="HTML",
            reply_markup=InlineKeyboardMarkup(
                [
                    [
                        InlineKeyboardButton("👩‍⚕️ All Requests", callback_data="nurse_requests"),
                        InlineKeyboardButton("🏠 Menu", callback_data="main_menu"),
                    ]
                ]
            ),
        )
        return

    if data == "shift_handoff":
        text = _format_handoff_summary(store, patient)
        await query.edit_message_text(
            text=text,
            parse_mode="HTML",
            reply_markup=InlineKeyboardMarkup([[InlineKeyboardButton("🏠 Menu", callback_data="main_menu")]]),
        )
        return

    if data == "dispatch_refill":
        active_rx = store.select("prescriptions", filters={"patient_id": pid, "active": True})
        med_names = [f"{rx['active_salt']} {rx['strength']}" for rx in active_rx] or ["Scheduled Diabetes/BP Regimen"]
        res = await dispatch_nearest_volunteer(
            store,
            patient=patient,
            medications_requested=med_names,
            stock_days_remaining=2,
        )
        if res:
            vol = res["volunteer"]
            publish_live_update(
                title=f"Telegram Refill Dispatched ({vol['full_name']})",
                summary=f"Dispatched via @cura1bot to {vol['nearest_jan_aushadhi_kendra']} ({res['distance_km']} km).",
                source="telegram_bot",
                actor_role="caregiver",
                severity="info",
                patient_id=pid,
                event_type="refill_dispatch",
            )
            text = (
                f"🛵 <b>Jan Aushadhi Volunteer Dispatched Live!</b>\n"
                f"<b>Patient:</b> {esc(patient['full_name'])}\n"
                f"<b>Volunteer:</b> {esc(vol['full_name'])} ({res['distance_km']} km away)\n"
                f"<b>Kendra:</b> {esc(vol['nearest_jan_aushadhi_kendra'])}\n"
                f"<b>Medications:</b> {esc(', '.join(med_names[:4]))}\n"
                f"🔄 <i>Caregiver Refills &amp; Patient Refill Status updated live.</i>"
            )
        else:
            text = "⚠️ No verified volunteers are currently available."
        await query.edit_message_text(
            text=text,
            parse_mode="HTML",
            reply_markup=InlineKeyboardMarkup([[InlineKeyboardButton("🏠 Menu", callback_data="main_menu")]]),
        )
        return

    if data == "emergency":
        store.insert(
            "care_events",
            {
                "patient_id": pid,
                "event_type": "dosage_lock",
                "actor_role": "caregiver",
                "title": "Emergency Escalation Triggered via @cura1bot",
                "summary": f"Priority physician escalation sent to {patient['doctor_name']} and {patient['caregiver_name']}.",
                "severity": "critical",
                "metadata": {"source": "telegram_bot"},
            },
        )
        await dispatch_telegram_alert(
            store,
            patient_id=pid,
            recipient_role="doctor",
            recipient_name=patient["doctor_name"],
            chat_id=patient["doctor_telegram_chat_id"],
            alert_type="danger_vitals_lock",
            message_text=(
                f"[CURA EMERGENCY ESCALATION — @cura1bot]\n"
                f"Patient: {patient['full_name']} ({patient['age']}, {patient['city']})\n"
                f"Doctor: {patient['doctor_name']} · Caregiver: {patient['caregiver_name']}\n"
                f"Immediate physician callback requested."
            ),
        )
        publish_live_update(
            title=f"EMERGENCY ESCALATION ({patient['full_name']})",
            summary=f"Triggered via @cura1bot — escalated to {patient['doctor_name']}.",
            source="telegram_bot",
            actor_role="caregiver",
            severity="critical",
            patient_id=pid,
            event_type="dosage_lock",
        )
        await query.edit_message_text(
            text=(
                f"🚨 <b>EMERGENCY ESCALATION DISPATCHED</b>\n"
                f"Priority clinical alert logged and broadcast for <b>{esc(patient['full_name'])}</b>:\n"
                f"• Doctor: <b>{esc(patient['doctor_name'])}</b>\n"
                f"• Caregiver: <b>{esc(patient['caregiver_name'])}</b>\n"
                f"🔄 <i>Synced live across all CURA portals.</i>"
            ),
            parse_mode="HTML",
            reply_markup=InlineKeyboardMarkup([[InlineKeyboardButton("🏠 Menu", callback_data="main_menu")]]),
        )


async def handle_pill_photo(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    """Run REAL Gemini Vision OCR on any prescription/strip photo sent to @cura1bot and sync live!"""
    store, patient = _get_store_and_patient(update)
    if not update.message or not update.message.photo:
        return

    wait_msg = await update.message.reply_text("🔍 Scanning photo with CURA Gemini Vision OCR...")
    try:
        photo_file = await update.message.photo[-1].get_file()
        image_bytes = bytes(await photo_file.download_as_bytearray())
        extracted, _used_mock = extract_medications_from_image(image_bytes, mime_type="image/jpeg")

        if not extracted:
            await wait_msg.edit_text(
                "⚠️ No legible medicines were detected in that photo. Please send a clearer photo of the prescription or medicine strip."
            )
            return

        matched_items: list[dict[str, Any]] = []
        unmatched_names: list[str] = []
        seen_brands: set[str] = set()
        for raw in extracted:
            match = lookup_medication(raw["brand_name"], raw.get("active_salt"))
            if match:
                key = match["brand_name"].lower()
                if key not in seen_brands:
                    seen_brands.add(key)
                    matched_items.append(
                        {
                            "brand_name": match["brand_name"],
                            "active_salt": match["active_salt"],
                            "strength": raw.get("strength") or match["strength"],
                            "doses_per_day": raw.get("doses_per_day", 1),
                        }
                    )
            else:
                unmatched_names.append(raw["brand_name"])

        if not matched_items:
            await wait_msg.edit_text(
                f"🔎 Gemini Vision detected: <b>{esc(', '.join(unmatched_names))}</b>.\n"
                "None of those matched CURA's 21-drug Indian excipient catalog.",
                parse_mode="HTML",
            )
            return

        result = await analyze_medications_for_patient(
            store,
            patient,
            matched_items,
            actor_role="caregiver",
            extraction_source="ocr",
            ocr_used=True,
            save_to_regimen=True,
        )
        brands = ", ".join(m["brand_name"] for m in result["analyzed_medications"])
        conflicts = result["conflicts"]

        publish_live_update(
            title=f"Telegram OCR Scan: {brands}",
            summary=f"Extracted via @cura1bot ({len(conflicts)} conflict(s)) for {patient['full_name']}.",
            source="telegram_bot",
            actor_role="caregiver",
            severity="critical" if conflicts else "info",
            patient_id=patient["id"],
            event_type="excipient_alert" if conflicts else "live_sync",
        )

        conflict_text = (
            "\n".join(
                f"• <b>[{esc(c['severity'].upper())}] {esc(c['excipient_name'])}</b> ({esc(c['brand_name'])}): {esc(c['details'])}"
                for c in conflicts[:5]
            )
            or "• ✅ No excipient conflicts detected."
        )
        await wait_msg.edit_text(
            f"🧪 <b>CURA Gemini Vision OCR Complete</b>\n"
            f"<b>Patient:</b> {esc(patient['full_name'])}\n"
            f"<b>Matched Medicines:</b> {esc(brands)}\n\n"
            f"<b>Excipient Check:</b>\n{conflict_text}\n\n"
            f"🔄 <i>Added to regimen &amp; synced live to all CURA portals.</i>",
            parse_mode="HTML",
        )
    except OcrServiceError as exc:
        await wait_msg.edit_text(f"⚠️ OCR Error ({exc.error_code}): {esc(str(exc))}", parse_mode="HTML")
    except Exception as exc:
        logger.exception("Telegram photo OCR failed: %s", exc)
        await wait_msg.edit_text(f"⚠️ Could not process photo: {esc(str(exc)[:180])}", parse_mode="HTML")


async def handle_voice_or_text(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    """Handle voice notes and free-text care questions grounded in live CuraStore data."""
    store, patient = _get_store_and_patient(update)
    pid = patient["id"]

    if update.message.voice:
        logs = store.select("vitals_logs", filters={"patient_id": pid}, order_by="recorded_at", desc=True, limit=1)
        latest_line = (
            f"Latest Sugar: <b>{logs[0]['fasting_glucose_mg_dl']} mg/dL</b> · {esc(logs[0]['dosage_instruction'])}"
            if logs
            else "Follow baseline doctor schedule."
        )
        publish_live_update(
            title=f"Voice Note Received via @cura1bot",
            summary=f"Vernacular voice care check evaluated for {patient['full_name']}.",
            source="telegram_bot",
            actor_role="caregiver",
            severity="info",
            patient_id=pid,
            event_type="live_sync",
        )
        await update.message.reply_text(
            f"🎤 <b>Voice Care Query Evaluated ({esc(patient['full_name'])})</b>\n"
            f"• {latest_line}\n"
            f"• Supervising Doctor: <b>{esc(patient['doctor_name'])}</b>",
            parse_mode="HTML",
        )
        return

    user_text = (update.message.text or "").lower()
    if any(word in user_text for word in ["acidity", "bloating", "symptom", "gastric", "stomach", "nausea"]):
        active_rx = store.select("prescriptions", filters={"patient_id": pid, "active": True})
        poly = compute_polypharmacy_load(active_rx, float(patient.get("daily_sodium_limit_mg", 50.0)))
        reply = (
            f"🩺 <b>Symptom-to-Excipient Detective ({esc(patient['full_name'])})</b>\n"
            f"GI symptoms (acidity/bloating) can correlate with cumulative hidden sugars "
            f"(<b>{poly['daily_excipient_sugar_mg']} mg/day</b>) or lactose/sorbitol fillers.\n"
            f"Allergenic excipients in active regimen: <b>{esc(', '.join(poly['flagged_allergens']) or 'None')}</b>.\n"
            f"Please share with <b>{esc(patient['doctor_name'])}</b> before changing any brand."
        )
    elif any(word in user_text for word in ["nurse", "request", "booking", "hire", "clinic"]):
        text, markup = _build_nurse_requests_view(store)
        await update.message.reply_text(text, parse_mode="HTML", reply_markup=markup)
        return
    elif any(word in user_text for word in ["overlap", "duplicate", "dolo", "brufen", "combiflam", "painkiller", "losar", "pan"]):
        reply = (
            "🧪 <b>Instant Drug &amp; Excipient Check</b>\n"
            "Run <code>/checkdrug &lt;medicine&gt;</code> (e.g. <code>/checkdrug Losar 50</code> or "
            "<code>/checkdrug Combiflam</code>) or send a photo of the medicine strip to check live against "
            f"<b>{esc(patient['full_name'])}</b>'s allergies &amp; active regimen."
        )
    elif any(word in user_text for word in ["sugar", "insulin", "bp", "vitals", "glucose"]):
        logs = store.select("vitals_logs", filters={"patient_id": pid}, order_by="recorded_at", desc=True, limit=1)
        if logs:
            v = logs[0]
            reply = (
                f"📊 <b>Latest Vitals ({esc(patient['full_name'])})</b>\n"
                f"BP: <b>{v['systolic_bp']}/{v['diastolic_bp']} mmHg</b> · Sugar: <b>{v['fasting_glucose_mg_dl']} mg/dL</b>\n"
                f"Guidance: {esc(v['dosage_instruction'])}\n"
                f"Log a new reading anytime via <code>/vitals &lt;sys&gt; &lt;dia&gt; &lt;sugar&gt;</code>."
            )
        else:
            reply = "No vitals logged yet. Send <code>/vitals 132 82 124</code>."
    else:
        text, pending_count = _format_live_dashboard_text(store, patient)
        await update.message.reply_text(text, parse_mode="HTML", reply_markup=_main_menu_keyboard(pending_count))
        return

    await update.message.reply_text(reply, parse_mode="HTML")


def build_telegram_application(token: str) -> Application:
    """Construct python-telegram-bot Application wired to live CuraStore services."""
    ptb_app = Application.builder().token(token).build()
    ptb_app.add_handler(CommandHandler("start", start_command))
    ptb_app.add_handler(CommandHandler("patient", switch_patient_command))
    ptb_app.add_handler(CommandHandler("checkdrug", check_drug_command))
    ptb_app.add_handler(CommandHandler("vitals", log_vitals_command))
    ptb_app.add_handler(CommandHandler("requests", requests_command))
    ptb_app.add_handler(CommandHandler("handoff", handoff_command))
    ptb_app.add_handler(CallbackQueryHandler(handle_button_click))
    ptb_app.add_handler(MessageHandler(filters.PHOTO, handle_pill_photo))
    ptb_app.add_handler(MessageHandler(filters.VOICE | (filters.TEXT & ~filters.COMMAND), handle_voice_or_text))
    return ptb_app


def main() -> None:
    token = resolve_bot_token()
    if not token or token == "YOUR_TELEGRAM_BOT_TOKEN_HERE":
        raise RuntimeError(
            "TELEGRAM_BOT_TOKEN is not set. Add TELEGRAM_BOT_TOKEN to backend/.env or environment variables."
        )

    ptb_app = build_telegram_application(token)
    logger.info("CURA Live Telegram Bot (@cura1bot) running via Long Polling...")
    ptb_app.run_polling(allowed_updates=Update.ALL_TYPES, drop_pending_updates=False)


if __name__ == "__main__":
    main()
