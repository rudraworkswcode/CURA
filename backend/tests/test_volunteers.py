from conftest import MEENAKSHI_ID, RAMESH_ID


def test_dispatch_selects_nearest_verified_volunteer_and_skips_unverified(client):
    resp = client.post(
        f"/api/v1/patients/{RAMESH_ID}/refills/dispatch",
        json={
            "medications_requested": ["Telmisartan 40 mg", "Metformin 500 mg SR"],
            "stock_days_remaining": 2,
        },
    )
    assert resp.status_code == 201
    body = resp.json()
    # Vikram Rao is physically closer (0.01 km) but unverified; Suresh Patil must be chosen
    assert body["volunteer"]["full_name"] == "Suresh Patil"
    assert body["volunteer"]["verified"] is True
    assert "Jan Aushadhi Kendra" in body["volunteer"]["nearest_jan_aushadhi_kendra"]

    tg = client.get(f"/api/v1/telegram/preview?patient_id={RAMESH_ID}&recipient_role=volunteer").json()
    assert tg["total"] == 1
    assert tg["messages"][0]["alert_type"] == "refill_dispatch"


def test_bengaluru_patient_dispatches_bengaluru_volunteer(client):
    resp = client.post(
        f"/api/v1/patients/{MEENAKSHI_ID}/refills/dispatch",
        json={"medications_requested": ["Metformin 500 mg SR"], "stock_days_remaining": 1},
    )
    assert resp.status_code == 201
    assert resp.json()["volunteer"]["full_name"] == "Deepak Shetty"
