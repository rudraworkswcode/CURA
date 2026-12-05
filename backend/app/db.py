from __future__ import annotations

from copy import deepcopy
from datetime import datetime, timedelta, timezone
from typing import Any
from uuid import uuid4

from app.config import get_settings


def _now_iso(offset_days: int = 0) -> str:
    return (datetime.now(timezone.utc) + timedelta(days=offset_days)).isoformat()


DEFAULT_SLIDING_SCALE_JSON: dict[str, Any] = {
    "danger_thresholds": {
        "max_systolic_bp": 180,
        "min_systolic_bp": 90,
        "max_diastolic_bp": 120,
        "min_fasting_glucose": 70,
        "max_fasting_glucose": 300,
        "min_spo2_percent": 92,
    },
    "glucose_bands": [
        {
            "label": "GLUCOSE_NORMAL_MAINTENANCE",
            "min_mg_dl": 71,
            "max_mg_dl": 140,
            "status": "normal",
            "instruction": "Continue baseline Metformin 500 mg SR per doctor schedule.",
        },
        {
            "label": "GLUCOSE_MODERATE_ELEVATION",
            "min_mg_dl": 141,
            "max_mg_dl": 200,
            "status": "adjust_per_scale",
            "instruction": "Continue scheduled Metformin 500 mg SR; enforce low-GI breakfast and recheck post-prandial glucose in 2 hours per Dr. pre-approved plan.",
        },
        {
            "label": "GLUCOSE_HIGH_SCALE_ALERT",
            "min_mg_dl": 201,
            "max_mg_dl": 299,
            "status": "adjust_per_scale",
            "instruction": "Administer doctor-pre-approved evening corrective hydration & meal protocol; notify doctor if next reading remains >200 mg/dL.",
        },
    ],
    "bp_bands": [
        {
            "label": "BP_CONTROLLED",
            "max_systolic": 139,
            "max_diastolic": 89,
            "status": "normal",
            "instruction": "Continue baseline Telmisartan 40 mg morning dose.",
        },
        {
            "label": "BP_ELEVATED_WATCH",
            "max_systolic": 179,
            "max_diastolic": 119,
            "status": "adjust_per_scale",
            "instruction": "Administer scheduled Telmisartan 40 mg, rest seated 15 minutes, and recheck BP in 1 hour per Dr. pre-approved plan.",
        },
    ],
}


