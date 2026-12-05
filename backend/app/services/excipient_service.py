from __future__ import annotations

from difflib import SequenceMatcher
from functools import lru_cache
import json
from pathlib import Path
import re
from typing import Any
from uuid import uuid4

from app.db import CuraStore
from app.services.telegram_service import dispatch_telegram_alert

DATASET_PATH = Path(__file__).resolve().parent.parent / "data" / "indian_excipients.json"
DIABETIC_SUGAR_POLYPHARMACY_LIMIT_MG = 250.0

_FORM_PREFIX_RE = re.compile(r"^(?:rx|tab|tabs|tablet|tablets|cap|caps|capsule|capsules|syp|susp|inj)\b\s*")
_UNIT_SPLIT_RE = re.compile(r"(\d)(mg|mcg|ml|gm|g)\b")
_NON_ALNUM_RE = re.compile(r"[^a-z0-9]+")
_NOISE_TOKENS = {"tab", "tabs", "tablet", "tablets", "cap", "caps", "capsule", "capsules", "ip", "usp", "bp"}


def _normalize_drug_text(text: str) -> str:
    cleaned = text.strip().lower()
    cleaned = _UNIT_SPLIT_RE.sub(r"\1 \2", cleaned)
    cleaned = _NON_ALNUM_RE.sub(" ", cleaned).strip()
    cleaned = _FORM_PREFIX_RE.sub("", cleaned).strip()
    tokens = [tok for tok in cleaned.split() if tok not in _NOISE_TOKENS]
    return " ".join(tokens)


def _whole_phrase_in(needle: str, haystack: str) -> bool:
    if not needle or not haystack:
        return False
    return re.search(rf"(?:^|\s){re.escape(needle)}(?:\s|$)", haystack) is not None


@lru_cache
def load_excipient_catalog() -> list[dict[str, Any]]:
    with DATASET_PATH.open("r", encoding="utf-8") as fh:
        return json.load(fh)


def search_catalog(query: str = "") -> list[dict[str, Any]]:
    catalog = load_excipient_catalog()
    q_raw = query.strip().lower()
    q_norm = _normalize_drug_text(query)
    if not q_raw:
        return catalog
    results: list[dict[str, Any]] = []
    for entry in catalog:
        fields = [
            entry["brand_name"],
            entry["active_salt"],
            entry.get("dosage_form", ""),
            entry.get("strength", ""),
            *entry.get("aliases", []),
        ]
        haystack_raw = " ".join(fields).lower()
        haystack_norm = _normalize_drug_text(haystack_raw)
        if q_raw in haystack_raw or (q_norm and q_norm in haystack_norm):
            results.append(entry)
    return results


