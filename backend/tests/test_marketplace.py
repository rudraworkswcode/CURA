from conftest import MEENAKSHI_ID, RAMESH_ID


def test_list_nursing_homes_and_filter_by_city(client):
    all_resp = client.get("/api/v1/marketplace/nursing-homes")
    assert all_resp.status_code == 200
    homes = all_resp.json()["nursing_homes"]
    assert len(homes) >= 4
    assert all(len(h["nurses"]) >= 1 for h in homes)

    pune_resp = client.get("/api/v1/marketplace/nursing-homes?city=Pune")
    assert pune_resp.status_code == 200
    pune_homes = pune_resp.json()["nursing_homes"]
    assert len(pune_homes) >= 2
    assert all(h["city"] == "Pune" for h in pune_homes)


def test_book_nurse_and_auto_enable_nurse_assisted_mode(client):
    # Meenakshi starts in Caregiver-Led mode (nurse_assisted_mode=False)
    before = client.get(f"/api/v1/patients/{MEENAKSHI_ID}").json()
    assert before["nurse_assisted_mode"] is False

    create_resp = client.post(
        f"/api/v1/patients/{MEENAKSHI_ID}/nurse-bookings",
        json={
            "nursing_home_id": "nh-jayanagar-wellness",
            "nurse_id": "nurse-lakshmi-narayanan",
            "caregiver_name": "Arvind Iyer",
            "shift_type": "Morning Shift (08:00-16:00)",
            "start_date": "2026-12-06",
            "duration_days": 7,
            "notes": "Morning BP and glucose monitoring",
            "enable_nurse_assisted_mode": True,
        },
    )
    assert create_resp.status_code == 201
    booking = create_resp.json()
    assert booking["status"] == "confirmed"
    assert booking["nurse_name"] == "Nurse Lakshmi Narayanan"
    assert booking["estimated_total_inr"] == 1050 * 7
    assert booking["nurse_assisted_mode_enabled"] is True

    after = client.get(f"/api/v1/patients/{MEENAKSHI_ID}").json()
    assert after["nurse_assisted_mode"] is True

    list_resp = client.get(f"/api/v1/patients/{MEENAKSHI_ID}/nurse-bookings")
    assert list_resp.status_code == 200
    assert len(list_resp.json()["bookings"]) == 1

    cancel_resp = client.patch(
        f"/api/v1/patients/{MEENAKSHI_ID}/nurse-bookings/{booking['id']}/cancel"
    )
    assert cancel_resp.status_code == 200
    assert cancel_resp.json()["status"] == "cancelled"


def test_book_nurse_rejects_unknown_nurse(client):
    resp = client.post(
        f"/api/v1/patients/{RAMESH_ID}/nurse-bookings",
        json={
            "nursing_home_id": "nh-sahyadri-pune",
            "nurse_id": "missing-nurse",
            "caregiver_name": "Priya Kulkarni",
            "shift_type": "Morning Shift (08:00-16:00)",
            "start_date": "2026-12-06",
            "duration_days": 3,
        },
    )
    assert resp.status_code == 404
    assert resp.json()["error_code"] == "NURSE_NOT_FOUND"