def _build_seed_tables() -> dict[str, list[dict[str, Any]]]:
    p1 = "11111111-1111-1111-1111-111111111111"
    p2 = "22222222-2222-2222-2222-222222222222"

    ramesh_vitals_seed = [
        (-11, "caregiver", "Priya Kulkarni", 128, 80, 118, 98, 14, "normal", "BP_CONTROLLED / GLUCOSE_NORMAL_MAINTENANCE"),
        (-10, "nurse", "Nurse Kavita Rao", 130, 82, 121, 98, 13, "normal", "BP_CONTROLLED / GLUCOSE_NORMAL_MAINTENANCE"),
        (-9, "caregiver", "Priya Kulkarni", 129, 81, 120, 97, 12, "normal", "BP_CONTROLLED / GLUCOSE_NORMAL_MAINTENANCE"),
        (-8, "nurse", "Nurse Kavita Rao", 131, 82, 124, 98, 11, "normal", "BP_CONTROLLED / GLUCOSE_NORMAL_MAINTENANCE"),
        (-7, "caregiver", "Priya Kulkarni", 133, 84, 126, 97, 10, "normal", "BP_CONTROLLED / GLUCOSE_NORMAL_MAINTENANCE"),
        (-6, "nurse", "Nurse Kavita Rao", 135, 85, 131, 97, 9, "normal", "BP_CONTROLLED / GLUCOSE_NORMAL_MAINTENANCE"),
        (-5, "caregiver", "Priya Kulkarni", 138, 86, 136, 97, 8, "normal", "BP_CONTROLLED / GLUCOSE_NORMAL_MAINTENANCE"),
        (-4, "nurse", "Nurse Kavita Rao", 141, 88, 143, 97, 7, "adjust_per_scale", "BP_ELEVATED_WATCH / GLUCOSE_MODERATE_ELEVATION"),
        (-3, "caregiver", "Priya Kulkarni", 145, 89, 150, 96, 6, "adjust_per_scale", "BP_ELEVATED_WATCH / GLUCOSE_MODERATE_ELEVATION"),
        (-2, "nurse", "Nurse Kavita Rao", 150, 91, 159, 96, 5, "adjust_per_scale", "BP_ELEVATED_WATCH / GLUCOSE_MODERATE_ELEVATION"),
        (-1, "caregiver", "Priya Kulkarni", 154, 92, 168, 96, 4, "adjust_per_scale", "BP_ELEVATED_WATCH / GLUCOSE_MODERATE_ELEVATION"),
        (0, "nurse", "Nurse Kavita Rao", 158, 94, 176, 97, 3, "adjust_per_scale", "BP_ELEVATED_WATCH / GLUCOSE_MODERATE_ELEVATION"),
    ]
    meenakshi_vitals_seed = [
        (-9, 126, 79, 110, 98, 15),
        (-8, 124, 78, 108, 98, 14),
        (-7, 128, 80, 112, 99, 13),
        (-6, 125, 78, 111, 98, 12),
        (-5, 127, 79, 114, 98, 11),
        (-4, 126, 80, 109, 98, 10),
        (-3, 125, 79, 110, 99, 9),
        (-2, 126, 78, 112, 98, 8),
        (-1, 124, 78, 109, 98, 7),
        (0, 125, 79, 110, 98, 6),
    ]

    vitals_logs: list[dict[str, Any]] = []
    for idx, (day_off, role, name, sys_bp, dia_bp, glu, spo2, stock, status, label) in enumerate(ramesh_vitals_seed, start=1):
        vitals_logs.append(
            {
                "id": f"444400{idx:02d}-1111-1111-1111-111111111111",
                "patient_id": p1,
                "logged_by_role": role,
                "logged_by_name": name,
                "systolic_bp": sys_bp,
                "diastolic_bp": dia_bp,
                "fasting_glucose_mg_dl": glu,
                "spo2_percent": spo2,
                "med_stock_days_remaining": stock,
                "evaluation_status": status,
                "matched_rule_label": label,
                "dosage_instruction": "Continue scheduled doses per doctor pre-approved sliding scale.",
                "notes": None,
                "recorded_at": _now_iso(day_off),
            }
        )
    for idx, (day_off, sys_bp, dia_bp, glu, spo2, stock) in enumerate(meenakshi_vitals_seed, start=1):
        vitals_logs.append(
            {
                "id": f"444410{idx:02d}-2222-2222-2222-222222222222",
                "patient_id": p2,
                "logged_by_role": "caregiver",
                "logged_by_name": "Arvind Iyer",
                "systolic_bp": sys_bp,
                "diastolic_bp": dia_bp,
                "fasting_glucose_mg_dl": glu,
                "spo2_percent": spo2,
                "med_stock_days_remaining": stock,
                "evaluation_status": "normal",
                "matched_rule_label": "BP_CONTROLLED / GLUCOSE_NORMAL_MAINTENANCE",
                "dosage_instruction": "Continue baseline doses per doctor schedule.",
                "notes": None,
                "recorded_at": _now_iso(day_off),
            }
        )

    return {
        "patients": [
            {
                "id": p1,
                "full_name": "Ramesh Kulkarni",
                "age": 72,
                "city": "Pune",
                "pincode": "411004",
                "latitude": 18.5204,
                "longitude": 73.8567,
                "chronic_conditions": ["diabetes_t2", "hypertension", "hypothyroidism"],
                "allergies": ["tartrazine", "lactose"],
                "nurse_assisted_mode": True,
                "dosage_locked": False,
                "dosage_lock_reason": None,
                "dosage_locked_at": None,
                "doctor_name": "Dr. Ananya Deshmukh",
                "doctor_telegram_chat_id": "SYNTH_DOC_001",
                "caregiver_name": "Priya Kulkarni",
                "caregiver_telegram_chat_id": "SYNTH_CG_001",
                "daily_sodium_limit_mg": 50.0,
                "created_at": _now_iso(-15),
            },
            {
                "id": p2,
                "full_name": "Meenakshi Iyer",
                "age": 68,
                "city": "Bengaluru",
                "pincode": "560011",
                "latitude": 12.9279,
                "longitude": 77.5833,
                "chronic_conditions": ["diabetes_t2", "hypertension"],
                "allergies": ["sulfites"],
                "nurse_assisted_mode": False,
                "dosage_locked": False,
                "dosage_lock_reason": None,
                "dosage_locked_at": None,
                "doctor_name": "Dr. Karthik Subramanian",
                "doctor_telegram_chat_id": "SYNTH_DOC_002",
                "caregiver_name": "Arvind Iyer",
                "caregiver_telegram_chat_id": "SYNTH_CG_002",
                "daily_sodium_limit_mg": 50.0,
                "created_at": _now_iso(-15),
            },
        ],
        "prescriptions": [
            {
                "id": "33331111-1111-1111-1111-111111111111",
                "patient_id": p1,
                "brand_name": "Telma 40",
                "active_salt": "Telmisartan",
                "strength": "40 mg",
                "doses_per_day": 1,
                "is_jan_aushadhi": False,
                "is_nti_drug": False,
                "source": "seed",
                "excipients": [
                    {"name": "Sodium Hydroxide", "category": "sodium", "mg_per_unit": 18.5, "risk_tags": ["hypertension_sodium"]},
                    {"name": "Sorbitol", "category": "sugar", "mg_per_unit": 168.6, "risk_tags": ["diabetes_hidden_sugar"]},
                    {"name": "Povidone K25", "category": "binder", "mg_per_unit": 12.0, "risk_tags": []},
                    {"name": "Meglumine", "category": "binder", "mg_per_unit": 12.0, "risk_tags": []},
                    {"name": "Magnesium Stearate", "category": "binder", "mg_per_unit": 4.0, "risk_tags": []},
                ],
                "active": True,
                "created_at": _now_iso(-14),
            },
            {
                "id": "33332222-2222-2222-2222-222222222222",
                "patient_id": p1,
                "brand_name": "Glycomet 500 SR",
                "active_salt": "Metformin Hydrochloride",
                "strength": "500 mg SR",
                "doses_per_day": 2,
                "is_jan_aushadhi": False,
                "is_nti_drug": False,
                "source": "seed",
                "excipients": [
                    {"name": "Hypromellose (HPMC SR Polymer)", "category": "binder", "mg_per_unit": 110.0, "risk_tags": ["sr_release_polymer"]},
                    {"name": "Sodium Carboxymethylcellulose", "category": "sodium", "mg_per_unit": 14.0, "risk_tags": ["hypertension_sodium"]},
                    {"name": "Magnesium Stearate", "category": "binder", "mg_per_unit": 5.0, "risk_tags": []},
                ],
                "active": True,
                "created_at": _now_iso(-14),
            },
            {
                "id": "33333333-3333-3333-3333-333333333333",
                "patient_id": p1,
                "brand_name": "Thyronorm 50mcg",
                "active_salt": "Levothyroxine Sodium",
                "strength": "50 mcg",
                "doses_per_day": 1,
                "is_jan_aushadhi": False,
                "is_nti_drug": True,
                "source": "seed",
                "excipients": [
                    {"name": "Microcrystalline Cellulose", "category": "binder", "mg_per_unit": 60.0, "risk_tags": []},
                    {"name": "Mannitol", "category": "sugar", "mg_per_unit": 20.0, "risk_tags": ["diabetes_hidden_sugar"]},
                    {"name": "Croscarmellose Sodium", "category": "sodium", "mg_per_unit": 6.0, "risk_tags": ["hypertension_sodium"]},
                ],
                "active": True,
                "created_at": _now_iso(-14),
            },
            {
                "id": "33334444-4444-4444-4444-444444444444",
                "patient_id": p2,
                "brand_name": "Telma 40",
                "active_salt": "Telmisartan",
                "strength": "40 mg",
                "doses_per_day": 1,
                "is_jan_aushadhi": False,
                "is_nti_drug": False,
                "source": "seed",
                "excipients": [
                    {"name": "Sodium Hydroxide", "category": "sodium", "mg_per_unit": 18.5, "risk_tags": ["hypertension_sodium"]},
                    {"name": "Sorbitol", "category": "sugar", "mg_per_unit": 168.6, "risk_tags": ["diabetes_hidden_sugar"]},
                    {"name": "Povidone K25", "category": "binder", "mg_per_unit": 12.0, "risk_tags": []},
                ],
                "active": True,
                "created_at": _now_iso(-14),
            },
            {
                "id": "33335555-5555-5555-5555-555555555555",
                "patient_id": p2,
                "brand_name": "Glycomet 500 SR",
                "active_salt": "Metformin Hydrochloride",
                "strength": "500 mg SR",
                "doses_per_day": 1,
                "is_jan_aushadhi": False,
                "is_nti_drug": False,
                "source": "seed",
                "excipients": [
                    {"name": "Hypromellose (HPMC SR Polymer)", "category": "binder", "mg_per_unit": 110.0, "risk_tags": ["sr_release_polymer"]},
                    {"name": "Sodium Carboxymethylcellulose", "category": "sodium", "mg_per_unit": 14.0, "risk_tags": ["hypertension_sodium"]},
                ],
                "active": True,
                "created_at": _now_iso(-14),
            },
        ],
        "excipient_alerts": [],
        "sliding_scale_rules": [
            {
                "id": "88881111-1111-1111-1111-111111111111",
                "patient_id": p1,
                "approved_by_doctor": "Dr. Ananya Deshmukh",
                "approved_at": _now_iso(-14),
                "rules_json": deepcopy(DEFAULT_SLIDING_SCALE_JSON),
            },
            {
                "id": "88882222-2222-2222-2222-222222222222",
                "patient_id": p2,
                "approved_by_doctor": "Dr. Karthik Subramanian",
                "approved_at": _now_iso(-14),
                "rules_json": deepcopy(DEFAULT_SLIDING_SCALE_JSON),
            },
        ],
        "vitals_logs": vitals_logs,
        "care_events": [
            {
                "id": "77770001-1111-1111-1111-111111111111",
                "patient_id": p1,
                "event_type": "shift_handoff",
                "actor_role": "nurse",
                "title": "Morning Shift Handoff Logged",
                "summary": "Nurse Kavita Rao logged morning doses and flagged 3-day remaining stock.",
                "severity": "info",
                "metadata": {},
                "created_at": _now_iso(0),
            }
        ],
        "shift_handoffs": [
            {
                "id": "66661111-1111-1111-1111-111111111111",
                "patient_id": p1,
                "outgoing_nurse_name": "Nurse Kavita Rao",
                "shift_label": "Morning Shift (08:00-16:00)",
                "handoff_notes": "Administered Thyronorm 50mcg empty stomach at 07:00 and Telma 40 + Glycomet 500 SR after breakfast. Stock down to 3 days.",
                "pending_tasks": [
                    "Verify evening BP before dinner",
                    "Coordinate Jan Aushadhi volunteer refill drop-off",
                ],
                "snapshot_json": {},
                "created_at": _now_iso(0),
            }
        ],
        "volunteers": [
            {
                "id": "55551111-1111-1111-1111-111111111111",
                "full_name": "Suresh Patil",
                "city": "Pune",
                "pincode": "411005",
                "latitude": 18.5308,
                "longitude": 73.8475,
                "nearest_jan_aushadhi_kendra": "PMBJP Jan Aushadhi Kendra — Shivajinagar, Pune",
                "telegram_chat_id": "SYNTH_VOL_001",
                "verified": True,
                "available": True,
            },
            {
                "id": "55552222-2222-2222-2222-222222222222",
                "full_name": "Neha Joshi",
                "city": "Pune",
                "pincode": "411038",
                "latitude": 18.5074,
                "longitude": 73.8077,
                "nearest_jan_aushadhi_kendra": "PMBJP Jan Aushadhi Kendra — Kothrud, Pune",
                "telegram_chat_id": "SYNTH_VOL_002",
                "verified": True,
                "available": True,
            },
            {
                "id": "55553333-3333-3333-3333-333333333333",
                "full_name": "Vikram Rao (Unverified Test Record)",
                "city": "Pune",
                "pincode": "411004",
                "latitude": 18.5205,
                "longitude": 73.8568,
                "nearest_jan_aushadhi_kendra": "PMBJP Jan Aushadhi Kendra — Deccan, Pune",
                "telegram_chat_id": "SYNTH_VOL_UNVERIFIED",
                "verified": False,
                "available": True,
            },
            {
                "id": "55554444-4444-4444-4444-444444444444",
                "full_name": "Deepak Shetty",
                "city": "Bengaluru",
                "pincode": "560011",
                "latitude": 12.9304,
                "longitude": 77.5838,
                "nearest_jan_aushadhi_kendra": "PMBJP Jan Aushadhi Kendra — Jayanagar 4th Block, Bengaluru",
                "telegram_chat_id": "SYNTH_VOL_003",
                "verified": True,
                "available": True,
            },
        ],
        "refill_dispatches": [],
        "telegram_messages": [],
        "telegram_subscribers": [],
        "nurse_requests": [
            {
                "id": "99991111-2222-2222-2222-222222222222",
                "patient_id": p2,
                "patient_name": "Meenakshi Iyer",
                "patient_city": "Bengaluru",
                "patient_conditions": ["diabetes_t2", "hypertension"],
                "patient_allergies": ["sulfites"],
                "caregiver_name": "Arvind Iyer",
                "clinic_id": "nightingales-bengaluru",
                "clinic_name": "Nightingales Home Health Services",
                "clinic_category": "HOME NURSING AGENCY",
                "nurse_id": "nurse-anita-sharma",
                "nurse_name": "Anita Sharma, RN",
                "nurse_credentials": "7 yrs Geriatric & Diabetes Care",
                "specialization": "Elderly Care",
                "shift_type": "Scheduled Visiting Nurse",
                "locality": "Koramangala",
                "rate_inr": 700,
                "rate_unit": "visit",
                "start_date": "2026-12-06",
                "care_notes": "Monitor morning BP & fasting glucose, verify sulfite-free formulations, and coordinate with Dr. Karthik Subramanian.",
                "treating_doctors": [
                    {
                        "name": "Dr. Karthik Subramanian",
                        "specialty": "Internal Medicine & Diabetology",
                        "phone": "+91 98450 11223",
                    }
                ],
                "status": "pending",
                "response_note": None,
                "responded_by": None,
                "responded_at": None,
                "created_at": _now_iso(0),
            }
        ],
    }


