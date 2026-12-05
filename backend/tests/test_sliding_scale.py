import ast
from pathlib import Path
from conftest import MEENAKSHI_ID, RAMESH_ID


def test_sliding_scale_service_has_zero_llm_imports():
    source = (Path(__file__).resolve().parent.parent / "app" / "services" / "sliding_scale_service.py").read_text(
        encoding="utf-8"
    )
    tree = ast.parse(source)
    imported_modules = []
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            imported_modules.extend(alias.name.lower() for alias in node.names)
        elif isinstance(node, ast.ImportFrom) and node.module:
            imported_modules.append(node.module.lower())
    for mod in imported_modules:
        for forbidden in ("genai", "openai", "anthropic", "langchain", "litellm"):
            assert forbidden not in mod


def test_normal_vitals_follow_deterministic_sliding_scale(client):
    resp = client.post(
        f"/api/v1/patients/{MEENAKSHI_ID}/vitals",
        json={
            "logged_by_role": "caregiver",
            "logged_by_name": "Arvind Iyer",
            "systolic_bp": 126,
            "diastolic_bp": 78,
            "fasting_glucose_mg_dl": 112,
            "spo2_percent": 98,
            "med_stock_days_remaining": 10,
        },
    )
    assert resp.status_code == 201
    body = resp.json()
    assert body["dosage_locked"] is False
    assert body["vitals_log"]["evaluation_status"] == "normal"
    assert body["alerts_dispatched"] == []
    assert body["auto_refill_dispatch"]["triggered"] is False


def test_danger_threshold_locks_dosage_and_alerts_doctor_and_caregiver(client):
    resp = client.post(
        f"/api/v1/patients/{RAMESH_ID}/vitals",
        json={
            "logged_by_role": "nurse",
            "logged_by_name": "Nurse Kavita Rao",
            "systolic_bp": 186,
            "diastolic_bp": 114,
            "fasting_glucose_mg_dl": 215,
            "spo2_percent": 96,
            "med_stock_days_remaining": 2,
            "notes": "Morning headache",
        },
    )
    assert resp.status_code == 201
    body = resp.json()
    assert body["dosage_locked"] is True
    assert body["vitals_log"]["evaluation_status"] == "danger_locked"
    roles = {a["recipient_role"] for a in body["alerts_dispatched"]}
    assert roles == {"doctor", "caregiver"}
    assert body["auto_refill_dispatch"]["triggered"] is True
    assert body["auto_refill_dispatch"]["volunteer_name"] == "Suresh Patil"

    # Subsequent normal vitals MUST remain locked until doctor explicitly unlocks
    follow_up = client.post(
        f"/api/v1/patients/{RAMESH_ID}/vitals",
        json={
            "logged_by_role": "caregiver",
            "logged_by_name": "Priya Kulkarni",
            "systolic_bp": 124,
            "diastolic_bp": 78,
            "fasting_glucose_mg_dl": 110,
            "spo2_percent": 98,
            "med_stock_days_remaining": 10,
        },
    )
    assert follow_up.status_code == 201
    assert follow_up.json()["dosage_locked"] is True
    assert follow_up.json()["vitals_log"]["evaluation_status"] == "danger_locked"

    # Doctor explicit unlock via PUT /sliding-scale clears lock
    current = client.get(f"/api/v1/patients/{RAMESH_ID}/vitals").json()
    unlock = client.put(
        f"/api/v1/patients/{RAMESH_ID}/sliding-scale",
        json={
            "approved_by_doctor": "Dr. Ananya Deshmukh",
            "unlock_dosage": True,
            "rules_json": current["sliding_scale_rules"]["rules_json"],
        },
    )
    assert unlock.status_code == 200
    assert unlock.json()["dosage_locked"] is False
