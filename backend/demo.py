import os
import secrets
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Annotated

from fastapi import Depends, HTTPException, Query, Request
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from fastapi.staticfiles import StaticFiles

from backend.app import create_app
from backend.core.dependencies import staff_actor
from backend.core.settings import Settings
from backend.demo_data import seed_demo
from backend.schemas.core import Identifier
from backend.schemas.responses import EntityList
from backend.services.inbox import get_report
from backend.services.intelligence import extract_identifiers
from backend.services.matching import replace_entities


WEB = Path(__file__).resolve().parent.parent / "web"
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
    seed_demo(app.state.database, app.state.storage)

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

    @app.post("/api/workspace/reports/{report_id}/extract", response_model=EntityList)
    def extract(report_id: Identifier, actor: Annotated[str, Depends(local_staff)]):
        with app.state.database.session(write=True) as connection:
            report = get_report(connection, report_id, writable=True)
            if connection.execute("SELECT 1 FROM entities WHERE report_id = ?", (report_id,)).fetchone():
                raise HTTPException(409, "Phản ánh đã có định danh. Mở lại để xem kết quả.")
            items = extract_identifiers(report["description"])
            return {"items": replace_entities(connection, report_id, items, actor)}

    app.mount("/", StaticFiles(directory=WEB, html=True), name="workspace")
    return app
