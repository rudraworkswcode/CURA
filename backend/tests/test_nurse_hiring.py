from conftest import MEENAKSHI_ID, RAMESH_ID


def test_bengaluru_clinics_returns_verified_bengaluru_providers(client):
    resp = client.get("/api/v1/nurse-hiring/clinics")
    assert resp.status_code == 200
    clinics = resp.json()["clinics"]
    assert len(clinics) == 5
    assert all(c["city"] == "Bengaluru" for c in clinics)
    names = {c["name"] for c in clinics}
    assert names == {
        "Nightingales Home Health Services",
        "Portea Medical Care Bengaluru",
        "Anvayaa Senior & Elder Care",
        "Apollo HomeCare Bengaluru",
        "HealthCare atHOME (HCAH) Bengaluru",
    }

    # Filter by locality in Bengaluru
    indiranagar = client.get("/api/v1/nurse-hiring/clinics", params={"locality": "Indiranagar"}).json()["clinics"]
    assert len(indiranagar) == 4
    palliative = client.get("/api/v1/nurse-hiring/clinics", params={"specialization": "Palliative Care"}).json()["clinics"]
    assert len(palliative) == 1
    assert palliative[0]["id"] == "anvayaa-bengaluru"


def test_caregiver_request_routes_to_nurse_and_confirmation_updates_caregiver_portal(client):
    # Meenakshi starts in Caregiver-Led mode (nurse_assisted_mode=False)
    before_patient = client.get(f"/api/v1/patients/{MEENAKSHI_ID}").json()
    assert before_patient["nurse_assisted_mode"] is False

    # Caregiver creates a nurse hiring request for Portea Bengaluru
    create_resp = client.post(
        "/api/v1/nurse-hiring/requests",
        json={
            "patient_id": MEENAKSHI_ID,
            "clinic_id": "portea-bengaluru",
            "nurse_id": "nurse-meera-krishnan",
            "caregiver_name": "Arvind Iyer",
            "specialization": "Chronic Care",
            "shift_type": "Scheduled Visiting Nurse",
            "locality": "Jayanagar",
            "start_date": "2026-12-08",
            "care_notes": "Check morning BP, insulin compliance, and sulfite-free meds.",
            "treating_doctors": [
                {
                    "name": "Dr. Karthik Subramanian",
                    "specialty": "Diabetologist",
                    "phone": "+91 98450 11223",
                }
            ],
        },
    )
    assert create_resp.status_code == 201
    created = create_resp.json()
    req_id = created["id"]
    assert created["status"] == "pending"
    assert created["clinic_name"] == "Portea Medical Care Bengaluru"
    assert created["nurse_name"] == "Meera Krishnan, RN"
    assert created["rate_inr"] == 750
    assert created["rate_unit"] == "visit"

    # Request appears immediately in Nurse Inbox (pending requests)
    inbox = client.get("/api/v1/nurse-hiring/requests", params={"status": "pending"}).json()["requests"]
    assert any(r["id"] == req_id for r in inbox)

    # Caregiver cannot self-confirm
    forbidden = client.patch(
        f"/api/v1/nurse-hiring/requests/{req_id}",
        json={"status": "confirmed", "actor_role": "caregiver"},
    )
    assert forbidden.status_code == 403
    assert forbidden.json()["error_code"] == "NURSE_ROLE_REQUIRED"

    # Nurse confirms assignment
    confirm_resp = client.patch(
        f"/api/v1/nurse-hiring/requests/{req_id}",
        json={
            "status": "confirmed",
            "actor_role": "nurse",
            "responder_name": "Meera Krishnan, RN",
            "response_note": "Confirmed! I will arrive at 08:30 AM in Jayanagar.",
        },
    )
    assert confirm_resp.status_code == 200
    confirmed = confirm_resp.json()
    assert confirmed["status"] == "confirmed"
    assert confirmed["responded_by"] == "Meera Krishnan, RN"
    assert confirmed["responded_at"] is not None

    # Caregiver view immediately reflects confirmed status
    caregiver_view = client.get("/api/v1/nurse-hiring/requests", params={"patient_id": MEENAKSHI_ID}).json()["requests"]
    matched = next(r for r in caregiver_view if r["id"] == req_id)
    assert matched["status"] == "confirmed"
    assert "08:30 AM" in matched["response_note"]

    # Confirming automatically enables Nurse-Assisted Mode on patient, adds timeline event, and notifies caregiver
    after_patient = client.get(f"/api/v1/patients/{MEENAKSHI_ID}").json()
    assert after_patient["nurse_assisted_mode"] is True

    timeline = client.get(f"/api/v1/patients/{MEENAKSHI_ID}/timeline").json()["events"]
    assert any(e["event_type"] == "nurse_hiring" and "Confirmed" in e["title"] for e in timeline)

    tg = client.get(f"/api/v1/telegram/preview?patient_id={MEENAKSHI_ID}&recipient_role=caregiver").json()
    assert any(m["alert_type"] == "nurse_assignment" for m in tg["messages"])

    # Cannot re-confirm an already finalized request
    duplicate = client.patch(
        f"/api/v1/nurse-hiring/requests/{req_id}",
        json={"status": "declined", "actor_role": "nurse"},
    )
    assert duplicate.status_code == 409
    assert duplicate.json()["error_code"] == "INVALID_STATUS_TRANSITION"


def test_caregiver_cancel_and_nurse_decline_flows(client):
    r1 = client.post(
        "/api/v1/nurse-hiring/requests",
        json={
            "patient_id": RAMESH_ID,
            "clinic_id": "anvayaa-bengaluru",
            "nurse_id": "nurse-lakshmi-devi",
            "caregiver_name": "Priya Kulkarni",
            "specialization": "Elderly Care",
            "shift_type": "24/7 Live-In Nurse",
            "locality": "Koramangala",
            "start_date": "2026-12-09",
            "care_notes": "Mobility assistance and evening vitals.",
        },
    ).json()
    assert r1["rate_inr"] == 1850
    assert r1["rate_unit"] == "day"

    cancelled = client.patch(
        f"/api/v1/nurse-hiring/requests/{r1['id']}",
        json={"status": "cancelled", "actor_role": "caregiver", "response_note": "Rescheduling dates"},
    )
    assert cancelled.status_code == 200
    assert cancelled.json()["status"] == "cancelled"

    r2 = client.post(
        "/api/v1/nurse-hiring/requests",
        json={
            "patient_id": RAMESH_ID,
            "clinic_id": "nightingales-bengaluru",
            "nurse_id": "nurse-anita-sharma",
            "caregiver_name": "Priya Kulkarni",
            "specialization": "Elderly Care",
            "shift_type": "Scheduled Visiting Nurse",
            "locality": "Indiranagar",
            "start_date": "2026-12-10",
        },
    ).json()
    declined = client.patch(
        f"/api/v1/nurse-hiring/requests/{r2['id']}",
        json={"status": "declined", "actor_role": "nurse", "response_note": "Shift slot unavailable"},
    )
    assert declined.status_code == 200
    assert declined.json()["status"] == "declined"
