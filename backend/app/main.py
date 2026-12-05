from __future__ import annotations

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.config import get_settings
from app.db import get_store
from app.routers import excipients, patients, refills, telegram, timeline, vitals
from app.schemas import HealthResponse

settings = get_settings()

app = FastAPI(
    title="CURA Elder Care & Excipient Co-Pilot API",
    version="1.0.0",
    description=(
        "Decoupled REST API for CURA: Universal Excipient Tracking Engine, deterministic doctor-pre-approved "
        "sliding-scale vitals guardrails, Scikit-learn IsolationForest 10-day drift detection, dual Caregiver/Nurse "
        "care plans, Jan Aushadhi Kendra volunteer dispatch, and offline Telegram preview."
    ),
    docs_url="/docs",
    openapi_url="/openapi.json",
)

origins = [o.strip() for o in settings.cors_allow_origins.split(",") if o.strip()] or ["*"]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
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
        telegram_mode="live" if settings.telegram_live_enabled else "simulated_offline",
    )


for router in (
    patients.router,
    excipients.router,
    vitals.router,
    timeline.router,
    refills.router,
    telegram.router,
):
    app.include_router(router, prefix="/api/v1")
