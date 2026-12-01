from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from backend.ai.client import Gemini, fallback
from backend.core.database import Database
from backend.core.rate_limit import PreCheckLimit
from backend.core.settings import Settings
from backend.core.storage import LocalStorage, S3Storage
from backend.routers import cases, customer, inbox
from backend.services.analysis_jobs import run_worker


def mount_core(app: FastAPI, settings: Settings) -> None:
    database = Database(settings.data_dir / "fraudbridge.sqlite3")
    database.initialize()
    app.state.settings = settings
    app.state.database = database
    app.state.storage = S3Storage(settings) if settings.s3_bucket else LocalStorage(settings.data_dir / "images")
    app.state.ai = (
        fallback(lambda: Gemini(settings), None)
        if settings.ai_provider == "gemini" and settings.gemini_api_key and not settings.gemini_api_key.startswith("dien_api_key")
        else None
    )
    app.state.precheck_limit = PreCheckLimit()

    if settings.allowed_origins:
        app.add_middleware(
            CORSMiddleware, allow_origins=settings.allowed_origins,
            allow_methods=["GET", "POST", "PUT", "PATCH"],
            allow_headers=["X-Staff-Key", "Content-Type", "Idempotency-Key"],
            expose_headers=["Content-Disposition"],
        )

    @app.middleware("http")
    async def private_response(request: Request, call_next):
        response = await call_next(request)
        if request.url.path.startswith("/api/"):
            response.headers["Cache-Control"] = "no-store"
        return response

    app.include_router(customer.router)
    app.include_router(inbox.router)
    app.include_router(cases.router)

    @app.get("/health", tags=["System"])
    def health():
        return {"status": "ok", "ai_provider": "gemini" if app.state.ai else "local"}


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or Settings.from_env()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        if settings.run_analysis_worker:
            with run_worker(app.state.database, app.state.storage, settings.high_amount_vnd, ai=app.state.ai):
                yield
        else:
            yield

    app = FastAPI(
        title="FraudBridge Core API", version="1.0.0", lifespan=lifespan,
        docs_url="/docs" if settings.expose_docs else None,
        redoc_url="/redoc" if settings.expose_docs else None,
        openapi_url="/openapi.json" if settings.expose_docs else None,
    )
    mount_core(app, settings)
    return app