def lookup_medication(brand_name: str, active_salt: str | None = None) -> dict[str, Any] | None:
    """Resolve an Indian brand name or active salt against indian_excipients.json.

    Supports case-insensitive exact match, normalized/partial phrase match, active-salt fallback,
    and bounded fuzzy matching for noisy OCR transcriptions.
    """
    catalog = load_excipient_catalog()
    b_norm = _normalize_drug_text(brand_name or "")
    s_norm = _normalize_drug_text(active_salt or "")
    prefers_jan_aushadhi = "jan aushadhi" in b_norm or "pmbjp" in b_norm or "jan aushadhi" in s_norm

    def _preference_bonus(entry: dict[str, Any]) -> float:
        if prefers_jan_aushadhi:
            return 0.05 if entry.get("is_jan_aushadhi") else 0.0
        return 0.0 if entry.get("is_jan_aushadhi") else 0.02

    # 1. Exact normalized match on brand_name or aliases
    if b_norm:
        for entry in catalog:
            candidates = [_normalize_drug_text(entry["brand_name"])] + [
                _normalize_drug_text(alias) for alias in entry.get("aliases", [])
            ]
            if b_norm in candidates:
                return entry

    # 2. Whole-phrase / partial match on brand_name and aliases (longest specific match wins)
    if b_norm and len(b_norm) >= 3:
        best_partial: tuple[float, dict[str, Any]] | None = None
        b_tokens = set(b_norm.split())
        for entry in catalog:
            candidates = [_normalize_drug_text(entry["brand_name"])] + [
                _normalize_drug_text(alias) for alias in entry.get("aliases", [])
            ]
            for cand in candidates:
                if not cand or len(cand) < 3:
                    continue
                if _whole_phrase_in(cand, b_norm) or _whole_phrase_in(b_norm, cand):
                    c_tokens = set(cand.split())
                    overlap = len(b_tokens & c_tokens)
                    jaccard = overlap / max(1, len(b_tokens | c_tokens))
                    score = len(cand) * 0.1 + jaccard + _preference_bonus(entry)
                    if best_partial is None or score > best_partial[0]:
                        best_partial = (score, entry)
        if best_partial is not None:
            return best_partial[1]

    # 3. Active salt match (checking explicit active_salt OR salt passed inside brand_name)
    salt_queries = [q for q in (s_norm, b_norm) if q and len(q) >= 4]
    for sq in salt_queries:
        best_salt: tuple[float, dict[str, Any]] | None = None
        sq_tokens = set(sq.split())
        for entry in catalog:
            entry_salt = _normalize_drug_text(entry["active_salt"])
            salt_parts = [_normalize_drug_text(p) for p in entry["active_salt"].split("+")]
            matched_len = 0
            if sq == entry_salt or _whole_phrase_in(sq, entry_salt) or _whole_phrase_in(entry_salt, sq):
                matched_len = max(len(sq), len(entry_salt))
            elif any(part and len(part) >= 4 and (_whole_phrase_in(part, sq) or _whole_phrase_in(sq, part)) for part in salt_parts):
                matched_len = len(sq)
            if matched_len > 0:
                form_norm = _normalize_drug_text(entry.get("dosage_form", ""))
                strength_norm = _normalize_drug_text(entry.get("strength", ""))
                extra_bonus = 0.0
                if form_norm and (sq_tokens & set(form_norm.split())):
                    extra_bonus += 0.5
                if strength_norm and (sq_tokens & set(strength_norm.split())):
                    extra_bonus += 0.4
                # Prefer single-salt formulations when user supplies a single salt
                if "+" not in sq and "+" in entry["active_salt"]:
                    extra_bonus -= 0.15
                score = matched_len * 0.05 + extra_bonus + _preference_bonus(entry)
                if best_salt is None or score > best_salt[0]:
                    best_salt = (score, entry)
        if best_salt is not None:
            return best_salt[1]

    # 4. Bounded fuzzy matching for noisy OCR brand/salt transcriptions
    if b_norm and len(b_norm) >= 4:
        b_root = b_norm.split()[0]
        best_fuzzy: tuple[float, dict[str, Any]] | None = None
        for entry in catalog:
            candidates = [_normalize_drug_text(entry["brand_name"])] + [
                _normalize_drug_text(alias) for alias in entry.get("aliases", [])
            ] + [_normalize_drug_text(entry["active_salt"])]
            for cand in candidates:
                if not cand or len(cand) < 4:
                    continue
                full_ratio = SequenceMatcher(None, b_norm, cand).ratio()
                cand_root = cand.split()[0]
                root_ratio = (
                    SequenceMatcher(None, b_root, cand_root).ratio()
                    if len(b_root) >= 4 and len(cand_root) >= 4
                    else 0.0
                )
                ratio = max(full_ratio, root_ratio * 0.96)
                if ratio >= 0.78:
                    score = ratio + _preference_bonus(entry)
                    if best_fuzzy is None or score > best_fuzzy[0]:
                        best_fuzzy = (score, entry)
        if best_fuzzy is not None:
            return best_fuzzy[1]

    return None


def compute_polypharmacy_load(
    prescriptions: list[dict[str, Any]],
    daily_sodium_limit_mg: float,
) -> dict[str, Any]:
    total_sodium = 0.0
    total_sugar = 0.0
    dyes: set[str] = set()
    allergens: set[str] = set()

    for rx in prescriptions:
        doses = max(1, int(rx.get("doses_per_day", 1)))
        for exc in rx.get("excipients", []):
            cat = exc.get("category", "")
            mg = float(exc.get("mg_per_unit", 0.0)) * doses
            tags = {t.lower() for t in exc.get("risk_tags", [])}
            if cat == "sodium" or "hypertension_sodium" in tags:
                total_sodium += mg
            if cat == "sugar" or "diabetes_hidden_sugar" in tags:
                total_sugar += mg
            if cat == "dye":
                dyes.add(exc["name"])
            if cat == "allergen":
                allergens.add(exc["name"])

    total_sodium = round(total_sodium, 2)
    total_sugar = round(total_sugar, 2)
    return {
        "total_active_medications": len(prescriptions),
        "daily_excipient_sodium_mg": total_sodium,
        "daily_sodium_limit_mg": round(float(daily_sodium_limit_mg), 2),
        "sodium_limit_exceeded": total_sodium > float(daily_sodium_limit_mg),
        "daily_excipient_sugar_mg": total_sugar,
        "flagged_dyes": sorted(dyes),
        "flagged_allergens": sorted(allergens),
    }


