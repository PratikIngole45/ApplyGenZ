# ApplyGenZ

**Resume First. Relevant Jobs Only. Smarter Applications.**

ApplyGenZ is an AI-powered resume-based job discovery, intelligent matching, and authorized application automation SaaS platform.

## Architecture

- **`backend/`**: FastAPI modular monolith, SQLAlchemy 2.0 (27 normalized tables + Alembic migrations), two-stage relevance engine, PDF/DOCX resume parser, Celery + Redis bulk apply worker, and security hardening.
- **`frontend/`**: Next.js 15, TypeScript, Tailwind CSS v4, TanStack Query, and Recharts.
- **`infra/`**: Dockerfiles and `docker-compose.yml` (PostgreSQL + pgvector, Redis, FastAPI, Celery worker, Next.js).

## Local Quickstart

### Backend
```powershell
cd backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

### Frontend
```powershell
cd frontend
npm run dev
```

### Automated Tests
```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -v
```
