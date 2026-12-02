"""Serve the separate customer website with FraudBridge's existing intake API."""
import argparse
import os
import secrets
import sys
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.datastructures import MutableHeaders
from starlette.types import ASGIApp, Receive, Scope, Send

from run_local_backend import BUNDLED_CORE, DESKTOP_BACKEND, LOCAL_DIR, ROOT, find_core


BUILD = ROOT / "customer-portal" / "dist"
CUSTOMER_ENDPOINTS = frozenset({
    "/api/customer/reports",
    "/api/customer/reports/status",
    "/api/customer/reports/evidence",
    "/api/customer/reports/result",
})
MAX_REQUEST_BYTES = 26 * 1024 * 1024


class CustomerBoundary:
    def __init__(self, app: ASGIApp):
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send):
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        request = Request(scope)
        path = request.url.path
        api = path == "/api" or path.startswith("/api/")

        async def secure_send(message):
            if message["type"] == "http.response.start":
                headers = MutableHeaders(scope=message)
                headers["Referrer-Policy"] = "no-referrer"
                headers["X-Content-Type-Options"] = "nosniff"
                headers["Content-Security-Policy"] = (
                    "default-src 'self'; base-uri 'none'; object-src 'none'; "
                    "frame-ancestors 'none'; form-action 'self'"
                )
                if api:
                    headers["Cache-Control"] = "no-store"
            await send(message)

        if not api:
            await self.app(scope, receive, secure_send)
            return

        rejection = self.reject_api_request(request)
        if rejection is not None:
            await rejection(scope, receive, secure_send)
            return

        received = 0

        async def limited_receive():
            nonlocal received
            message = await receive()
            received += len(message.get("body", b""))
            if received > MAX_REQUEST_BYTES:
                raise HTTPException(413, "The request exceeds the upload limit.")
            return message

        await self.app(scope, limited_receive, secure_send)

    @staticmethod
    def reject_api_request(request: Request):
        if request.url.path not in CUSTOMER_ENDPOINTS:
            return JSONResponse({"detail": "Not found."}, status_code=404)
        if request.method != "POST":
            return JSONResponse({"detail": "Method not allowed."}, status_code=405, headers={"Allow": "POST"})
        origin = request.headers.get("origin")
        site = request.headers.get("sec-fetch-site")
        if ((origin and origin != f"{request.url.scheme}://{request.url.netloc}")
                or site not in (None, "same-origin", "none")):
            return JSONResponse({"detail": "Open FraudBridge to submit this request."}, status_code=403)
        length = request.headers.get("content-length")
        if length is not None:
            if not length.isascii() or not length.isdecimal():
                return JSONResponse({"detail": "Invalid request length."}, status_code=400)
            if len(length) > 10 or int(length) > MAX_REQUEST_BYTES:
                return JSONResponse({"detail": "The request exceeds the upload limit."}, status_code=413)
        return None


def create_customer_app(backend_root: Path, data_dir: Path) -> FastAPI:
    database_path = data_dir / "fraudbridge.sqlite3"
    if not database_path.is_file():
        raise ValueError(f"Existing FraudBridge database not found at {database_path}")
    if not (BUILD / "index.html").is_file():
        raise ValueError("Run bun run build:customer to build the customer website.")

    sys.path.insert(0, str(backend_root))
    from backend.core.database import Database, SCHEMA_VERSION
    from backend.core.settings import Settings
    from backend.core.storage import LocalStorage, S3Storage
    from backend.models.records import customer_view
    from backend.routers import customer
    from backend.schemas.core import LookupInput
    from backend.services.intake import lookup

    database = Database(database_path)
    with database.session() as connection:
        version = connection.execute("PRAGMA user_version").fetchone()[0]
        if version != SCHEMA_VERSION:
            raise ValueError("The FraudBridge database must be initialized by the internal backend first.")

    settings = Settings(
        staff_key=secrets.token_urlsafe(32),
        data_dir=data_dir,
        s3_bucket=os.environ.get("FB_S3_BUCKET") or None,
        s3_prefix=os.environ.get("FB_S3_PREFIX", "fraudbridge"),
        s3_endpoint_url=os.environ.get("FB_S3_ENDPOINT_URL") or None,
        run_analysis_worker=False,
    )
    app = FastAPI(title="FraudBridge Reporting", docs_url=None, redoc_url=None, openapi_url=None, redirect_slashes=False)
    app.state.database = database
    app.state.storage = S3Storage(settings) if settings.s3_bucket else LocalStorage(data_dir / "images")
    app.add_middleware(CustomerBoundary)
    app.include_router(customer.router)

    @app.post("/api/customer/reports/result")
    def report_result(payload: LookupInput):
        with database.session(snapshot=True) as connection:
            report = lookup(connection, payload.lookup_code)
            evaluation = connection.execute(
                """SELECT created_at FROM audit_logs
                   WHERE (report_id = :report_id AND action IN ('report_triaged', 'evidence_requested'))
                      OR (case_id = :case_id AND action = 'reports_grouped' AND EXISTS (
                             SELECT 1 FROM json_each(details, '$.report_ids') WHERE value = :report_id
                         ))
                   ORDER BY created_at, id LIMIT 1""",
                {"report_id": report["id"], "case_id": report["case_id"]},
            ).fetchone()
            response = None
            if report["status"] == "resolved":
                closed_case = connection.execute(
                    "SELECT resolution, closed_at FROM cases WHERE id = ? AND status = 'closed'",
                    (report["case_id"],),
                ).fetchone()
                if closed_case and closed_case["closed_at"] and (closed_case["resolution"] or "").strip():
                    response = {"message": closed_case["resolution"], "updated_at": closed_case["closed_at"]}
            return {
                **customer_view(report),
                "id": report["id"],
                "received_at": report["created_at"],
                "evaluation_started_at": evaluation["created_at"] if evaluation else None,
                "response": response,
            }

    app.mount("/", StaticFiles(directory=BUILD, html=True), name="customer")
    return app


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--backend-root", type=Path, help="Hiếu checkout or its Web_phase1 directory")
    parser.add_argument("--data-dir", type=Path, help="Directory containing the same SQLite database used by Report Hub")
    parser.add_argument("--port", type=int, default=5174, help="Customer server port")
    args = parser.parse_args()

    try:
        root = args.backend_root or (DESKTOP_BACKEND if DESKTOP_BACKEND.is_dir() else BUNDLED_CORE)
        backend_root = find_core(root)
        data_dir = args.data_dir or Path(os.getenv("FB_DATA_DIR") or LOCAL_DIR / "sample")
        app = create_customer_app(backend_root, data_dir.expanduser().resolve())
    except ValueError as error:
        parser.error(str(error))

    import uvicorn

    uvicorn.run(app, host="127.0.0.1", port=args.port, access_log=False)


if __name__ == "__main__":
    main()
