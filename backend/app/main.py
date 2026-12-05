from __future__ import annotations

from contextlib import asynccontextmanager
import logging
import os
from pathlib import Path
import sys

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.config import get_settings
from app.db import get_store
from app.routers import assistant, excipients, marketplace, nurse_hiring, patients, refills, telegram, timeline, vitals
from app.schemas import HealthResponse
from app.services.telegram_service import is_telegram_live_enabled

logger = logging.getLogger(__name__)
settings = get_settings()
BACKEND_ROOT = Path(__file__).resolve().parent.parent


@asynccontextmanager
async def lifespan(application: FastAPI):
    application.state.telegram_bot_app = None
    application.state.telegram_webhook_url = None
    application.state.telegram_bot_username = None
    application.state.telegram_bot_error = None

    webhook_base = (os.getenv("TELEGRAM_WEBHOOK_URL") or os.getenv("RENDER_EXTERNAL_URL") or "").strip()
    token = (os.getenv("TELEGRAM_BOT_TOKEN") or settings.telegram_bot_token or "").strip()

    if token and webhook_base:
        try:
            if str(BACKEND_ROOT) not in sys.path:
                sys.path.insert(0, str(BACKEND_ROOT))
            from telegram import Update
            from telegram_bot import build_telegram_application

            ptb_app = build_telegram_application(token)
            await ptb_app.initialize()
            await ptb_app.start()
            webhook_url = f"{webhook_base.rstrip('/')}/api/v1/telegram/webhook"
            await ptb_app.bot.set_webhook(url=webhook_url, allowed_updates=Update.ALL_TYPES)
            application.state.telegram_bot_app = ptb_app
            application.state.telegram_webhook_url = webhook_url
            application.state.telegram_bot_username = getattr(ptb_app.bot, "username", None)
            logger.info(
                "CURA Telegram Bot (@%s) webhook registered at %s",
                application.state.telegram_bot_username,
                webhook_url,
            )
        except Exception as exc:
            application.state.telegram_bot_error = str(exc)
            logger.exception("Failed to start CURA Telegram Bot webhook: %s", exc)

    yield

    ptb_app = getattr(application.state, "telegram_bot_app", None)
    if ptb_app is not None:
        await ptb_app.stop()
        await ptb_app.shutdown()


app = FastAPI(
    title="CURA Elder Care & Excipient Co-Pilot API",
    version="1.0.0",
    description=(
        "Decoupled REST API for CURA: Universal Excipient Tracking Engine, deterministic doctor-pre-approved "
        "sliding-scale vitals guardrails, Scikit-learn IsolationForest 10-day drift detection, dual Caregiver/Nurse "
        "care plans, Jan Aushadhi Kendra volunteer dispatch, Telegram adaptive bot webhook, and offline preview."
    ),
    docs_url="/docs",
    openapi_url="/openapi.json",
    lifespan=lifespan,
)

DEFAULT_FRONTEND_ORIGINS = (
    "https://cura-sahaya.vercel.app",
    "https://rudraworkswcode.github.io",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
)
configured_origins = [o.strip() for o in settings.cors_allow_origins.split(",") if o.strip()]
if not configured_origins or "*" in configured_origins:
    origins = ["*"]
    origin_regex = None
else:
    origins = list(dict.fromkeys([*configured_origins, *DEFAULT_FRONTEND_ORIGINS]))
    origin_regex = r"^https://[a-zA-Z0-9-]+\.vercel\.app$"

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_origin_regex=origin_regex,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(HTTPException)
async def structured_http_exception_handler(_request: Request, exc: HTTPException) -> JSONResponse:
    if isinstance(exc.detail, dict) and "detail" in exc.detail and "error_code" in exc.detail:
        return JSONResponse(status_code=exc.status_code, content=exc.detail)
    return JSONResponse(
        status_code=exc.status_code,
        content={"detail": str(exc.detail), "error_code": f"HTTP_{exc.status_code}"},
    )


@app.get("/api/v1/health", response_model=HealthResponse, tags=["Health"])
def health_check() -> HealthResponse:
    store = get_store()
    return HealthResponse(
        status="ok",
        service="cura-api",
        supabase_connected=store.use_supabase,
        telegram_mode="live" if is_telegram_live_enabled() else "simulated_offline",
    )


for router in (
    assistant.router,
    patients.router,
    excipients.router,
    nurse_hiring.router,
    vitals.router,
    timeline.router,
    refills.router,
    telegram.router,
    marketplace.router,
):
    app.include_router(router, prefix="/api/v1")
