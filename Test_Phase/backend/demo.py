import os
import secrets
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Annotated

from fastapi import Depends, HTTPException, Query, Request
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from backend.app import create_app
from backend.core.dependencies import staff_actor
from backend.core.settings import Settings
from backend.demo_data import seed_demo


ROOT = Path(__file__).resolve().parent.parent
WEB = ROOT / "web"
WORKSPACE_ASSETS = ROOT / "assets"
CUSTOMER_WEB = ROOT / "customer-portal" / "dist"
LINH_OPERATOR_WEB = ROOT / "operator-dist"
WORKSPACE_ENTRY_POINTS = frozenset({"/", "/index.html", "/app.js", "/views.js", "/styles.css"})
VIETNAM = timezone(timedelta(hours=7))
DEMO_ACTOR = "momo_demo"


def local_staff(request: Request) -> str:
    if request.client is None or request.client.host not in {"127.0.0.1", "::1"}:
        raise HTTPException(403, "Workspace demo chỉ chạy trên máy này.")
    if request.headers.get("X-FraudBridge-Demo") != "1":
        raise HTTPException(401, "Mở lại trang FraudBridge để tiếp tục.")
    return DEMO_ACTOR


def create_demo():
    data_dir = Path(os.environ.get("FB_DEMO_DATA_DIR", "data/web-demo"))
    app = create_app(Settings.from_env(
        staff_key=secrets.token_urlsafe(32), data_dir=data_dir, staff_actor=DEMO_ACTOR, allowed_origins=(),
    ))
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost"])
    app.dependency_overrides[staff_actor] = local_staff
    if os.environ.get("FB_DEMO_SEED", "1") == "1":
        seed_demo(app.state.database, app.state.storage)

    @app.middleware("http")
    async def local_origin(request: Request, call_next):
        origin = request.headers.get("origin")
        if request.url.path.startswith("/api/") and origin and origin != f"{request.url.scheme}://{request.url.netloc}":
            return JSONResponse({"detail": "Open FraudBridge to submit this request."}, status_code=403)
        response = await call_next(request)
        if request.url.path in WORKSPACE_ENTRY_POINTS:
            response.headers["Cache-Control"] = "no-cache"
        return response

    @app.get("/api/workspace/customer-intake", dependencies=[Depends(local_staff)])
    def customer_intake():
        with app.state.database.session() as connection:
            row = connection.execute(
                """SELECT id AS event_id, report_id FROM audit_logs
                   WHERE action = 'report_received' AND actor = 'customer' AND report_id IS NOT NULL
                   ORDER BY id DESC LIMIT 1""",
            ).fetchone()
        return dict(row) if row else {"event_id": 0, "report_id": None}

    @app.get("/api/workspace/overview", dependencies=[Depends(local_staff)])
    def overview(days: Annotated[int, Query(ge=7, le=30)] = 14):
        today = datetime.now(VIETNAM).date()
        first = today - timedelta(days=days - 1)
        with app.state.database.session(snapshot=True) as connection:
            statuses = {
                row["status"]: row["total"]
                for row in connection.execute("SELECT status, count(*) AS total FROM reports GROUP BY status")
            }
            period = connection.execute(
                """SELECT date(created_at, '+7 hours') AS day, source, count(*) AS total
                   FROM reports WHERE day BETWEEN ? AND ? GROUP BY day, source""",
                (first.isoformat(), today.isoformat()),
            ).fetchall()
        by_day = {(first + timedelta(days=offset)).isoformat(): 0 for offset in range(days)}
        sources = {}
        for row in period:
            by_day[row["day"]] += row["total"]
            sources[row["source"]] = sources.get(row["source"], 0) + row["total"]
        return {
            "statuses": statuses,
            "trend": [{"date": day, "total": count} for day, count in by_day.items()],
            "sources": sources,
        }

    if (CUSTOMER_WEB / "index.html").is_file():
        app.mount("/customer", StaticFiles(directory=CUSTOMER_WEB, html=True), name="customer-portal")
    else:
        @app.get("/customer/", include_in_schema=False)
        def customer_not_built():
            raise HTTPException(503, "Chạy npm ci và npm run build:customer rồi khởi động lại web.")

    if (LINH_OPERATOR_WEB / "index.html").is_file():
        app.mount("/operator", StaticFiles(directory=LINH_OPERATOR_WEB, html=True), name="linh-operator")
    else:
        @app.get("/operator/", include_in_schema=False)
        def operator_not_built():
            raise HTTPException(503, "Chạy npm.cmd run build:operator rồi khởi động lại web.")

    app.mount("/workspace-assets", StaticFiles(directory=WORKSPACE_ASSETS), name="workspace-assets")
    app.mount("/", StaticFiles(directory=WEB, html=True), name="workspace")
    return app


def main() -> None:
    from argparse import ArgumentParser
    from sys import stderr

    import uvicorn

    parser = ArgumentParser(description="Run the local FraudBridge demo.")
    parser.add_argument("--port", type=int, default=8001)
    parser.add_argument("--check-gemini", action="store_true", help="Test the configured models with synthetic text.")
    options = parser.parse_args()
    env_file = Path(".env")
    if env_file.is_file():
        from dotenv import load_dotenv

        load_dotenv(env_file)

    if options.check_gemini:
        from backend.ai.client import Gemini

        settings = Settings.from_env(staff_key=secrets.token_urlsafe(32))
        if settings.ai_provider != "gemini":
            parser.exit(1, "Gemini chưa bật. Điền GEMINI_API_KEY trong .env và kiểm tra FB_AI_PROVIDER.\n")
        gemini = Gemini(settings)
        probes = (
            (settings.gemini_model, lambda: gemini.precheck_report("Phản ánh giả lập về giao dịch.", ["amount"])),
            (settings.gemini_smart_model, lambda: gemini.ask_copilot(
                "Biên nhận ghi gì?", [{"quote": "Biên nhận mẫu ghi đã thanh toán."}], allow_fast_fallback=False,
            )),
            (settings.gemini_embed_model, lambda: gemini.find_similar_patterns(
                ["Phản ánh thử nghiệm", "Báo cáo mẫu"],
            )),
        )
        failures = False
        for model, probe in probes:
            try:
                probe()
            except Exception as error:
                code = getattr(error, "code", None)
                status = f"HTTP {code}" if isinstance(code, int) else type(error).__name__
                print(f"Gemini {model}: {status}.", file=stderr, flush=True)
                failures = True
            else:
                print(f"Gemini {model}: OK", flush=True)
        if failures:
            parser.exit(1)
        return

    uvicorn.run("backend.demo:create_demo", factory=True, host="127.0.0.1", port=options.port)


if __name__ == "__main__":
    main()
