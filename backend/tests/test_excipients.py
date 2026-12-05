import json

from app.services import ocr_service
from conftest import MEENAKSHI_ID, RAMESH_ID

RAMESH_TELMA_RX_ID = "33331111-1111-1111-1111-111111111111"


def test_excipient_catalog_contains_required_indian_brands(client):
    resp = client.get("/api/v1/excipients/catalog")
    assert resp.status_code == 200
    items = resp.json()["items"]
    assert len(items) >= 15

    # Every seeded item must expose active_salt, dosage_form, and inactive excipients
    for item in items:
        assert item["active_salt"]
        assert item["dosage_form"]
        assert len(item["excipients"]) >= 2

    by_brand = {item["brand_name"]: item for item in items}
    required_queries = [
        "Glycomet",
        "Glycomet-GP",
        "Telma 40",
        "Amlopres",
        "Losar",
        "Storvas",
        "Pan-D",
        "Thyronorm",
        "Dolo 650",
        "Crocin Syrup",
        "Combiflam",
        "Montair LC",
        "Augmentin 625",
        "Metolar XR",
        "Eltroxin",
    ]
    for query in required_queries:
        q_resp = client.get("/api/v1/excipients/catalog", params={"q": query})
        assert q_resp.status_code == 200
        assert len(q_resp.json()["items"]) >= 1, f"Expected catalog match for {query}"

    def excipient_names(brand: str) -> str:
        return " ".join(e["name"].lower() for e in by_brand[brand]["excipients"])

    assert "sorbitol" in excipient_names("Telma 40")
    assert "sodium hydroxide" in excipient_names("Telma 40")
    assert "lactose" in excipient_names("Losar 50")
    assert "tartrazine" in excipient_names("Losar 50")
    assert "sodium carbonate" in excipient_names("Pan-D")
    assert "mannitol" in excipient_names("Pan-D")
    assert "lactose" in excipient_names("Thyronorm 50mcg")
    assert "sucrose" in excipient_names("Crocin Syrup")
    assert "sodium benzoate" in excipient_names("Crocin Syrup")
    assert "syrup" in by_brand["Crocin Syrup"]["dosage_form"].lower()
    assert "sunset yellow" in excipient_names("Montair LC")
    assert "lactose" in excipient_names("Montair LC")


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


def test_delete_medication_recalculates_load_allergy_and_chronic_conflicts(client):
    # Add Losar 50 (Lactose + Tartrazine) and Crocin Syrup (Sucrose + Sorbitol + Sodium Benzoate)
    losar_res = client.post(
        f"/api/v1/patients/{RAMESH_ID}/excipients/analyze",
        json={"actor_role": "caregiver", "brand_name": "Losar 50", "doses_per_day": 1, "save_to_regimen": True},
    )
    assert losar_res.status_code == 200
    losar_rx_id = losar_res.json()["analyzed_medications"][0]["prescription_id"]
    assert any(c["conflict_type"] == "allergy" and "tartrazine" in c["excipient_name"].lower() for c in losar_res.json()["conflicts"])
    assert any(c["conflict_type"] == "allergy" and "lactose" in c["excipient_name"].lower() for c in losar_res.json()["conflicts"])

    crocin_res = client.post(
        f"/api/v1/patients/{RAMESH_ID}/excipients/analyze",
        json={"actor_role": "caregiver", "brand_name": "Crocin Syrup", "doses_per_day": 1, "save_to_regimen": True},
    )
    assert crocin_res.status_code == 200
    crocin_rx_id = crocin_res.json()["analyzed_medications"][0]["prescription_id"]
    sugar_before = crocin_res.json()["polypharmacy_load"]["daily_excipient_sugar_mg"]
    assert sugar_before > 2000.0

    # Remove Losar 50 -> allergy flags for Tartrazine and Lactose must disappear immediately
    del_losar = client.delete(f"/api/v1/patients/{RAMESH_ID}/excipients/prescriptions/{losar_rx_id}")
    assert del_losar.status_code == 200
    after_losar = del_losar.json()
    assert after_losar["removed_prescription_id"] == losar_rx_id
    assert after_losar["removed_brand_name"] == "Losar 50"
    assert all(rx["id"] != losar_rx_id for rx in after_losar["active_prescriptions"])
    assert after_losar["polypharmacy_load"]["daily_excipient_sugar_mg"] < sugar_before
    assert not any(c["conflict_type"] == "allergy" for c in after_losar["unresolved_alerts"])
    assert "Tartrazine (FD&C Yellow 5)" not in after_losar["polypharmacy_load"]["flagged_dyes"]
    assert "Lactose Monohydrate" not in after_losar["polypharmacy_load"]["flagged_allergens"]

    # Remove Crocin Syrup and Telma 40 -> sodium drops below 50 mg limit and polypharmacy_load conflict clears
    del_crocin = client.delete(f"/api/v1/patients/{RAMESH_ID}/excipients/prescriptions/{crocin_rx_id}")
    assert del_crocin.status_code == 200
    del_telma = client.delete(f"/api/v1/patients/{RAMESH_ID}/excipients/prescriptions/{RAMESH_TELMA_RX_ID}")
    assert del_telma.status_code == 200
    after_telma = del_telma.json()
    assert after_telma["polypharmacy_load"]["daily_excipient_sodium_mg"] == 34.0
    assert after_telma["polypharmacy_load"]["sodium_limit_exceeded"] is False
    assert after_telma["polypharmacy_load"]["daily_excipient_sugar_mg"] == 20.0
    assert not any(c["conflict_type"] == "polypharmacy_load" for c in after_telma["unresolved_alerts"])

    # Profile endpoint reflects the exact recalculated state
    profile = client.get(f"/api/v1/patients/{RAMESH_ID}/excipients/profile").json()
    assert profile["polypharmacy_load"]["total_active_medications"] == 2
    assert profile["polypharmacy_load"]["sodium_limit_exceeded"] is False

    # Deleting an already-removed prescription returns structured 404
    missing = client.delete(f"/api/v1/patients/{RAMESH_ID}/excipients/prescriptions/{losar_rx_id}")
    assert missing.status_code == 404
    assert missing.json()["error_code"] == "PRESCRIPTION_NOT_FOUND"


