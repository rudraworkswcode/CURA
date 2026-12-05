# Napkin Runbook

## Curation Rules
- Re-prioritize on every read.
- Keep recurring, high-value notes only.
- Max 10 items per category.
- Each item includes date + "Do instead".

## Execution & Validation (Highest Priority)
1. **[2026-12-05] `DESIGN.md` missing from project root**
   Do instead: Once `D:\CODE\CURA\DESIGN.md` is added, map its exact palette/typography tokens into `frontend/src/index.css` and `frontend/tailwind.config.js`.
2. **[2026-12-05] Six `/docs` files are the single source of truth**
   Do instead: Audit every code change and dependency against `docs/Architecture.md`, `docs/Tech-stack.md`, `docs/Criteria.md`, and `docs/Sample Data.md`.
3. **[2026-12-05] Offline Telegram demo fallback must always work**
   Do instead: Persist every outbound Telegram payload to `telegram_messages` regardless of whether `TELEGRAM_BOT_TOKEN` is configured.
4. **[2026-12-05] `backend/.env` path resolution & live Gemini OCR error contract**
   Do instead: Resolve `GEMINI_API_KEY` from `os.environ` or explicit `backend/.env` (`dotenv_values`) inside `ocr_service.py` so running from repo root still loads `backend/.env`; return structured `503 MISSING_GEMINI_API_KEY` instead of mock OCR data when unset.
5. **[2026-12-05] `CuraStore.update` in-memory mutates only the first matching row**
   Do instead: When resolving multiple rows (e.g., recalculating `excipient_alerts` on drug removal), `select` matching rows and call `store.update(..., {"id": row["id"]}, ...)` per row for in-memory + Supabase parity.

## Shell & Command Reliability
1. **[2026-12-05] Use `uv` + `backend/.venv` instead of WindowsApps `python.exe`**
   Do instead: Run Python commands via `D:\CODE\CURA\backend\.venv\Scripts\python.exe` (CPython 3.12.13).
2. **[2026-12-05] Starlette `TestClient` hangs in network-isolated Windows sandbox**
   Do instead: Run `pytest` outside sandbox (or use a live host shell) so `anyio`'s Windows loopback socketpair succeeds.
3. **[2026-12-05] Windows PowerShell 5.1 shell**
   Do instead: Use `;` instead of `&&`/`||` and standard PowerShell cmdlets when running terminal commands.

## Domain Behavior Guardrails
1. **[2026-12-05] Never use an LLM for medication dosage calculation**
   Do instead: Route all vitals-to-dosage evaluations strictly through `backend/app/services/sliding_scale_service.py` (enforced by AST test).
2. **[2026-12-05] Never autonomously recommend or swap prescription drugs**
   Do instead: Flag excipient conflicts with exact ingredient provenance and escalate immediately to the supervising doctor via Telegram.
3. **[2026-12-05] Zero real PII in repo or seed datasets**
   Do instead: Use only synthetic patient profiles and seeded Indian brand-to-excipient JSON mappings from `docs/Sample Data.md`.

## User Directives
1. **[2026-12-05] Decoupled REST API for independent frontend handoff**
   Do instead: Keep explicit Pydantic request/response schemas, open local CORS, and clean `/docs` OpenAPI documentation on all endpoints.
