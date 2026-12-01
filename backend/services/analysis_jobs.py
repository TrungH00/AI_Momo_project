import json
import logging
import sqlite3
from contextlib import contextmanager
from datetime import UTC, datetime, timedelta
from threading import Event, Thread
from uuid import uuid4

from backend.ai.client import Gemini
from backend.core.database import Database, utc_now
from backend.core.storage import Storage
from backend.services.inbox import RISK_QUERY
from backend.services.intelligence import analyze_report


logger = logging.getLogger(__name__)
ATTEMPTS = 3
LEASE_SECONDS = 15 * 60


def later(seconds: int) -> str:
    return (datetime.now(UTC) + timedelta(seconds=seconds)).isoformat(timespec="milliseconds")


def enqueue(connection: sqlite3.Connection, report_id: str, *, new_evidence: bool = False) -> str:
    connection.execute(
        """INSERT INTO analysis_jobs(report_id, state, available_at) VALUES (?, 'queued', ?)
           ON CONFLICT(report_id) DO UPDATE SET
               state = CASE WHEN state = 'running' THEN state ELSE 'queued' END,
               revision = revision + 1, attempts = 0, available_at = excluded.available_at
           WHERE state IN ('done', 'failed') OR ?""",
        (report_id, utc_now(), new_evidence),
    )
    return connection.execute("SELECT state FROM analysis_jobs WHERE report_id = ?", (report_id,)).fetchone()[0]


def batch_status(connection: sqlite3.Connection, report_ids: list[str], *, submit: bool = False) -> dict:
    ids = list(dict.fromkeys(report_ids))
    slots = ", ".join("?" for _ in ids)
    records = {
        row["id"]: row for row in connection.execute(
            f"""SELECT r.id, r.source_ref, r.description, r.status, j.state,
                       r.analysis_json IS NOT NULL AS analyzed
                FROM reports r LEFT JOIN analysis_jobs j ON j.report_id = r.id
                WHERE r.id IN ({slots})""",
            ids,
        )
    }
    items = []
    comparable = []
    for report_id in ids:
        row = records.get(report_id)
        item = {"id": report_id, "state": "missing"}
        if row is not None:
            state = row["state"] or ("done" if row["analyzed"] else "idle")
            if row["status"] == "resolved":
                state = "resolved"
            elif submit:
                state = enqueue(connection, report_id)
            if state == "done" or (state == "resolved" and row["analyzed"]):
                comparable.append(report_id)
            item.update(source_ref=row["source_ref"], title=row["description"].strip().partition("\n")[0][:120],
                        state=state)
        items.append(item)

    links = []
    if len(comparable) > 1:
        selected = ", ".join("?" for _ in comparable)
        rows = connection.execute(
            f"""SELECT l.left_report_id, l.right_report_id, l.link_type,
                       json_group_array(DISTINCT e.kind) FILTER (WHERE e.kind IS NOT NULL) AS evidence_kinds
                FROM visible_report_links l LEFT JOIN entities e ON e.id = l.left_entity_id
                WHERE l.left_report_id IN ({selected}) AND l.right_report_id IN ({selected})
                GROUP BY l.left_report_id, l.right_report_id, l.link_type
                ORDER BY l.link_type, l.left_report_id, l.right_report_id""",
            comparable + comparable,
        )
        links = [dict(row, evidence_kinds=sorted(json.loads(row["evidence_kinds"]))) for row in rows]
    return {"items": items, "links": links}


def claim(db: Database, high_amount: int) -> sqlite3.Row | None:
    now = utc_now()
    with db.session() as connection:
        ready = connection.execute(
            """SELECT 1 FROM analysis_jobs j JOIN reports r ON r.id = j.report_id
               WHERE (j.state = 'queued' AND j.available_at <= ? AND r.status <> 'resolved')
                  OR (j.state = 'running' AND j.lease_until <= ?) LIMIT 1""", (now, now),
        ).fetchone()
        if not ready:
            return None
    with db.session(write=True) as connection:
        connection.execute(
            """UPDATE analysis_jobs SET state = CASE WHEN attempts >= ? THEN 'failed' ELSE 'queued' END,
                                        lease_until = NULL, claim_token = NULL
               WHERE state = 'running' AND lease_until <= ?""", (ATTEMPTS, now),
        )
        if connection.execute("SELECT 1 FROM analysis_jobs WHERE state = 'running'").fetchone():
            return None
        job = connection.execute(
            RISK_QUERY + """SELECT j.report_id FROM analysis_jobs j JOIN ranked r ON r.id = j.report_id
                             WHERE j.state = 'queued' AND j.available_at <= :now AND r.status <> 'resolved'
                             ORDER BY r.priority, r.created_at, r.id LIMIT 1""",
            {"high_amount": high_amount, "now": now},
        ).fetchone()
        if job is None:
            return None
        return connection.execute(
            """UPDATE analysis_jobs SET state = 'running', attempts = attempts + 1, lease_until = ?, claim_token = ?
               WHERE report_id = ? RETURNING report_id, attempts, revision, claim_token""",
            (later(LEASE_SECONDS), uuid4().hex, job["report_id"]),
        ).fetchone()


def finish(db: Database, job: sqlite3.Row, *, failed: bool) -> None:
    with db.session(write=True) as connection:
        current = connection.execute(
            """SELECT j.revision, r.status FROM analysis_jobs j JOIN reports r ON j.report_id = r.id
               WHERE j.report_id = ? AND j.claim_token = ?""", (job["report_id"], job["claim_token"]),
        ).fetchone()
        if current is None:
            return
        changed = current["revision"] != job["revision"]
        state, delay = "done", 0
        if current["status"] != "resolved":
            if changed:
                state = "queued"
            elif failed:
                state = "queued" if job["attempts"] < ATTEMPTS else "failed"
                delay = 2 ** job["attempts"]
        connection.execute(
            """UPDATE analysis_jobs SET state = ?, claim_token = NULL, lease_until = NULL, available_at = ?
               WHERE report_id = ?""", (state, later(delay), job["report_id"]),
        )


def process_one(db: Database, storage: Storage, high_amount: int, *, ai: Gemini | None = None) -> bool:
    job = claim(db, high_amount)
    if job is None:
        return False
    failed = False
    try:
        analyze_report(
            db, storage, job["report_id"], "analysis_worker", high_amount,
            claim_token=job["claim_token"], ai=ai,
        )
    except Exception:
        failed = True
        logger.warning("Background analysis failed for report %s", job["report_id"])
    finish(db, job, failed=failed)
    return True


@contextmanager
def run_worker(db: Database, storage: Storage, high_amount: int, *, ai: Gemini | None = None):
    stop = Event()

    def drain():
        while not stop.is_set():
            try:
                if process_one(db, storage, high_amount, ai=ai):
                    continue
            except Exception:
                logger.exception("The analysis queue will be checked again")
            stop.wait(.5)

    thread = Thread(target=drain, name="fraudbridge-analysis", daemon=True)
    thread.start()
    try:
        yield
    finally:
        stop.set()
        thread.join(timeout=2)
