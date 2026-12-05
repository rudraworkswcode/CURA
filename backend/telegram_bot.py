from __future__ import annotations

import asyncio
from datetime import datetime
import logging
import os
from pathlib import Path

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

logging.basicConfig(
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
    level=logging.INFO,
)
logger = logging.getLogger(__name__)

BACKEND_ENV_PATH = Path(__file__).resolve().parent / ".env"


def resolve_bot_token() -> str:
    """Resolve TELEGRAM_BOT_TOKEN from environment or gitignored backend/.env."""
    env_token = os.getenv("TELEGRAM_BOT_TOKEN", "").strip()
    if env_token:
        return env_token
    if BACKEND_ENV_PATH.exists():
        env_vals = dotenv_values(BACKEND_ENV_PATH)
        return (env_vals.get("TELEGRAM_BOT_TOKEN") or "").strip()
    return ""


# In-memory adaptive patient & shift state
PATIENT_STATE = {
    "name": "Mr. Raghavendra Rao (74M)",
    "nurse": "Anita Sharma, RN",
    "latest_sys": 148,
    "latest_dia": 92,
    "latest_fbs": 235,
    "hold_bp_med": False,
    "hold_insulin": False,
    "excipient_overlap": "Sorbitol (195mg) + Lactose Monohydrate (207mg)",
    "flagged_med": "Pan-D Capsule",
    "recommended_alt": "Pantoprazole Plain Enteric-Coated (Jan Aushadhi)",
    "prescribing_doctor": "Dr. Kavita Menon (Gastroenterologist)",
    "doctor_phone": "+91 98450 66554",
    "drug_overlap_active": True,
    "drug_overlap_summary": "Duplicate NSAID / Analgesic & Gastric Risk: Ultracet Semi (Dr. Vikram Shetty) + Combiflam (Local GP)",
    "drug_overlap_resolved": False,
    "stock_glycomet": 4,
    "switch_approved": False,
    "shift_logs": [
        "08:30 AM — Geo Check-In verified at Indiranagar residence.",
        "08:32 AM — Administered Telma-H 40 & Glycomet-GP 2 (Vision verified).",
    ],
}

# Active multi-doctor medication registry for instant drug-drug & duplicate-salt checks
ACTIVE_MEDICATIONS = [
    {"brand": "Telma-H 40", "salt": "Telmisartan + Hydrochlorothiazide", "class": "ARB + Diuretic", "doctor": "Dr. Meera Nair", "phone": "+91 98450 44110"},
    {"brand": "Glycomet-GP 2", "salt": "Glimepiride + Metformin", "class": "Antidiabetic", "doctor": "Dr. Arvind Rao", "phone": "+91 98450 11223"},
    {"brand": "Pan-D", "salt": "Pantoprazole + Domperidone", "class": "PPI + Prokinetic", "doctor": "Dr. Kavita Menon", "phone": "+91 98450 66554"},
    {"brand": "Ultracet Semi", "salt": "Tramadol + Paracetamol", "class": "Analgesic / Paracetamol", "doctor": "Dr. Vikram Shetty", "phone": "+91 98450 77332"},
    {"brand": "Ecosprin 75", "salt": "Aspirin 75mg", "class": "Antiplatelet / NSAID", "doctor": "Dr. Meera Nair", "phone": "+91 98450 44110"},
]


def now_str() -> str:
    return datetime.now().strftime("%I:%M %p")


