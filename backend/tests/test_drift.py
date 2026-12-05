from conftest import MEENAKSHI_ID, RAMESH_ID


def test_ten_day_upward_drift_detected_for_ramesh_without_locking_dosage(client):
    resp = client.post(f"/api/v1/patients/{RAMESH_ID}/drift/evaluate", json={"window_days": 10})
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "drift_detected"
    assert body["upward_drift_detected"] is True
    assert body["async_doctor_review_queued"] is True
    assert body["metrics"]["systolic_bp_slope_per_day"] >= 1.5
    assert body["metrics"]["fasting_glucose_slope_per_day"] >= 3.0
    assert body["telegram_message_id"] is not None

    # Must NOT lock immediate dosages
    patient = client.get(f"/api/v1/patients/{RAMESH_ID}").json()
    assert patient["dosage_locked"] is False


def test_stable_vitals_do_not_trigger_upward_drift(client):
    resp = client.post(f"/api/v1/patients/{MEENAKSHI_ID}/drift/evaluate", json={"window_days": 10})
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "stable"
    assert body["upward_drift_detected"] is False
    assert body["async_doctor_review_queued"] is False
