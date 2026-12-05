from conftest import MEENAKSHI_ID, RAMESH_ID


def test_health_and_openapi_spec(client):
    health = client.get("/api/v1/health")
    assert health.status_code == 200
    assert health.json()["status"] == "ok"

    spec = client.get("/openapi.json")
    assert spec.status_code == 200
    paths = spec.json()["paths"]
    assert "/api/v1/patients/{patient_id}/excipients/analyze" in paths
    assert "/api/v1/patients/{patient_id}/vitals" in paths
    assert "/api/v1/telegram/preview" in paths


def test_care_mode_toggle_gates_nurse_vitals_and_handoff(client):
    # Meenakshi starts in Caregiver-Led Mode (nurse_assisted_mode=False)
    blocked_handoff = client.get(f"/api/v1/patients/{MEENAKSHI_ID}/handoff")
    assert blocked_handoff.status_code == 409
    assert blocked_handoff.json()["error_code"] == "NURSE_MODE_DISABLED"

    blocked_nurse_vitals = client.post(
        f"/api/v1/patients/{MEENAKSHI_ID}/vitals",
        json={
            "logged_by_role": "nurse",
            "logged_by_name": "Nurse Asha",
            "systolic_bp": 124,
            "diastolic_bp": 78,
            "fasting_glucose_mg_dl": 110,
            "spo2_percent": 98,
            "med_stock_days_remaining": 8,
        },
    )
    assert blocked_nurse_vitals.status_code == 409

    # Toggle ON Nurse-Assisted Mode -> handoff now succeeds
    toggle = client.patch(
        f"/api/v1/patients/{MEENAKSHI_ID}/care-mode",
        json={"nurse_assisted_mode": True, "updated_by_role": "caregiver"},
    )
    assert toggle.status_code == 200
    assert toggle.json()["mode_label"] == "Nurse-Assisted Mode"

    ok_handoff = client.get(f"/api/v1/patients/{MEENAKSHI_ID}/handoff")
    assert ok_handoff.status_code == 200
    assert ok_handoff.json()["nurse_assisted_mode"] is True


def test_timeline_shift_handoff_and_telegram_preview_clear(client):
    post_handoff = client.post(
        f"/api/v1/patients/{RAMESH_ID}/handoff",
        json={
            "outgoing_nurse_name": "Nurse Kavita Rao",
            "shift_label": "Evening Shift (16:00-22:00)",
            "handoff_notes": "Patient rested well after dinner.",
            "pending_tasks": ["Check fasting glucose at 07:00"],
        },
    )
    assert post_handoff.status_code == 201

    timeline = client.get(f"/api/v1/patients/{RAMESH_ID}/timeline").json()
    assert any(e["event_type"] == "shift_handoff" for e in timeline["events"])

    # Trigger an alert and verify preview + clear
    client.post(f"/api/v1/patients/{RAMESH_ID}/drift/evaluate", json={})
    preview = client.get("/api/v1/telegram/preview").json()
    assert preview["total"] >= 1
    assert preview["messages"][0]["delivery_status"] == "simulated_offline"

    cleared = client.delete("/api/v1/telegram/preview").json()
    assert cleared["cleared"] is True
    assert client.get("/api/v1/telegram/preview").json()["total"] == 0


def test_create_patient_onboarding_starts_with_clean_empty_regimen(client):
    res = client.post(
        "/api/v1/patients",
        json={
            "full_name": "Savitri Deshpande",
            "age": 70,
            "city": "Bengaluru",
            "pincode": "560001",
            "chronic_conditions": ["hypertension"],
            "allergies": ["lactose"],
            "nurse_assisted_mode": False,
            "doctor_name": "Dr. Rao",
            "caregiver_name": "Rishik M",
            "daily_sodium_limit_mg": 50.0,
        },
    )
    assert res.status_code == 201
    created = res.json()
    assert created["full_name"] == "Savitri Deshpande"
    assert created["caregiver_name"] == "Rishik M"
    assert created["nurse_assisted_mode"] is False

    profile = client.get(f"/api/v1/patients/{created['id']}/excipients/profile").json()
    assert profile["active_prescriptions"] == []
    assert profile["unresolved_alerts"] == []

    vitals = client.get(f"/api/v1/patients/{created['id']}/vitals").json()
    assert vitals["logs"] == []


def test_vercel_cors_preflight_allowed(client):
    res = client.options(
        "/api/v1/assistant/chat",
        headers={
            "Origin": "https://cura-sahaya.vercel.app",
            "Access-Control-Request-Method": "POST",
        },
    )
    assert res.status_code == 200
    assert res.headers.get("access-control-allow-origin") in ("*", "https://cura-sahaya.vercel.app")
