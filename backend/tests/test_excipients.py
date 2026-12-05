from conftest import MEENAKSHI_ID, RAMESH_ID


def test_excipient_catalog_contains_required_indian_brands(client):
    resp = client.get("/api/v1/excipients/catalog")
    assert resp.status_code == 200
    salts = {item["active_salt"] for item in resp.json()["items"]}
    assert "Telmisartan" in salts
    assert "Metformin Hydrochloride" in salts
    assert "Levothyroxine Sodium" in salts


def test_manual_excipient_analysis_flags_allergy_nti_polypharmacy_and_escalates(client):
    resp = client.post(
        f"/api/v1/patients/{RAMESH_ID}/excipients/analyze",
        json={
            "actor_role": "caregiver",
            "brand_name": "Jan Aushadhi Levothyroxine 50mcg",
            "doses_per_day": 1,
            "save_to_regimen": True,
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["autonomous_swap_recommended"] is False
    assert body["doctor_escalation_sent"] is True
    assert body["telegram_message_id"] is not None

    conflict_types = {c["conflict_type"] for c in body["conflicts"]}
    assert "allergy" in conflict_types
    assert "nti_excipient_shift" in conflict_types
    assert "polypharmacy_load" in conflict_types
    assert body["polypharmacy_load"]["sodium_limit_exceeded"] is True

    # Verify doctor Telegram message exists and never recommends a swap
    tg = client.get(f"/api/v1/telegram/preview?patient_id={RAMESH_ID}&recipient_role=doctor").json()
    assert tg["total"] >= 1
    msg = tg["messages"][0]
    assert msg["alert_type"] == "excipient_conflict"
    assert "NOT recommended or swapped" in msg["message_text"]


def test_prescription_image_ocr_accessible_to_nurse_and_flags_tartrazine(client):
    resp = client.post(
        f"/api/v1/patients/{RAMESH_ID}/excipients/analyze-image",
        files={"file": ("rx.jpg", b"\xff\xd8\xff\xe0mock-rx-image", "image/jpeg")},
        data={"actor_role": "nurse", "save_to_regimen": "true"},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["extraction_source"] == "ocr"
    assert body["ocr_used"] is True
    assert body["autonomous_swap_recommended"] is False
    assert any("Tartrazine" in c["excipient_name"] for c in body["conflicts"])


def test_sulfite_allergy_detected_for_meenakshi(client):
    resp = client.post(
        f"/api/v1/patients/{MEENAKSHI_ID}/excipients/analyze",
        json={"actor_role": "caregiver", "brand_name": "Amaryl 1", "doses_per_day": 1},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert any(c["conflict_type"] == "allergy" and "sulfite" in c["excipient_name"].lower() for c in body["conflicts"])