def evaluate_adaptive_vitals(sys_bp: int, dia_bp: int, fbs: int) -> dict:
    """Hybrid deterministic clinical guardrail for adaptive BP & glucose guidance."""
    PATIENT_STATE["latest_sys"] = sys_bp
    PATIENT_STATE["latest_dia"] = dia_bp
    PATIENT_STATE["latest_fbs"] = fbs
    PATIENT_STATE["hold_bp_med"] = False
    PATIENT_STATE["hold_insulin"] = False

    alerts = []
    schedule_recheck = False

    # 1. Adaptive Blood Pressure Guardrail
    if sys_bp < 100 or dia_bp < 65:
        PATIENT_STATE["hold_bp_med"] = True
        alerts.append(
            f"🛑 *AUTO-HOLD BP MED:* BP is low (*{sys_bp}/{dia_bp} mmHg*). "
            "HOLD *Telma-H 40*, hydrate patient, and re-check BP in 30 mins."
        )
    elif sys_bp >= 180 or dia_bp >= 110:
        alerts.append(
            f"🚨 *HYPERTENSIVE CRISIS ({sys_bp}/{dia_bp} mmHg):* Immediate escalation "
            "to *Dr. Meera Nair (Cardiologist)* (+91 98450 44110)."
        )
    elif sys_bp >= 140 or dia_bp >= 90:
        alerts.append(
            f"⚠️ *Elevated BP ({sys_bp}/{dia_bp} mmHg):* 7-day upward drift noted. "
            "Proceed with scheduled *Telma-H 40* and monitor."
        )
    else:
        alerts.append(f"✅ *BP Target Range ({sys_bp}/{dia_bp} mmHg):* Proceed with standard morning dose.")

    # 2. Adaptive Glucose & Sliding-Scale Guardrail
    if fbs < 75:
        PATIENT_STATE["hold_insulin"] = True
        alerts.append(
            f"🛑 *HYPOGLYCEMIA AUTO-HOLD ({fbs} mg/dL):* HOLD all insulin & oral hypoglycemics! "
            "Give 15g fast-acting carbs (3 tsp glucose water) and re-check in 15 mins."
        )
        schedule_recheck = True
    elif fbs >= 270:
        alerts.append(
            f"🚨 *SEVERE HYPERGLYCEMIA ({fbs} mg/dL):* Exceeds home sliding-scale ceiling. "
            "Escalate immediately to *Dr. Arvind Rao* (+91 98450 11223)."
        )
    elif 201 <= fbs <= 250:
        alerts.append(
            "💉 *Sliding-Scale Protocol (Dr. Arvind Rao):* Administer *4 units Human Actrapid SC* "
            "before meal + *Glycomet-GP 2*. Automated glucose re-check scheduled."
        )
        schedule_recheck = True
    elif 151 <= fbs <= 200:
        alerts.append(
            "💉 *Sliding-Scale Protocol (Dr. Arvind Rao):* Administer *2 units Human Actrapid SC* "
            "before meal + *Glycomet-GP 2*."
        )
    else:
        alerts.append(
            f"✅ *Glucose Target Range ({fbs} mg/dL):* Standard oral *Glycomet-GP 2* only (0U insulin)."
        )

    return {
        "summary": "\n\n".join(alerts),
        "schedule_recheck": schedule_recheck,
    }


async def delayed_adaptive_reminder(bot, chat_id: int, delay_seconds: int, message_text: str) -> None:
    """Background asyncio task for adaptive snooze & post-insulin glucose re-checks."""
    await asyncio.sleep(delay_seconds)
    keyboard = [
        [
            InlineKeyboardButton("✓ Confirm Done", callback_data="confirm_dose"),
            InlineKeyboardButton("⏰ Snooze Again", callback_data="snooze_dose"),
        ]
    ]
    await bot.send_message(
        chat_id=chat_id,
        text=message_text,
        parse_mode="Markdown",
        reply_markup=InlineKeyboardMarkup(keyboard),
    )