class CuraStore:
    """Thin data store supporting live Supabase PostgreSQL via supabase-py or seeded local memory."""

    def __init__(self, use_supabase: bool = False, supabase_url: str = "", supabase_key: str = ""):
        self.use_supabase = use_supabase
        self._client = None
        self._mem: dict[str, list[dict[str, Any]]] = _build_seed_tables()
        self._mem_fallback_tables: set[str] = set()
        if use_supabase:
            from supabase import create_client

            self._client = create_client(supabase_url, supabase_key)

    @staticmethod
    def _is_missing_table_error(exc: Exception) -> bool:
        msg = str(exc)
        return "PGRST205" in msg or "Could not find the table" in msg or "does not exist" in msg

    def _use_supa_for(self, table: str) -> bool:
        return self.use_supabase and table not in self._mem_fallback_tables

    def reset_memory(self) -> None:
        if not self.use_supabase:
            self._mem = _build_seed_tables()

    def select(
        self,
        table: str,
        filters: dict[str, Any] | None = None,
        order_by: str | None = None,
        desc: bool = False,
        limit: int | None = None,
    ) -> list[dict[str, Any]]:
        if self._use_supa_for(table):
            try:
                query = self._client.table(table).select("*")
                for col, val in (filters or {}).items():
                    query = query.eq(col, val)
                if order_by:
                    query = query.order(order_by, desc=desc)
                if limit:
                    query = query.limit(limit)
                return list(query.execute().data or [])
            except Exception as exc:
                if not self._is_missing_table_error(exc):
                    raise
                self._mem_fallback_tables.add(table)

        rows = [deepcopy(r) for r in self._mem.get(table, [])]
        for col, val in (filters or {}).items():
            rows = [r for r in rows if r.get(col) == val]
        if order_by:
            rows.sort(key=lambda r: str(r.get(order_by) or ""), reverse=desc)
        if limit is not None:
            rows = rows[:limit]
        return rows

    def get_one(self, table: str, filters: dict[str, Any]) -> dict[str, Any] | None:
        rows = self.select(table, filters=filters, limit=1)
        return rows[0] if rows else None

    def _prepare_insert_payload(self, table: str, record: dict[str, Any]) -> dict[str, Any]:
        payload = deepcopy(record)
        payload.setdefault("id", str(uuid4()))
        if table == "vitals_logs":
            payload.setdefault("recorded_at", _now_iso())
        elif table == "sliding_scale_rules":
            payload.setdefault("approved_at", _now_iso())
        elif table != "volunteers":
            payload.setdefault("created_at", _now_iso())
        return payload

    def insert(self, table: str, record: dict[str, Any]) -> dict[str, Any]:
        payload = self._prepare_insert_payload(table, record)

        if self._use_supa_for(table):
            try:
                res = self._client.table(table).insert(payload).execute()
                return dict(res.data[0])
            except Exception as exc:
                if not self._is_missing_table_error(exc):
                    raise
                self._mem_fallback_tables.add(table)

        self._mem.setdefault(table, []).append(payload)
        return deepcopy(payload)

    def insert_many(self, table: str, records: list[dict[str, Any]]) -> list[dict[str, Any]]:
        if not records:
            return []
        payloads = [self._prepare_insert_payload(table, r) for r in records]

        if self._use_supa_for(table):
            try:
                res = self._client.table(table).insert(payloads).execute()
                return [dict(row) for row in (res.data or [])]
            except Exception as exc:
                if not self._is_missing_table_error(exc):
                    raise
                self._mem_fallback_tables.add(table)

        self._mem.setdefault(table, []).extend(payloads)
        return deepcopy(payloads)

    def update(self, table: str, filters: dict[str, Any], patch: dict[str, Any]) -> dict[str, Any] | None:
        if self._use_supa_for(table):
            try:
                query = self._client.table(table).update(patch)
                for col, val in filters.items():
                    query = query.eq(col, val)
                res = query.execute()
                return dict(res.data[0]) if res.data else None
            except Exception as exc:
                if not self._is_missing_table_error(exc):
                    raise
                self._mem_fallback_tables.add(table)

        for row in self._mem.get(table, []):
            if all(row.get(k) == v for k, v in filters.items()):
                row.update(deepcopy(patch))
                return deepcopy(row)
        return None

    def update_many(self, table: str, filters: dict[str, Any], patch: dict[str, Any]) -> list[dict[str, Any]]:
        if self._use_supa_for(table):
            try:
                query = self._client.table(table).update(patch)
                for col, val in filters.items():
                    query = query.eq(col, val)
                res = query.execute()
                return [dict(row) for row in (res.data or [])]
            except Exception as exc:
                if not self._is_missing_table_error(exc):
                    raise
                self._mem_fallback_tables.add(table)

        updated: list[dict[str, Any]] = []
        for row in self._mem.get(table, []):
            if all(row.get(k) == v for k, v in filters.items()):
                row.update(deepcopy(patch))
                updated.append(deepcopy(row))
        return updated

    def delete_all(self, table: str) -> None:
        if self._use_supa_for(table):
            try:
                # Supabase requires a filter for delete; match all non-null IDs
                self._client.table(table).delete().neq("id", "00000000-0000-0000-0000-000000000000").execute()
                return
            except Exception as exc:
                if not self._is_missing_table_error(exc):
                    raise
                self._mem_fallback_tables.add(table)
        self._mem[table] = []


_store_instance: CuraStore | None = None


def get_store() -> CuraStore:
    global _store_instance
    if _store_instance is None:
        settings = get_settings()
        _store_instance = CuraStore(
            use_supabase=settings.use_supabase,
            supabase_url=settings.supabase_url,
            supabase_key=settings.supabase_key,
        )
    return _store_instance


def set_store(store: CuraStore | None) -> None:
    global _store_instance
    _store_instance = store