def test_ocr_returns_structured_error_when_gemini_key_missing(client, monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "")
    resp = client.post(
        f"/api/v1/patients/{RAMESH_ID}/excipients/analyze-image",
        files={"file": ("rx.jpg", b"\xff\xd8\xff\xe0mock-rx-image", "image/jpeg")},
        data={"actor_role": "nurse", "save_to_regimen": "true"},
    )
    assert resp.status_code == 503
    body = resp.json()
    assert body["error_code"] == "MISSING_GEMINI_API_KEY"
    assert "GEMINI_API_KEY" in body["detail"]


def test_ocr_rejects_invalid_and_empty_uploads(client):
    bad_type = client.post(
        f"/api/v1/patients/{RAMESH_ID}/excipients/analyze-image",
        files={"file": ("notes.pdf", b"%PDF-1.4", "application/pdf")},
        data={"actor_role": "caregiver"},
    )
    assert bad_type.status_code == 400
    assert bad_type.json()["error_code"] == "INVALID_IMAGE_TYPE"

    empty = client.post(
        f"/api/v1/patients/{RAMESH_ID}/excipients/analyze-image",
        files={"file": ("empty.png", b"", "image/png")},
        data={"actor_role": "caregiver"},
    )
    assert empty.status_code == 400
    assert empty.json()["error_code"] == "EMPTY_IMAGE"


