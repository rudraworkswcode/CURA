from conftest import MEENAKSHI_ID, RAMESH_ID


def test_assistant_returns_structured_error_when_gemini_key_missing(client, monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "")
    status_res = client.get("/api/v1/assistant/status")
    assert status_res.status_code == 200
    assert status_res.json()["configured"] is False

    res = client.post(
        "/api/v1/assistant/chat",
        json={"message": "What is CURA?", "user_role": "visitor"},
    )
    assert res.status_code == 503
    assert res.json()["error_code"] == "MISSING_GEMINI_API_KEY"


def test_assistant_visitor_chat_uses_gemini_key_without_patient_context(client, monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    captured = {}

    def fake_call(*, api_key, model, system_prompt, contents):
        captured["api_key"] = api_key
        captured["model"] = model
        captured["system_prompt"] = system_prompt
        captured["contents"] = contents
        return "CURA helps elders track hidden excipients and deterministic vitals.", model

    monkeypatch.setattr("app.services.assistant_service._call_gemini_chat", fake_call)

    res = client.post(
        "/api/v1/assistant/chat",
        json={
            "message": "How does CURA work?",
            "user_role": "visitor",
            "patient_id": RAMESH_ID,
            "current_page": "landing",
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["patient_context_loaded"] is False
    assert "hidden excipients" in body["reply"]
    assert captured["api_key"] == "test-key"
    assert "NEVER calculate" in captured["system_prompt"]


def test_assistant_caregiver_loads_patient_context_and_nurse_gates_until_confirmed(client, monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    monkeypatch.setattr(
        "app.services.assistant_service._call_gemini_chat",
        lambda **_kw: ("Grounded reply.", "gemini-3.5-flash-lite"),
    )

    caregiver_res = client.post(
        "/api/v1/assistant/chat",
        json={
            "message": "Summarize current medications.",
            "user_role": "caregiver",
            "patient_id": MEENAKSHI_ID,
            "current_page": "excipients",
        },
    )
    assert caregiver_res.status_code == 200
    assert caregiver_res.json()["patient_context_loaded"] is True

    # Seeded nurse request for Meenakshi starts pending -> nurse context must remain gated
    nurse_pending = client.post(
        "/api/v1/assistant/chat",
        json={
            "message": "Check patient vitals.",
            "user_role": "nurse",
            "patient_id": MEENAKSHI_ID,
            "current_page": "nurse-inbox",
        },
    )
    assert nurse_pending.status_code == 200
    assert nurse_pending.json()["patient_context_loaded"] is False

    # Confirm the seeded request -> nurse context unlocks
    confirm = client.patch(
        "/api/v1/nurse-hiring/requests/99991111-2222-2222-2222-222222222222",
        json={"status": "confirmed", "actor_role": "nurse", "responder_name": "Anita Sharma, RN"},
    )
    assert confirm.status_code == 200

    nurse_confirmed = client.post(
        "/api/v1/assistant/chat",
        json={
            "message": "Check patient vitals.",
            "user_role": "nurse",
            "patient_id": MEENAKSHI_ID,
            "current_page": "vitals",
        },
    )
    assert nurse_confirmed.status_code == 200
    assert nurse_confirmed.json()["patient_context_loaded"] is True