def _evaluate_medication_excipient_conflicts(
    patient: dict[str, Any],
    *,
    prescription_id: str | None,
    brand_name: str,
    doses_per_day: int,
    excipients: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    patient_id = patient["id"]
    allergies = [a.lower().strip() for a in patient.get("allergies", [])]
    conditions = {c.lower().strip() for c in patient.get("chronic_conditions", [])}
    conflicts: list[dict[str, Any]] = []

    for exc in excipients:
        exc_name = exc["name"]
        exc_lower = exc_name.lower()
        exc_cat = exc.get("category", "")
        exc_tags = [t.lower() for t in exc.get("risk_tags", [])]
        daily_mg = round(float(exc.get("mg_per_unit", 0)) * doses_per_day, 2)

        for allergy in allergies:
            if allergy and (allergy in exc_lower or any(allergy in t for t in exc_tags)):
                conflicts.append(
                    {
                        "patient_id": patient_id,
                        "prescription_id": prescription_id,
                        "severity": "critical",
                        "conflict_type": "allergy",
                        "excipient_name": exc_name,
                        "brand_name": brand_name,
                        "details": f"Matches patient documented allergy: {allergy}.",
                        "escalated_to_doctor": True,
                        "resolved": False,
                    }
                )

        if "diabetes_t2" in conditions and (exc_cat == "sugar" or "diabetes_hidden_sugar" in exc_tags):
            if daily_mg >= 50.0:
                conflicts.append(
                    {
                        "patient_id": patient_id,
                        "prescription_id": prescription_id,
                        "severity": "warning",
                        "conflict_type": "chronic_condition",
                        "excipient_name": exc_name,
                        "brand_name": brand_name,
                        "details": f"Hidden sugar excipient ({exc.get('mg_per_unit', 0)} mg/dose, {daily_mg} mg/day) flagged for Type 2 Diabetes.",
                        "escalated_to_doctor": True,
                        "resolved": False,
                    }
                )

        if "hypertension" in conditions and (exc_cat == "sodium" or "hypertension_sodium" in exc_tags):
            if daily_mg >= 15.0:
                conflicts.append(
                    {
                        "patient_id": patient_id,
                        "prescription_id": prescription_id,
                        "severity": "warning",
                        "conflict_type": "chronic_condition",
                        "excipient_name": exc_name,
                        "brand_name": brand_name,
                        "details": f"Sodium-bearing excipient ({exc.get('mg_per_unit', 0)} mg/dose, {daily_mg} mg/day) flagged for Hypertension.",
                        "escalated_to_doctor": True,
                        "resolved": False,
                    }
                )

    return conflicts


def _evaluate_polypharmacy_conflicts(
    patient: dict[str, Any],
    poly_load: dict[str, Any],
    *,
    primary_brand: str,
    primary_prescription_id: str | None,
) -> list[dict[str, Any]]:
    patient_id = patient["id"]
    conditions = {c.lower().strip() for c in patient.get("chronic_conditions", [])}
    conflicts: list[dict[str, Any]] = []

    if poly_load["sodium_limit_exceeded"] and "hypertension" in conditions:
        conflicts.append(
            {
                "patient_id": patient_id,
                "prescription_id": primary_prescription_id,
                "severity": "critical"
                if poly_load["daily_excipient_sodium_mg"] >= poly_load["daily_sodium_limit_mg"] * 1.3
                else "warning",
                "conflict_type": "polypharmacy_load",
                "excipient_name": "Cumulative Excipient Sodium",
                "brand_name": primary_brand,
                "details": (
                    f"Cumulative daily excipient sodium ({poly_load['daily_excipient_sodium_mg']} mg) "
                    f"exceeds patient limit ({poly_load['daily_sodium_limit_mg']} mg) across "
                    f"{poly_load['total_active_medications']} active medications."
                ),
                "escalated_to_doctor": True,
                "resolved": False,
            }
        )

    if "diabetes_t2" in conditions and poly_load["daily_excipient_sugar_mg"] > DIABETIC_SUGAR_POLYPHARMACY_LIMIT_MG:
        conflicts.append(
            {
                "patient_id": patient_id,
                "prescription_id": primary_prescription_id,
                "severity": "warning",
                "conflict_type": "polypharmacy_load",
                "excipient_name": "Cumulative Excipient Sugars",
                "brand_name": primary_brand,
                "details": (
                    f"Cumulative daily hidden excipient sugars ({poly_load['daily_excipient_sugar_mg']} mg) "
                    f"exceed {DIABETIC_SUGAR_POLYPHARMACY_LIMIT_MG} mg diabetic threshold."
                ),
                "escalated_to_doctor": True,
                "resolved": False,
            }
        )

    return conflicts


def recalculate_regimen_alerts(
    store: CuraStore,
    patient: dict[str, Any],
    active_prescriptions: list[dict[str, Any]],
) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    """Recompute cumulative polypharmacy load and active conflict alerts for the current regimen."""
    patient_id = patient["id"]

    # Resolve previous active alerts in one batch so both in-memory and Supabase stores stay fast and consistent
    store.update_many("excipient_alerts", {"patient_id": patient_id, "resolved": False}, {"resolved": True})

    recalculated_payloads: list[dict[str, Any]] = []
    seen_nti_salts: dict[str, list[dict[str, Any]]] = {}

    for rx in active_prescriptions:
        doses_per_day = max(1, int(rx.get("doses_per_day", 1)))
        recalculated_payloads.extend(
            _evaluate_medication_excipient_conflicts(
                patient,
                prescription_id=rx.get("id"),
                brand_name=rx["brand_name"],
                doses_per_day=doses_per_day,
                excipients=rx.get("excipients", []),
            )
        )
        if rx.get("is_nti_drug"):
            salt_key = rx.get("active_salt", "").lower()
            seen_nti_salts.setdefault(salt_key, []).append(rx)

    for _salt_key, nti_group in seen_nti_salts.items():
        distinct_brands: list[dict[str, Any]] = []
        seen_names: set[str] = set()
        for rx in nti_group:
            b_low = rx.get("brand_name", "").lower()
            if b_low not in seen_names:
                seen_names.add(b_low)
                distinct_brands.append(rx)
        if len(distinct_brands) > 1:
            newest = distinct_brands[0]
            other = distinct_brands[1]
            primary_exc = newest["excipients"][0]["name"] if newest.get("excipients") else "Excipient Matrix"
            recalculated_payloads.append(
                {
                    "patient_id": patient_id,
                    "prescription_id": newest.get("id"),
                    "severity": "warning",
                    "conflict_type": "nti_excipient_shift",
                    "excipient_name": primary_exc,
                    "brand_name": newest["brand_name"],
                    "details": (
                        f"Narrow Therapeutic Index (NTI) formulation differs from active "
                        f"{other['brand_name']}; doctor review and TSH monitoring required."
                    ),
                    "escalated_to_doctor": True,
                    "resolved": False,
                }
            )

    poly_load = compute_polypharmacy_load(active_prescriptions, float(patient.get("daily_sodium_limit_mg", 50.0)))
    if active_prescriptions:
        recalculated_payloads.extend(
            _evaluate_polypharmacy_conflicts(
                patient,
                poly_load,
                primary_brand=active_prescriptions[0]["brand_name"],
                primary_prescription_id=active_prescriptions[0].get("id"),
            )
        )

    persisted_alerts = store.insert_many("excipient_alerts", recalculated_payloads)
    return poly_load, persisted_alerts


def remove_medication_from_regimen(
    store: CuraStore,
    patient: dict[str, Any],
    prescription_id: str,
) -> dict[str, Any] | None:
    """Deactivate one active prescription and immediately recalculate load and excipient conflicts."""
    patient_id = patient["id"]
    target = store.get_one(
        "prescriptions",
        {"id": prescription_id, "patient_id": patient_id, "active": True},
    )
    if not target:
        return None

    store.update(
        "prescriptions",
        {"id": prescription_id, "patient_id": patient_id, "active": True},
        {"active": False},
    )

    remaining_rx = store.select(
        "prescriptions",
        filters={"patient_id": patient_id, "active": True},
        order_by="created_at",
        desc=True,
    )
    poly_load, recalculated_alerts = recalculate_regimen_alerts(store, patient, remaining_rx)

    return {
        "patient_id": patient_id,
        "removed_prescription_id": prescription_id,
        "removed_brand_name": target["brand_name"],
        "allergies": patient.get("allergies", []),
        "chronic_conditions": patient.get("chronic_conditions", []),
        "active_prescriptions": remaining_rx,
        "polypharmacy_load": poly_load,
        "unresolved_alerts": recalculated_alerts,
    }


async def analyze_medications_for_patient(
    store: CuraStore,
    patient: dict[str, Any],
    items: list[dict[str, Any]],
    *,
    actor_role: str,
    extraction_source: str,
    ocr_used: bool,
    ocr_mock_fallback_used: bool = False,
    save_to_regimen: bool = True,
) -> dict[str, Any]:
    """Deterministic excipient extraction, allergy/condition/NTI/polypharmacy cross-check, and doctor escalation.

    Clinical safety rule: NEVER recommends or swaps prescription drugs autonomously.
    """
    patient_id = patient["id"]
    existing_rx = store.select("prescriptions", filters={"patient_id": patient_id, "active": True})

    analyzed_meds: list[dict[str, Any]] = []
    new_conflicts: list[dict[str, Any]] = []
    working_regimen = list(existing_rx)

    def _record_or_preview_alert(payload: dict[str, Any]) -> dict[str, Any]:
        if save_to_regimen:
            return store.insert("excipient_alerts", payload)
        return {**payload, "id": str(uuid4()), "escalated_to_doctor": False}

    for raw in items:
        brand_input = raw["brand_name"].strip()
        doses_per_day = max(1, int(raw.get("doses_per_day", 1)))
        match = lookup_medication(brand_input, raw.get("active_salt"))

        if match:
            brand_name = match["brand_name"]
            active_salt = match["active_salt"]
            strength = raw.get("strength") or match["strength"]
            is_jan_aushadhi = bool(match["is_jan_aushadhi"])
            is_nti_drug = bool(match["is_nti_drug"])
            excipients = match["excipients"]
            matched = True
        else:
            brand_name = brand_input
            active_salt = raw.get("active_salt") or "Unknown Active Salt"
            strength = raw.get("strength") or "Unspecified"
            is_jan_aushadhi = "jan aushadhi" in brand_name.lower() or "pmbjp" in brand_name.lower()
            is_nti_drug = "levothyroxine" in active_salt.lower()
            excipients = []
            matched = False

        saved_rx_id: str | None = None
        rx_payload = {
            "patient_id": patient_id,
            "brand_name": brand_name,
            "active_salt": active_salt,
            "strength": strength,
            "doses_per_day": doses_per_day,
            "is_jan_aushadhi": is_jan_aushadhi,
            "is_nti_drug": is_nti_drug,
            "source": extraction_source,
            "excipients": excipients,
            "active": True,
        }
        if save_to_regimen:
            inserted_rx = store.insert("prescriptions", rx_payload)
            saved_rx_id = inserted_rx["id"]
            working_regimen.append(inserted_rx)
        else:
            working_regimen.append(rx_payload)

        analyzed_meds.append(
            {
                "prescription_id": saved_rx_id,
                "brand_name": brand_name,
                "active_salt": active_salt,
                "strength": strength,
                "doses_per_day": doses_per_day,
                "is_jan_aushadhi": is_jan_aushadhi,
                "is_nti_drug": is_nti_drug,
                "matched_in_dataset": matched,
                "excipients": excipients,
            }
        )

        # 1. Allergy & Chronic Condition checks per excipient
        for payload in _evaluate_medication_excipient_conflicts(
            patient,
            prescription_id=saved_rx_id,
            brand_name=brand_name,
            doses_per_day=doses_per_day,
            excipients=excipients,
        ):
            new_conflicts.append(_record_or_preview_alert(payload))

        # 2. NTI Formulation / Excipient Shift Check (e.g., Levothyroxine brand/generic change)
        if is_nti_drug:
            same_salt_other_brands = [
                rx["brand_name"]
                for rx in existing_rx
                if rx.get("active_salt", "").lower() == active_salt.lower()
                and rx.get("brand_name", "").lower() != brand_name.lower()
            ]
            if same_salt_other_brands:
                primary_exc = excipients[0]["name"] if excipients else "Excipient Matrix"
                alert = _record_or_preview_alert(
                    {
                        "patient_id": patient_id,
                        "prescription_id": saved_rx_id,
                        "severity": "warning",
                        "conflict_type": "nti_excipient_shift",
                        "excipient_name": primary_exc,
                        "brand_name": brand_name,
                        "details": (
                            f"Narrow Therapeutic Index (NTI) formulation differs from active "
                            f"{same_salt_other_brands[0]}; doctor review and TSH monitoring required."
                        ),
                        "escalated_to_doctor": True,
                        "resolved": False,
                    },
                )
                new_conflicts.append(alert)

    # 3. Cumulative Polypharmacy Load Check
    poly_load = compute_polypharmacy_load(working_regimen, float(patient.get("daily_sodium_limit_mg", 50.0)))
    primary_brand = analyzed_meds[0]["brand_name"] if analyzed_meds else "Regimen"
    primary_rx_id = analyzed_meds[0]["prescription_id"] if analyzed_meds else None
    for payload in _evaluate_polypharmacy_conflicts(
        patient,
        poly_load,
        primary_brand=primary_brand,
        primary_prescription_id=primary_rx_id,
    ):
        new_conflicts.append(_record_or_preview_alert(payload))

    # 4. Immediate Telegram Escalation to Supervising Doctor (skipped in advisory preview mode)
    telegram_msg_id: str | None = None
    doctor_escalation_sent = False
    if not save_to_regimen:
        if new_conflicts:
            notice = (
                f"Advisory check only — NOT added to your schedule. Found {len(new_conflicts)} ingredient "
                f"consideration(s); consult {patient['doctor_name']} before taking any of these medicines."
            )
        else:
            notice = (
                f"Advisory check only — NOT added to your schedule. No documented allergy or condition "
                f"conflicts found; consult {patient['doctor_name']} once before actually using them."
            )
    elif new_conflicts:
        lines = [
            "[CURA EXCIPIENT ESCALATION]",
            f"Patient: {patient['full_name']} ({patient['age']}, {patient['city']})",
            f"Checked By: {actor_role.title()} ({extraction_source.upper()})",
            f"Medications Analyzed: {', '.join(m['brand_name'] for m in analyzed_meds)}",
            "Conflicts Flagged:",
        ]
        for c in new_conflicts[:6]:
            lines.append(f"- [{c['severity'].upper()} / {c['conflict_type']}] {c['excipient_name']} ({c['brand_name']}): {c['details']}")
        lines.append(
            f"Polypharmacy Load: Sodium {poly_load['daily_excipient_sodium_mg']}/{poly_load['daily_sodium_limit_mg']} mg | "
            f"Sugars {poly_load['daily_excipient_sugar_mg']} mg"
        )
        lines.append("Action Required: Supervising physician review requested. CURA has NOT recommended or swapped any drug.")

        tg_record = await dispatch_telegram_alert(
            store,
            patient_id=patient_id,
            recipient_role="doctor",
            recipient_name=patient["doctor_name"],
            chat_id=patient["doctor_telegram_chat_id"],
            alert_type="excipient_conflict",
            message_text="\n".join(lines),
        )
        telegram_msg_id = tg_record["id"]
        doctor_escalation_sent = True

        highest_sev = "critical" if any(c["severity"] == "critical" for c in new_conflicts) else "warning"
        store.insert(
            "care_events",
            {
                "patient_id": patient_id,
                "event_type": "excipient_alert",
                "actor_role": actor_role,
                "title": f"Excipient Conflict Escalated ({len(new_conflicts)} flag{'s' if len(new_conflicts) != 1 else ''})",
                "summary": f"{new_conflicts[0]['excipient_name']} in {new_conflicts[0]['brand_name']}. Escalated to {patient['doctor_name']}.",
                "severity": highest_sev,
                "metadata": {"telegram_message_id": telegram_msg_id, "conflict_count": len(new_conflicts)},
            },
        )

        notice = (
            f"Do not alter or substitute medications independently. "
            f"Conflict details have been escalated to {patient['doctor_name']} via Telegram."
        )
    else:
        notice = "No excipient conflicts detected against documented allergies or chronic conditions. Follow supervising doctor instructions."

    return {
        "patient_id": patient_id,
        "extraction_source": extraction_source,
        "ocr_used": ocr_used,
        "ocr_mock_fallback_used": ocr_mock_fallback_used,
        "analyzed_medications": analyzed_meds,
        "conflicts": new_conflicts,
        "polypharmacy_load": poly_load,
        "doctor_escalation_sent": doctor_escalation_sent,
        "telegram_message_id": telegram_msg_id,
        "autonomous_swap_recommended": False,
        "clinical_notice": notice,
    }
