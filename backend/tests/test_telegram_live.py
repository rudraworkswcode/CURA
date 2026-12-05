from types import SimpleNamespace
import asyncio

from app.db import get_store
from app.services import telegram_service
from conftest import MEENAKSHI_ID, RAMESH_ID
import telegram_bot


def test_live_telegram_pings_across_profiles_and_sync_feed(client, monkeypatch):
    monkeypatch.setenv("TELEGRAM_BOT_TOKEN", "9015997086:test-token")
    monkeypatch.setenv("TELEGRAM_DRY_RUN", "false")

    sent_payloads = []

    async def fake_send(chat_id, text, *, reply_markup=None):
        sent_payloads.append({"chat_id": chat_id, "text": text, "reply_markup": reply_markup})
        return True, None

    monkeypatch.setattr(telegram_service, "send_telegram_bot_message", fake_send)

    # Simulate user tapping /start in @cura1bot -> registers real numeric chat_id
    store = get_store()
    telegram_service.register_telegram_subscriber(
        store,
        chat_id="888777666",
        username="rudra_demo",
        first_name="Rudra",
    )

    feed_before = client.get("/api/v1/telegram/live-feed").json()
    assert feed_before["telegram_mode"] == "live"
    assert feed_before["connected_subscribers"] == 1
    v0 = feed_before["sync_version"]

    # 1. Manual live ping from web app -> delivered live to subscriber
    ping_resp = client.post(
        "/api/v1/telegram/ping",
        json={
            "patient_id": RAMESH_ID,
            "actor_role": "caregiver",
            "actor_name": "Priya Kulkarni",
            "message": "Morning meds checked",
        },
    )
    assert ping_resp.status_code == 200
    assert ping_resp.json()["delivery_status"] == "sent"
    assert any(p["chat_id"] == "888777666" and "Morning meds checked" in p["text"] for p in sent_payloads)

    # 2. Caregiver nurse hiring request -> pushes live Telegram message with inline confirm/decline buttons
    hire_resp = client.post(
        "/api/v1/nurse-hiring/requests",
        json={
            "patient_id": MEENAKSHI_ID,
            "clinic_id": "portea-bengaluru",
            "nurse_id": "nurse-meera-krishnan",
            "caregiver_name": "Arvind Iyer",
            "specialization": "Chronic Care",
            "shift_type": "Scheduled Visiting Nurse",
            "locality": "Jayanagar",
            "start_date": "2026-12-09",
        },
    )
    assert hire_resp.status_code == 201
    req_id = hire_resp.json()["id"]
    hire_pings = [p for p in sent_payloads if "NEW BENGALURU NURSE REQUEST" in p["text"]]
    assert len(hire_pings) == 1
    assert hire_pings[0]["reply_markup"]["inline_keyboard"][0][0]["callback_data"] == f"confirm_req:{req_id}"

    # 3. Normal vitals check -> pushes live Telegram ping while keeping alerts_dispatched empty
    vitals_resp = client.post(
        f"/api/v1/patients/{MEENAKSHI_ID}/vitals",
        json={
            "logged_by_role": "caregiver",
            "logged_by_name": "Arvind Iyer",
            "systolic_bp": 124,
            "diastolic_bp": 78,
            "fasting_glucose_mg_dl": 112,
            "spo2_percent": 98,
            "med_stock_days_remaining": 10,
        },
    )
    assert vitals_resp.status_code == 201
    assert vitals_resp.json()["alerts_dispatched"] == []
    assert any("CURA VITALS SYNC" in p["text"] for p in sent_payloads)

    feed_after = client.get("/api/v1/telegram/live-feed").json()
    assert feed_after["sync_version"] > v0


def test_telegram_bot_commands_sync_directly_into_cura_store(client):
    replies = []

    class DummyMessage:
        def __init__(self):
            self.voice = None
            self.text = ""
            self.photo = []
            self.chat_id = 777555444

        async def reply_text(self, text, **_kwargs):
            replies.append(text)

    dummy_update = SimpleNamespace(
        effective_chat=SimpleNamespace(id=777555444),
        effective_user=SimpleNamespace(username="caregiver_tg", first_name="Priya"),
        message=DummyMessage(),
        callback_query=None,
    )
    dummy_ctx = SimpleNamespace(args=["136", "84", "145", "98", "9"], bot=None)

    # /vitals in Telegram writes directly into CuraStore vitals_logs
    asyncio.run(telegram_bot.log_vitals_command(dummy_update, dummy_ctx))
    assert any("Vitals Logged" in r for r in replies)

    vitals = client.get(f"/api/v1/patients/{RAMESH_ID}/vitals").json()["logs"]
    assert vitals[0]["systolic_bp"] == 136
    assert vitals[0]["fasting_glucose_mg_dl"] == 145
    assert "@cura1bot" in vitals[0]["logged_by_name"]

    # /checkdrug Losar 50 in Telegram audits excipients & saves to regimen
    drug_ctx = SimpleNamespace(args=["Losar", "50"], bot=None)
    asyncio.run(telegram_bot.check_drug_command(dummy_update, drug_ctx))
    profile = client.get(f"/api/v1/patients/{RAMESH_ID}/excipients/profile").json()
    assert any(rx["brand_name"] == "Losar 50" for rx in profile["active_prescriptions"])
    assert any(a["conflict_type"] == "allergy" for a in profile["unresolved_alerts"])

    # Live feed reflects registered Telegram subscriber
    status = client.get("/api/v1/telegram/bot-status").json()
    assert status["connected_subscribers"] >= 1
    assert status["bot_username"] == "cura1bot"
