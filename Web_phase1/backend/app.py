import os
from contextlib import asynccontextmanager

from dotenv import load_dotenv
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address

from backend.core.database import Database
from backend.core.settings import Settings
from backend.core.storage import LocalStorage, S3Storage
from backend.routers import cases, customer, inbox, intelligence  # [AI Pipeline] thêm intelligence
from backend.services.analysis_jobs import run_worker

# [AI Pipeline] Nạp biến môi trường từ file .env (GEMINI_API_KEY, ALLOWED_ORIGINS...)
load_dotenv()

# [AI Pipeline] Khởi tạo limiter dùng chung (áp dụng riêng cho route AI để không ảnh hưởng test_core.py)
limiter = Limiter(key_func=get_remote_address)


def mount_core(app: FastAPI, settings: Settings) -> None:
    database = Database(settings.data_dir / "fraudbridge.sqlite3")
    database.initialize()
    app.state.settings = settings
    app.state.database = database
    app.state.storage = S3Storage(settings) if settings.s3_bucket else LocalStorage(settings.data_dir / "images")

    # [AI Pipeline] Gắn Rate Limiter handler
    app.state.limiter = limiter
    app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

    # [AI Pipeline] Cấu hình CORS cho Frontend
    allowed_origins = [
        origin.strip()
        for origin in os.getenv("ALLOWED_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",")
        if origin.strip()
    ]
    app.add_middleware(
        CORSMiddleware,
        allow_origins=allowed_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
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
    app.include_router(intelligence.router)  # [AI Pipeline] Gắn router AI

    @app.get("/health", tags=["System"])
    def health_check():
        return {"status": "ok", "service": "FraudBridge API"}


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or Settings.from_env()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        if settings.run_analysis_worker:
            with run_worker(app.state.database, app.state.storage, settings.high_amount_vnd):
                yield
        else:
            yield

    app = FastAPI(title="FraudBridge Core API", version="1.0.0", lifespan=lifespan)
    mount_core(app, settings)
    return app