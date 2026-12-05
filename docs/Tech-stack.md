# CURA — Technology Stack Specification

> **Rule:** Application code MUST NOT introduce packages absent from this document without updating `Tech-stack.md` first.
> **Philosophy (`ponytail`):** Minimal, standard, well-supported libraries. No redundant wrappers, ORMs, state managers, or background job brokers.

---

## 1. Backend Stack (`backend/`)

| Category | Package / Tool | Version | Purpose |
| :--- | :--- | :--- | :--- |
| **Runtime** | Python | `3.11+` | Core backend runtime |
| **Web Framework** | `fastapi` | `>=0.115.0,<1.0.0` | Decoupled REST API, OpenAPI (`/docs`), dependency injection |
| **ASGI Server** | `uvicorn[standard]` | `>=0.32.0,<1.0.0` | Local and production ASGI server |
| **Validation & Config** | `pydantic` | `>=2.9.0,<3.0.0` | Explicit request/response schemas for frontend handoff |
| **Settings** | `pydantic-settings` | `>=2.6.0,<3.0.0` | Typed `.env` loading |
| **Env Loader** | `python-dotenv` | `>=1.0.1,<2.0.0` | Load `.env` credentials cleanly |
| **File Uploads** | `python-multipart` | `>=0.0.12,<1.0.0` | Multipart prescription image upload support in FastAPI |
| **Database Client** | `supabase` | `>=2.9.0,<3.0.0` | Official `supabase-py` client for PostgreSQL CRUD via `.env` |
| **HTTP Client** | `httpx` | `>=0.27.0,<1.0.0` | Async Telegram Bot API calls + FastAPI `TestClient` transport |
| **Vision OCR** | `google-genai` | `>=1.0.0,<2.0.0` | Gemini Vision OCR for prescription image extraction **ONLY** |
| **ML Drift Engine** | `scikit-learn` | `>=1.5.0,<2.0.0` | `IsolationForest` for 10-day upward vitals drift detection |
| **Numerics** | `numpy` | `>=1.26.0,<3.0.0` | Feature arrays & linear slope verification for drift engine |
| **Testing** | `pytest` | `>=8.3.0,<9.0.0` | Automated unit, safety-guardrail, and REST contract tests |

### Explicit Backend Exclusions (`ponytail`)
- **No SQLAlchemy / Alembic:** Supabase PostgreSQL is managed directly via `supabase-py` and a clean idempotent `backend/supabase_schema.sql` script.
- **No Celery / Redis / RabbitMQ:** All Telegram alerts and drift checks execute cleanly within FastAPI async handlers / FastAPI `BackgroundTasks` (or synchronous request path for deterministic demo predictability).
- **No LangChain / LlamaIndex:** Direct single-call `google-genai` structured JSON output keeps OCR predictable and auditable.

---

## 2. Frontend Stack (`frontend/`)

| Category | Package / Tool | Version | Purpose |
| :--- | :--- | :--- | :--- |
| **Runtime** | Node.js | `20 LTS+` | Frontend build toolchain |
| **UI Library** | `react`, `react-dom` | `^18.3.1` | Component-based UI |
| **Build Tool** | `vite`, `@vitejs/plugin-react` | `^5.4.0` | Fast HMR dev server and production bundle |
| **Styling** | `tailwindcss`, `postcss`, `autoprefixer` | `^3.4.14` | Utility-first CSS mapped strictly to `DESIGN.md` tokens |
| **Icons** | `lucide-react` | `^0.454.0` | Clean, accessible healthcare UI icons |

### Explicit Frontend Exclusions (`ponytail`)
- **No Redux / Zustand / React Query:** Standard React `useState` / `useEffect` + a single thin `src/api/client.js` wrapper over native `fetch` is sufficient and keeps frontend handoff trivial.
- **No Axios:** Native browser `fetch` handles JSON and `FormData` uploads directly.
- **No UI Component Libraries (MUI/Chakra/AntD):** All visual primitives must match `DESIGN.md` directly via Tailwind CSS.

---

## 3. Database & External Services

| Service | Role | Offline / Demo Fallback |
| :--- | :--- | :--- |
| **Supabase (PostgreSQL 15+)** | Primary relational store for patients, prescriptions, excipient alerts, vitals, sliding-scale rules, timeline events, handoffs, volunteers, refills, and Telegram logs. | Local Supabase project or standard Supabase cloud free tier via `.env`; unit tests mock repository layer cleanly. |
| **Google Gemini Vision API** | OCR extraction of drug names, strengths, and dosage frequencies from uploaded prescription images (`gemini-2.5-flash` default via `GEMINI_MODEL`). | Manual drug entry bypasses OCR; if `GEMINI_API_KEY` is unset in local demo mode, returns a clear deterministic sample OCR fallback when `OCR_MOCK_FALLBACK=true` (explicitly flagged in response). |
| **Telegram Bot API** | Outbound HTTP POST via `httpx` to `https://api.telegram.org/bot<TOKEN>/sendMessage` for Doctor escalations, Caregiver danger alerts, and Volunteer refill dispatches. | Every message is **always** logged to `telegram_messages` table and served by `GET /api/v1/telegram/preview`. When `TELEGRAM_DRY_RUN=true` or token is unset, messages are recorded with `delivery_status: "simulated_offline"`. |

---

## 4. Environment Configuration (`.env.example`)

### Backend (`backend/.env`)
```env
# Supabase
SUPABASE_URL=https://your-project-id.supabase.co
SUPABASE_KEY=your-supabase-service-or-anon-key

# Gemini Vision OCR (OCR extraction only — never dosage math)
GEMINI_API_KEY=
GEMINI_MODEL=gemini-2.5-flash
OCR_MOCK_FALLBACK=true

# Telegram Bot API
TELEGRAM_BOT_TOKEN=
TELEGRAM_DOCTOR_CHAT_ID=
TELEGRAM_CAREGIVER_CHAT_ID=
TELEGRAM_VOLUNTEER_CHAT_ID=
TELEGRAM_DRY_RUN=true

# App Settings
APP_ENV=development
LOW_STOCK_THRESHOLD_DAYS=3
CORS_ALLOW_ORIGINS=*
```

### Frontend (`frontend/.env`)
```env
VITE_API_BASE_URL=http://localhost:8000/api/v1
```
