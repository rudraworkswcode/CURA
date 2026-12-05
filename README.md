# CURA — Excipient-First Elder Care & Vitals-Driven Medication Co-Pilot

Source-of-truth specifications live in [`docs/`](docs/): `PRD.md`, `Architecture.md`, `Tech-stack.md`, `User-Flow.md`, `Criteria.md`, and `Sample Data.md`.

## Quick Start

### 1. Database (Optional for Local Demo — Uses Seeded Memory Fallback if Unset)
Run `backend/supabase_schema.sql` in your Supabase SQL Editor, then copy `backend/.env.example` to `backend/.env` and fill `SUPABASE_URL` and `SUPABASE_KEY`.

### 2. Backend (FastAPI + OpenAPI `/docs`)
```powershell
cd backend
.\.venv\Scripts\uvicorn.exe app.main:app --reload --port 8000
```
- Swagger / OpenAPI handoff docs: `http://localhost:8000/docs`
- Run tests: `.\.venv\Scripts\pytest.exe -v`

### 3. Frontend (React + Vite + Tailwind CSS)
```powershell
cd frontend
npm install
npm run dev
```
- Web UI: `http://localhost:5173`
- Note: Place `DESIGN.md` in the project root and update CSS tokens in `frontend/src/index.css` to lock final visual styling.
