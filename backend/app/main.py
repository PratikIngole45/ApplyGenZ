import logging
import time
import uuid
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from sqlalchemy import text

from app.core.config import settings
from app.core.database import Base, engine
from app.core.metrics import get_p95_summary, record_latency
from app.core.rate_limit import rate_limit_dependency
import app.models  # noqa: F401 - register all SQLAlchemy models
from app.modules.admin.router import router as admin_router
from app.modules.ai_assistant.router import router as assistant_router
from app.modules.applications.router import router as applications_router
from app.modules.auth.router import router as auth_router
from app.modules.bulk_apply.router import router as bulk_router
from app.modules.jobs.router import router as jobs_router
from app.modules.notifications.router import router as notifications_router
from app.modules.profiles.router import router as profiles_router
from app.modules.resumes.router import router as resumes_router

logger = logging.getLogger("applygenz.api")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    if settings.ENV in ("development", "test"):
        Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(
    title=settings.APP_NAME,
    version="0.1.0",
    openapi_url=None if settings.ENV == "production" else f"{settings.API_V1_PREFIX}/openapi.json",
    docs_url=None if settings.ENV == "production" else f"{settings.API_V1_PREFIX}/docs",
    redoc_url=None,
    dependencies=[Depends(rate_limit_dependency)],
    lifespan=lifespan,
)


@app.middleware("http")
async def request_observability_middleware(request: Request, call_next):
    request_id = str(uuid.uuid4())
    start = time.perf_counter()
    response = await call_next(request)
    elapsed_ms = round((time.perf_counter() - start) * 1000, 2)
    record_latency(request.url.path, elapsed_ms)
    response.headers["X-Request-ID"] = request_id
    response.headers["X-Process-Time-Ms"] = str(elapsed_ms)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    response.headers["Content-Security-Policy"] = "default-src 'self'"
    if settings.ENV == "production":
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    logger.info("%s %s -> %s (%sms) [%s]", request.method, request.url.path, response.status_code, elapsed_ms, request_id)
    return response

app.add_middleware(GZipMiddleware, minimum_size=500)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_origin_regex=r"^chrome-extension://[a-z]{32}$",
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)


@app.get(f"{settings.API_V1_PREFIX}/health", tags=["System"])
def health_check():
    db_ok = True
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
    except Exception:
        db_ok = False
    return {
        "status": "ok" if db_ok else "degraded",
        "service": settings.APP_NAME,
        "env": settings.ENV,
        "database": "connected" if db_ok else "unavailable",
    }


@app.get(f"{settings.API_V1_PREFIX}/health/metrics", tags=["System"])
def health_metrics():
    from app.modules.job_sources.adapters import get_breaker_states

    return {
        "p95_latency": get_p95_summary(),
        "circuit_breakers": get_breaker_states(),
    }


app.include_router(auth_router, prefix=settings.API_V1_PREFIX)
app.include_router(profiles_router, prefix=settings.API_V1_PREFIX)
app.include_router(resumes_router, prefix=settings.API_V1_PREFIX)
app.include_router(jobs_router, prefix=settings.API_V1_PREFIX)
app.include_router(applications_router, prefix=settings.API_V1_PREFIX)
app.include_router(bulk_router, prefix=settings.API_V1_PREFIX)
app.include_router(assistant_router, prefix=settings.API_V1_PREFIX)
app.include_router(notifications_router, prefix=settings.API_V1_PREFIX)
app.include_router(admin_router, prefix=settings.API_V1_PREFIX)
