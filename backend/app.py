from fastapi import FastAPI, Request

from backend.core.database import Database
from backend.core.settings import Settings
from backend.core.storage import LocalStorage, S3Storage
from backend.routers import cases, customer, inbox


def mount_core(app: FastAPI, settings: Settings) -> None:
    database = Database(settings.data_dir / "fraudbridge.sqlite3")
    database.initialize()
    app.state.settings = settings
    app.state.database = database
    app.state.storage = S3Storage(settings) if settings.s3_bucket else LocalStorage(settings.data_dir / "images")

    @app.middleware("http")
    async def private_response(request: Request, call_next):
        response = await call_next(request)
        if request.url.path.startswith("/api/"):
            response.headers["Cache-Control"] = "no-store"
        return response

    app.include_router(customer.router)
    app.include_router(inbox.router)
    app.include_router(cases.router)


def create_app(settings: Settings | None = None) -> FastAPI:
    app = FastAPI(title="FraudBridge Core API", version="1.0.0")
    mount_core(app, settings or Settings.from_env())
    return app