def test_prescription_image_ocr_fuzzy_matches_and_flags_conflicts_for_nurse(client, monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "test-gemini-key")

    def fake_gemini_vision(*, api_key, model, image_bytes, mime_type):
        assert api_key == "test-gemini-key"
        assert mime_type == "image/png"
        assert len(image_bytes) > 0
        return json.dumps(
            [
                {"brand_name": "Tab Losar 50mg", "active_salt": "Losartan", "doses_per_day": 1},
                {"brand_name": "pan d cap", "active_salt": "Pantoprazole", "doses_per_day": 1},
                {"brand_name": "Thyronom 50", "active_salt": None, "doses_per_day": 1},
            ]
        )

    monkeypatch.setattr(ocr_service, "_call_gemini_vision", fake_gemini_vision)

    resp = client.post(
        f"/api/v1/patients/{RAMESH_ID}/excipients/analyze-image",
        files={"file": ("strip.png", b"\x89PNG\r\n\x1a\nmock-png", "image/png")},
        data={"actor_role": "nurse", "save_to_regimen": "true"},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["extraction_source"] == "ocr"
    assert body["ocr_used"] is True
    assert body["ocr_mock_fallback_used"] is False
    assert body["autonomous_swap_recommended"] is False

    brands = [m["brand_name"] for m in body["analyzed_medications"]]
    assert brands == ["Losar 50", "Pan-D", "Thyronorm 50mcg"]
    assert any("Tartrazine" in c["excipient_name"] for c in body["conflicts"])
    assert any("Lactose" in c["excipient_name"] for c in body["conflicts"])
    assert any("Sodium Carbonate" in c["excipient_name"] for c in body["conflicts"])
    assert body["doctor_escalation_sent"] is True


def test_ocr_accepts_webp_and_plain_string_json_array(client, monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "test-gemini-key")
    monkeypatch.setattr(
        ocr_service,
        "_call_gemini_vision",
        lambda **_kwargs: '["montair-lc", "crocin syrup"]',
    )

    resp = client.post(
        f"/api/v1/patients/{RAMESH_ID}/excipients/analyze-image",
        files={"file": ("rx.webp", b"RIFFxxxxWEBPmock", "image/webp")},
        data={"actor_role": "caregiver", "save_to_regimen": "true"},
    )
    assert resp.status_code == 200
    body = resp.json()
    brands = {m["brand_name"] for m in body["analyzed_medications"]}
    assert brands == {"Montair LC", "Crocin Syrup"}
    assert any(c["conflict_type"] == "allergy" and "lactose" in c["excipient_name"].lower() for c in body["conflicts"])
    assert any(c["conflict_type"] == "chronic_condition" and "sucrose" in c["excipient_name"].lower() for c in body["conflicts"])


def test_ocr_returns_structured_error_when_no_recognisable_drugs_found(client, monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "test-gemini-key")

    # Empty JSON array from Gemini
    monkeypatch.setattr(ocr_service, "_call_gemini_vision", lambda **_kwargs: "[]")
    empty_resp = client.post(
        f"/api/v1/patients/{RAMESH_ID}/excipients/analyze-image",
        files={"file": ("blank.jpg", b"\xff\xd8\xff\xe0blank", "image/jpeg")},
        data={"actor_role": "caregiver"},
    )
    assert empty_resp.status_code == 422
    assert empty_resp.json()["error_code"] == "OCR_NO_MEDS_FOUND"

    # Unrecognisable items that do not match indian_excipients.json
    monkeypatch.setattr(
        ocr_service,
        "_call_gemini_vision",
        lambda **_kwargs: '[{"brand_name": "Unknown Herbal Tonic XYZ"}]',
    )
    unmatched_resp = client.post(
        f"/api/v1/patients/{RAMESH_ID}/excipients/analyze-image",
        files={"file": ("herbal.jpg", b"\xff\xd8\xff\xe0herbal", "image/jpeg")},
        data={"actor_role": "caregiver"},
    )
    assert unmatched_resp.status_code == 422
    assert unmatched_resp.json()["error_code"] == "OCR_NO_RECOGNISABLE_DRUGS"
    assert "Unknown Herbal Tonic XYZ" in unmatched_resp.json()["detail"]


def test_ocr_upgrades_deprecated_gemini_model_to_flash_lite(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "test-gemini-key")
    monkeypatch.setenv("GEMINI_MODEL", "gemini-2.5-flash")
    api_key, model = ocr_service._resolve_gemini_config()
    assert api_key == "test-gemini-key"
    assert model == "gemini-3.5-flash-lite"


def test_sulfite_allergy_detected_for_meenakshi(client):
    resp = client.post(
        f"/api/v1/patients/{MEENAKSHI_ID}/excipients/analyze",
        json={"actor_role": "caregiver", "brand_name": "Amaryl 1", "doses_per_day": 1},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert any(c["conflict_type"] == "allergy" and "sulfite" in c["excipient_name"].lower() for c in body["conflicts"])


def test_patient_ocr_preview_recommends_without_saving_to_regimen(client, monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "test-gemini-key")
    monkeypatch.setattr(
        ocr_service,
        "_call_gemini_vision",
        lambda **_kwargs: '[{"brand_name": "Montair LC", "active_salt": "Montelukast + Levocetirizine", "doses_per_day": 1}]',
    )

    before_profile = client.get(f"/api/v1/patients/{RAMESH_ID}/excipients/profile").json()
    before_rx_count = len(before_profile["active_prescriptions"])
    before_alert_count = len(before_profile["unresolved_alerts"])

    resp = client.post(
        f"/api/v1/patients/{RAMESH_ID}/excipients/analyze-image",
        files={"file": ("rx.png", b"\x89PNG\r\n\x1a\nmock-png", "image/png")},
        data={"actor_role": "caregiver", "save_to_regimen": "false"},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["analyzed_medications"][0]["brand_name"] == "Montair LC"
    assert body["analyzed_medications"][0]["prescription_id"] is None
    assert any("lactose" in c["excipient_name"].lower() for c in body["conflicts"])
    assert body["doctor_escalation_sent"] is False
    assert "consult" in body["clinical_notice"].lower()

    after_profile = client.get(f"/api/v1/patients/{RAMESH_ID}/excipients/profile").json()
    assert len(after_profile["active_prescriptions"]) == before_rx_count
    assert len(after_profile["unresolved_alerts"]) == before_alert_count