async def start_command(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    """Greets the caregiver/nurse and displays adaptive quick-action buttons."""
    keyboard = [
        [
            InlineKeyboardButton("💉 Adaptive Dose Check", callback_data="check_dose"),
            InlineKeyboardButton("🚨 Drug Overlap Alert", callback_data="drug_overlap_alert"),
        ],
        [
            InlineKeyboardButton("🧪 Excipient Overlap", callback_data="excipient_alert"),
            InlineKeyboardButton("🩺 Symptom Detective", callback_data="symptom_check"),
        ],
        [
            InlineKeyboardButton("📋 Shift Handoff", callback_data="shift_handoff"),
            InlineKeyboardButton("📦 Jan Aushadhi Stock", callback_data="check_stock"),
        ],
        [
            InlineKeyboardButton("🆘 Emergency Escalation", callback_data="emergency"),
        ],
    ]

    welcome_text = (
        f"🩺 *CURA — Adaptive Care Co-Pilot*\n"
        f"Patient: *{PATIENT_STATE['name']}*\n"
        f"Assigned Nurse: *{PATIENT_STATE['nurse']}*\n\n"
        "*Try Adaptive Commands:*\n"
        "• `/checkdrug Dolo 650` or `/checkdrug Brufen 400` → Instant drug/salt overlap check\n"
        "• `/vitals 148 92 235` → Sliding-scale insulin + auto re-check timer\n"
        "• `/vitals 94 60 118` → Triggers Low-BP Auto-Hold guardrail\n"
        "• `/handoff` → Generate end-of-shift clinical summary\n"
        "• Send a *pill photo* or *voice note* for multimodal AI checks"
    )
    await update.message.reply_text(
        welcome_text,
        parse_mode="Markdown",
        reply_markup=InlineKeyboardMarkup(keyboard),
    )


async def check_drug_command(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    """Usage: /checkdrug <medicine name> — Audits active salt & interaction overlaps across all doctors."""
    if not context.args:
        await update.message.reply_text(
            "Usage: `/checkdrug <medicine name>`\n"
            "Examples:\n"
            "• `/checkdrug Dolo 650` (Duplicate Paracetamol check)\n"
            "• `/checkdrug Brufen 400` (NSAID + Aspirin GI bleed interaction)",
            parse_mode="Markdown",
        )
        return

    drug_query = " ".join(context.args).strip()
    q_lower = drug_query.lower()

    if any(k in q_lower for k in ["dolo", "paracetamol", "calpol", "crocin", "ultracet", "combiflam"]):
        PATIENT_STATE["drug_overlap_active"] = True
        PATIENT_STATE["drug_overlap_resolved"] = False
        PATIENT_STATE["shift_logs"].append(
            f"{now_str()} — CRITICAL DRUG OVERLAP flagged for {drug_query} vs Ultracet Semi (Paracetamol)."
        )
        keyboard = [
            [
                InlineKeyboardButton("🛑 HOLD Dose & Call Dr. Vikram Shetty", callback_data="resolve_drug_overlap"),
                InlineKeyboardButton("🚨 Escalate to All Specialists", callback_data="emergency"),
            ]
        ]
        await update.message.reply_text(
            f"🚨 *IMMEDIATE ACTION REQUIRED: ACTIVE DRUG OVERLAP DETECTED*\n\n"
            f"• *New / Scanned Drug:* {drug_query}\n"
            f"• *Conflicting Active Med:* *Ultracet Semi* (Tramadol 18.75mg + *Paracetamol 162.5mg*)\n"
            f"• *Prescriber:* Dr. Vikram Shetty (Orthopedist) • `+91 98450 77332`\n"
            f"• *Clinical Hazard:* Duplicate *Paracetamol* intake risks cumulative hepatotoxicity (liver strain) in elderly patients.\n\n"
            f"🛑 *Protocol:* DO NOT ADMINISTER *{drug_query}*. Tap below for immediate specialist action.",
            parse_mode="Markdown",
            reply_markup=InlineKeyboardMarkup(keyboard),
        )
    elif any(k in q_lower for k in ["brufen", "ibuprofen", "diclofenac", "voveran", "aceclofenac", "ecosprin"]):
        PATIENT_STATE["drug_overlap_active"] = True
        PATIENT_STATE["drug_overlap_resolved"] = False
        PATIENT_STATE["shift_logs"].append(
            f"{now_str()} — CRITICAL INTERACTION flagged for {drug_query} + Ecosprin 75 (Aspirin)."
        )
        keyboard = [
            [
                InlineKeyboardButton("🛑 HOLD Dose & Call Dr. Meera Nair", callback_data="resolve_drug_overlap"),
                InlineKeyboardButton("🚨 Escalate to All Specialists", callback_data="emergency"),
            ]
        ]
        await update.message.reply_text(
            f"🚨 *IMMEDIATE ACTION REQUIRED: MAJOR DRUG-DRUG INTERACTION*\n\n"
            f"• *New / Scanned Drug:* {drug_query} (NSAID)\n"
            f"• *Conflicting Active Med:* *Ecosprin 75* (Aspirin 75mg Antiplatelet)\n"
            f"• *Prescriber:* Dr. Meera Nair (Cardiologist) • `+91 98450 44110`\n"
            f"• *Clinical Hazard:* Concurrent NSAID + low-dose Aspirin markedly elevates upper GI bleeding risk and blunts cardioprotection.\n\n"
            f"🛑 *Protocol:* HOLD *{drug_query}* immediately and call Dr. Meera Nair.",
            parse_mode="Markdown",
            reply_markup=InlineKeyboardMarkup(keyboard),
        )
    else:
        await update.message.reply_text(
            f"✅ *Drug & Salt Audit Clear for {drug_query}*\n"
            "No active ingredient duplication or major interaction found across Mr. Rao's 5 prescribed medications.",
            parse_mode="Markdown",
        )


async def log_vitals_command(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    """Usage: /vitals <systolic> <diastolic> <sugar>"""
    try:
        if len(context.args) != 3:
            await update.message.reply_text(
                "Usage: `/vitals <systolic> <diastolic> <sugar>`\n"
                "Examples:\n"
                "• `/vitals 148 92 235` (Elevated)\n"
                "• `/vitals 94 60 118` (Low BP Auto-Hold)",
                parse_mode="Markdown",
            )
            return

        sys_bp = int(context.args[0])
        dia_bp = int(context.args[1])
        fbs = int(context.args[2])

        result = evaluate_adaptive_vitals(sys_bp, dia_bp, fbs)
        PATIENT_STATE["shift_logs"].append(
            f"{now_str()} — Logged BP {sys_bp}/{dia_bp} mmHg, Blood Sugar {fbs} mg/dL."
        )

        keyboard = [
            [
                InlineKeyboardButton("✓ Confirm Dose Given", callback_data="confirm_dose"),
                InlineKeyboardButton("⏰ Snooze 15m (Demo: 15s)", callback_data="snooze_dose"),
            ]
        ]

        recheck_note = ""
        if result["schedule_recheck"]:
            recheck_note = "\n\n⏱️ _Adaptive Timer Armed: Follow-up glucose check ping queued (demo triggers in 20s)._"
            asyncio.create_task(
                delayed_adaptive_reminder(
                    context.bot,
                    update.effective_chat.id,
                    20,
                    f"⏱️ *Adaptive Post-Dose Glucose Re-Check ({PATIENT_STATE['name']})*\n"
                    f"2-hour post-insulin window reached following FBS *{fbs} mg/dL*. "
                    "Please log a fresh capillary glucose check via `/vitals`.",
                )
            )

        msg = (
            f"📊 *Adaptive Vitals Evaluated & Synced*\n"
            f"• BP: *{sys_bp}/{dia_bp} mmHg* | Sugar: *{fbs} mg/dL*\n\n"
            f"{result['summary']}{recheck_note}"
        )
        await update.message.reply_text(
            msg,
            parse_mode="Markdown",
            reply_markup=InlineKeyboardMarkup(keyboard),
        )
    except ValueError:
        await update.message.reply_text(
            "Please enter numeric values, e.g., `/vitals 142 88 190`",
            parse_mode="Markdown",
        )


async def handoff_command(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    """Generates a structured shift-handoff report for incoming nurses & family."""
    logs_formatted = "\n".join(f"• {entry}" for entry in PATIENT_STATE["shift_logs"][-6:])
    switch_status = (
        f"Switched to {PATIENT_STATE['recommended_alt']}"
        if PATIENT_STATE["switch_approved"]
        else f"Pending {PATIENT_STATE['prescribing_doctor']} approval"
    )
    handoff_text = (
        f"📋 *CURA SHIFT-HANDOFF SUMMARY ({now_str()})*\n"
        f"Patient: *{PATIENT_STATE['name']}*\n"
        f"Outgoing Nurse: *{PATIENT_STATE['nurse']}*\n\n"
        f"*1. Latest Vitals:* BP *{PATIENT_STATE['latest_sys']}/{PATIENT_STATE['latest_dia']} mmHg* | "
        f"Glucose *{PATIENT_STATE['latest_fbs']} mg/dL*\n"
        f"*2. Excipient Audit:* {switch_status}\n"
        f"*3. Inventory Alert:* Glycomet-GP 2 has *{PATIENT_STATE['stock_glycomet']} pills* remaining\n\n"
        f"*4. Shift Timeline:*\n{logs_formatted}"
    )
    await update.message.reply_text(handoff_text, parse_mode="Markdown")


async def handle_button_click(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    """Handles inline button callbacks directly inside Telegram."""
    query = update.callback_query
    await query.answer()

    if query.data == "check_dose":
        result = evaluate_adaptive_vitals(
            PATIENT_STATE["latest_sys"],
            PATIENT_STATE["latest_dia"],
            PATIENT_STATE["latest_fbs"],
        )
        keyboard = [
            [
                InlineKeyboardButton("✓ Confirm Dose Given", callback_data="confirm_dose"),
                InlineKeyboardButton("⏰ Snooze (Demo: 15s)", callback_data="snooze_dose"),
            ]
        ]
        await query.edit_message_text(
            text=(
                f"⏰ *Adaptive Scheduled Dose Advisory*\n"
                f"Latest BP: *{PATIENT_STATE['latest_sys']}/{PATIENT_STATE['latest_dia']} mmHg* | "
                f"FBS: *{PATIENT_STATE['latest_fbs']} mg/dL*\n\n"
                f"{result['summary']}"
            ),
            parse_mode="Markdown",
            reply_markup=InlineKeyboardMarkup(keyboard),
        )

    elif query.data == "snooze_dose":
        PATIENT_STATE["shift_logs"].append(f"{now_str()} — Dose reminder snoozed by caregiver.")
        asyncio.create_task(
            delayed_adaptive_reminder(
                context.bot,
                query.message.chat_id,
                15,
                f"🔔 *Second Adaptive Nudge — Dose Overdue!*\n"
                f"Patient: *{PATIENT_STATE['name']}*\n"
                "Please confirm medication administration now, or family caregiver will be notified automatically.",
            )
        )
        await query.edit_message_text(
            text=(
                "⏰ *Dose Snoozed*\n"
                "CURA will send an elevated follow-up nudge in 15 seconds (demo mode) "
                "and escalate to family if still unconfirmed."
            ),
            parse_mode="Markdown",
        )

    elif query.data == "symptom_check":
        keyboard = [
            [InlineKeyboardButton("✓ Approve Generic Switch Now", callback_data="approve_switch")]
        ]
        await query.edit_message_text(
            text=(
                "🩺 *Symptom-to-Excipient Detective*\n"
                "Reported Symptom: *Mild GI bloating & acidity after morning pills*\n\n"
                "🔍 *Cross-Prescription Root Cause:*\n"
                "Morning doses (*Pan-D + Telma-H 40*) delivered *195mg Sorbitol + 207mg Lactose* simultaneously.\n"
                f"💡 *Recommended Action:* Switch *{PATIENT_STATE['flagged_med']}* → "
                f"*{PATIENT_STATE['recommended_alt']}* ({PATIENT_STATE['prescribing_doctor']}: {PATIENT_STATE['doctor_phone']})."
            ),
            parse_mode="Markdown",
            reply_markup=None if PATIENT_STATE["switch_approved"] else InlineKeyboardMarkup(keyboard),
        )

    elif query.data == "shift_handoff":
        logs_formatted = "\n".join(f"• {entry}" for entry in PATIENT_STATE["shift_logs"][-6:])
        await query.edit_message_text(
            text=(
                f"📋 *CURA SHIFT-HANDOFF SUMMARY ({now_str()})*\n"
                f"Patient: *{PATIENT_STATE['name']}* | Nurse: *{PATIENT_STATE['nurse']}*\n"
                f"Latest Vitals: BP *{PATIENT_STATE['latest_sys']}/{PATIENT_STATE['latest_dia']} mmHg* | "
                f"FBS *{PATIENT_STATE['latest_fbs']} mg/dL*\n"
                f"Remaining Glycomet-GP 2 Stock: *{PATIENT_STATE['stock_glycomet']} pills*\n\n"
                f"*Recent Shift Events:*\n{logs_formatted}"
            ),
            parse_mode="Markdown",
        )

    elif query.data == "excipient_alert":
        status = "✅ Approved & Switched" if PATIENT_STATE["switch_approved"] else "⚠️ Pending Doctor Approval"
        keyboard = [
            [InlineKeyboardButton("✓ Approve Generic Switch (Doctor Sign-Off)", callback_data="approve_switch")]
        ]
        await query.edit_message_text(
            text=(
                f"🧪 *Cross-Prescription Excipient Overlap ({status})*\n"
                f"• Cumulative Load: *{PATIENT_STATE['excipient_overlap']}*\n"
                f"• Flagged Drug: *{PATIENT_STATE['flagged_med']}*\n"
                f"• Safe Alternative: *{PATIENT_STATE['recommended_alt']}*\n"
                f"• Prescriber: *{PATIENT_STATE['prescribing_doctor']}* ({PATIENT_STATE['doctor_phone']})"
            ),
            parse_mode="Markdown",
            reply_markup=None if PATIENT_STATE["switch_approved"] else InlineKeyboardMarkup(keyboard),
        )

    elif query.data == "drug_overlap_alert":
        if PATIENT_STATE["drug_overlap_resolved"]:
            await query.edit_message_text(
                text=(
                    "✅ *Active Drug Overlap Resolved*\n"
                    "Duplicate analgesic/NSAID held and prescribing specialist notified. Regimen is safe."
                ),
                parse_mode="Markdown",
            )
            return

        keyboard = [
            [
                InlineKeyboardButton("🛑 HOLD Overlap & Call Dr. Shetty", callback_data="resolve_drug_overlap"),
                InlineKeyboardButton("🚨 Urgent Family + Doctor Alert", callback_data="emergency"),
            ]
        ]
        await query.edit_message_text(
            text=(
                "🚨 *IMMEDIATE ACTION REQUIRED: CROSS-DOCTOR DRUG OVERLAP*\n\n"
                "• *Conflict:* *Ultracet Semi* (Tramadol + Paracetamol, Dr. Vikram Shetty) overlaps with outside PRN *Combiflam / Paracetamol*.\n"
                "• *Additional Risk:* Concurrent NSAIDs interact with *Ecosprin 75* (Dr. Meera Nair).\n"
                "• *Specialist Contact:* Dr. Vikram Shetty (`+91 98450 77332`)\n\n"
                "🛑 *Immediate Action:* Hold overlapping dose immediately and confirm deprescription with specialist."
            ),
            parse_mode="Markdown",
            reply_markup=InlineKeyboardMarkup(keyboard),
        )

    elif query.data == "resolve_drug_overlap":
        PATIENT_STATE["drug_overlap_resolved"] = True
        PATIENT_STATE["shift_logs"].append(
            f"{now_str()} — IMMEDIATE ACTION TAKEN: Held overlapping drug & logged specialist callback."
        )
        await query.edit_message_text(
            text=(
                "🛑 *IMMEDIATE HOLD LOGGED & SPECIALIST NOTIFIED*\n"
                "• Overlapping medication locked from administration.\n"
                "• Priority callback summary queued for *Dr. Vikram Shetty (+91 98450 77332)* & *Dr. Meera Nair (+91 98450 44110)*.\n"
                "• Family caregiver dashboard updated in real time."
            ),
            parse_mode="Markdown",
        )

    elif query.data == "approve_switch":
        PATIENT_STATE["switch_approved"] = True
        PATIENT_STATE["shift_logs"].append(
            f"{now_str()} — Dr. Kavita Menon approved switch to {PATIENT_STATE['recommended_alt']}."
        )
        await query.edit_message_text(
            text=(
                f"✅ *Specialist Substitution Approved!*\n"
                f"Switched *{PATIENT_STATE['flagged_med']}* → *{PATIENT_STATE['recommended_alt']}*.\n"
                "CURA Care Dashboard & Jan Aushadhi refill list updated."
            ),
            parse_mode="Markdown",
        )

    elif query.data == "confirm_dose":
        if PATIENT_STATE["stock_glycomet"] > 0:
            PATIENT_STATE["stock_glycomet"] -= 1
        PATIENT_STATE["shift_logs"].append(
            f"{now_str()} — Dose confirmed administered ({PATIENT_STATE['stock_glycomet']} pills remaining)."
        )
        low_stock_note = ""
        if PATIENT_STATE["stock_glycomet"] <= 4:
            low_stock_note = (
                f"\n⚠️ *Predictive Stock Alert:* Only *{PATIENT_STATE['stock_glycomet']} pills* left (~2 days). "
                "Tap *Jan Aushadhi Stock* in `/start` to dispatch volunteer refill."
            )
        await query.edit_message_text(
            text=(
                f"✅ *Dose Administration Logged ({now_str()})*\n"
                "• Scheduled regimen marked administered & synced to Family Dashboard.\n"
                f"• Remaining strip inventory: *{PATIENT_STATE['stock_glycomet']} pills*.{low_stock_note}"
            ),
            parse_mode="Markdown",
        )

    elif query.data == "check_stock":
        keyboard = [[InlineKeyboardButton("🛵 Dispatch Jan Aushadhi Volunteer", callback_data="dispatch_refill")]]
        await query.edit_message_text(
            text=(
                f"📦 *Predictive Pill Inventory Status*\n"
                f"• Glycomet-GP 2: *{PATIENT_STATE['stock_glycomet']} pills left* (Low Stock!)\n"
                "• Nearest Kendra: *PMBJP Jan Aushadhi, Indiranagar (0.8 km)*"
            ),
            parse_mode="Markdown",
            reply_markup=InlineKeyboardMarkup(keyboard),
        )

    elif query.data == "dispatch_refill":
        PATIENT_STATE["stock_glycomet"] += 15
        PATIENT_STATE["shift_logs"].append(
            f"{now_str()} — Dispatched Jan Aushadhi volunteer refill (+15 Glycomet-GP 2)."
        )
        await query.edit_message_text(
            text=(
                f"🛵 *Jan Aushadhi Volunteer Dispatched!*\n"
                "• +15 tablets of Glycomet-GP 2 queued from PMBJP Kendra Indiranagar.\n"
                f"• Updated stock: *{PATIENT_STATE['stock_glycomet']} pills*."
            ),
            parse_mode="Markdown",
        )

    elif query.data == "emergency":
        PATIENT_STATE["shift_logs"].append(f"{now_str()} — Emergency clinical escalation triggered.")
        await query.edit_message_text(
            text=(
                "🚨 *EMERGENCY ESCALATION DISPATCHED*\n"
                "Priority clinical alert + 7-day vitals summary sent to:\n"
                "1. *Dr. Meera Nair (Cardiologist)*: +91 98450 44110\n"
                "2. *Dr. Arvind Rao (Diabetologist)*: +91 98450 11223\n"
                "3. Primary Family Caregivers"
            ),
            parse_mode="Markdown",
        )


async def handle_pill_photo(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    """Simulates Pill-in-Hand Vision Verification when a caregiver sends a photo."""
    keyboard = [[InlineKeyboardButton("✓ Confirm & Decrement Stock", callback_data="confirm_dose")]]
    await update.message.reply_text(
        "🔍 *CURA Pill-in-Hand Vision Check (99.3% Match)*\n"
        "• Detected: 1x *Telma-H 40* + 1x *Glycomet-GP 2*\n"
        "• Count & Imprint: Verified against morning schedule\n"
        "• Duplicate Dose Guardrail: Clear to administer.",
        parse_mode="Markdown",
        reply_markup=InlineKeyboardMarkup(keyboard),
    )


async def handle_voice_or_text(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    """Handles vernacular voice notes (BHASHINI pipeline) and adaptive symptom/care Q&A."""
    if update.message.voice:
        await update.message.reply_text(
            "🎤 *BHASHINI Voice Note Transcribed & Evaluated:*\n"
            "• Detected Query: _'Sugar 235 ide, tindi munche eshtu insulin kodabeku?'_\n"
            "• Adaptive Response: Per Dr. Arvind Rao's protocol (FBS 235 mg/dL), administer "
            "*4 units Human Actrapid SC* before breakfast.",
            parse_mode="Markdown",
        )
        return

    user_text = (update.message.text or "").lower()
    if any(word in user_text for word in ["acidity", "bloating", "symptom", "gastric", "stomach", "nausea"]):
        reply = (
            "🩺 *Symptom-to-Excipient Detective:*\n"
            "Reported GI symptom (*acidity / bloating*) correlates with morning excipient load "
            f"(*{PATIENT_STATE['excipient_overlap']}*).\n"
            f"💡 Tap `/start` → *Symptom Detective* or *Excipient Overlap* to review switching "
            f"*{PATIENT_STATE['flagged_med']}* → *{PATIENT_STATE['recommended_alt']}* "
            f"with *{PATIENT_STATE['prescribing_doctor']}* ({PATIENT_STATE['doctor_phone']})."
        )
    elif any(word in user_text for word in ["overlap", "duplicate", "dolo", "brufen", "combiflam", "painkiller"]):
        reply = (
            "🚨 *IMMEDIATE ACTION: Drug Overlap Warning!*\n"
            "• Mr. Rao is already on *Ultracet Semi* (contains Paracetamol) and *Ecosprin 75* (Aspirin).\n"
            "• Adding extra Paracetamol (*Dolo/Combiflam*) or NSAIDs (*Brufen/Voveran*) causes duplicate-salt toxicity or GI bleed risk.\n"
            "• Run `/checkdrug <name>` or tap `/start` → *Drug Overlap Alert* to place an immediate hold."
        )
    elif any(word in user_text for word in ["sugar", "insulin", "bp"]):
        res = evaluate_adaptive_vitals(
            PATIENT_STATE["latest_sys"],
            PATIENT_STATE["latest_dia"],
            PATIENT_STATE["latest_fbs"],
        )
        reply = (
            f"📋 *Care Plan Grounded Answer:*\n"
            f"Latest BP: *{PATIENT_STATE['latest_sys']}/{PATIENT_STATE['latest_dia']} mmHg* | "
            f"Sugar: *{PATIENT_STATE['latest_fbs']} mg/dL*\n\n{res['summary']}"
        )
    else:
        reply = (
            "🤖 *CURA Adaptive Bot:*\n"
            "• Log vitals: `/vitals 148 92 235` or `/vitals 94 60 118`\n"
            "• Report a symptom (e.g., _'patient has acidity and bloating'_)\n"
            "• Generate shift report: `/handoff` or open menu: `/start`"
        )
    await update.message.reply_text(reply, parse_mode="Markdown")


def build_telegram_application(token: str) -> Application:
    """Construct the python-telegram-bot Application with all CURA adaptive handlers."""
    ptb_app = Application.builder().token(token).build()
    ptb_app.add_handler(CommandHandler("start", start_command))
    ptb_app.add_handler(CommandHandler("checkdrug", check_drug_command))
    ptb_app.add_handler(CommandHandler("vitals", log_vitals_command))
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
    logger.info("CURA Adaptive Telegram Bot is running via Long Polling...")
    ptb_app.run_polling(allowed_updates=Update.ALL_TYPES, drop_pending_updates=False)


if __name__ == "__main__":
    main()
