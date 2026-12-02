import hashlib
import json
import secrets
import sqlite3
from dataclasses import asdict
from uuid import UUID

from fastapi import HTTPException

from backend.core.database import Database, audit, utc_now
from backend.core.storage import ImageUpload, Storage, discard, store
from backend.models.records import attachments, customer_view, record_id
from backend.schemas.core import ReportInput, Source
from backend.services.analysis_jobs import enqueue


def digest(data: object) -> str:
    encoded = json.dumps(data, ensure_ascii=False, sort_keys=True).encode()
    return hashlib.sha256(encoded).hexdigest()


def idempotency_key(value: str | None, scope: str) -> str | None:
    if value is None:
        return None
    try:
        key = UUID(value)
    except ValueError as exc:
        raise HTTPException(422, detail="Idempotency-Key must be a UUID v4.") from exc
    if key.version != 4:
        raise HTTPException(422, detail="Idempotency-Key must be a UUID v4.")
    return f"{scope}:{key}"


def existing_report(connection, source, source_ref, key, request_digest):
    rows = connection.execute(
        """SELECT * FROM reports WHERE source = ? AND (source_ref = ? OR dedup_key = ?)""",
        (source, source_ref, key),
    ).fetchall()
    if len(rows) > 1 or (rows and rows[0]["request_digest"] != request_digest):
        raise HTTPException(409, detail="This source reference or request key is already in use.")
    return rows[0] if rows else None


def submit(
    db: Database,
    storage: Storage,
    report: ReportInput,
    images: list[ImageUpload],
    *,
    source: Source,
    actor: str,
    source_ref: str | None = None,
    origin_ref: str | None = None,
    key: str | None = None,
) -> tuple[dict, bool]:
    checksums = sorted(item.attachment.sha256 for item in images)
    request_digest = digest([report.model_dump(), source_ref, origin_ref, checksums])
    duplicate_digest = digest([" ".join(report.description.casefold().split()), report.transaction_ref, checksums])
    with db.session() as connection:
        previous = existing_report(connection, source, source_ref, key, request_digest)
        if previous is not None:
            return {"id": previous["id"], **customer_view(previous)}, False

    store(storage, images)
    created = False
    try:
        with db.session(write=True) as connection:
            row = existing_report(connection, source, source_ref, key, request_digest)
            if row is not None:
                return {"id": row["id"], **customer_view(row)}, False

            report_id = record_id()
            now = utc_now()
            row = connection.execute(
                """INSERT INTO reports(
                       id, lookup_code, source, source_ref, origin_ref, dedup_key, request_digest,
                       duplicate_digest, description, transaction_ref, amount_vnd, attachments, created_at, updated_at
                   ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *""",
                (
                    report_id, secrets.token_urlsafe(24), source, source_ref, origin_ref, key, request_digest,
                    duplicate_digest, report.description, report.transaction_ref, report.amount_vnd,
                    json.dumps([asdict(item.attachment) for item in images]), now, now,
                ),
            ).fetchone()
            enqueue(connection, report_id)
            audit(connection, "report_received", actor, report_id=report_id,
                  details={"source": source, "amount_vnd": report.amount_vnd})
        created = True
        return {"id": row["id"], **customer_view(row)}, True
    finally:
        if not created:
            discard(storage, images)


def lookup(connection: sqlite3.Connection, code: str) -> sqlite3.Row:
    row = connection.execute("SELECT * FROM reports WHERE lookup_code = ?", (code,)).fetchone()
    if row is None:
        raise HTTPException(404, detail="Report not found.")
    return row


def tracking_result(connection: sqlite3.Connection, code: str) -> dict:
    row = lookup(connection, code)
    started = connection.execute(
        """SELECT min(a.created_at) FROM audit_logs a
           WHERE (a.report_id = :report AND a.action IN ('report_triaged', 'evidence_requested'))
              OR (a.case_id = :case AND a.action = 'reports_grouped' AND EXISTS (
                  SELECT 1 FROM json_each(a.details, '$.report_ids') j WHERE j.value = :report
              ))""",
        {"report": row["id"], "case": row["case_id"]},
    ).fetchone()[0]
    response = None
    if row["status"] == "resolved" and row["case_id"]:
        published = connection.execute(
            """SELECT json_extract(details, '$.customer_response') AS message, created_at
               FROM audit_logs WHERE case_id = ? AND action = 'case_closed'
               ORDER BY id DESC LIMIT 1""",
            (row["case_id"],),
        ).fetchone()
        if published and published["message"]:
            response = {"message": published["message"], "updated_at": published["created_at"]}
    return {
        **customer_view(row), "id": row["id"], "received_at": row["created_at"],
        "evaluation_started_at": started, "response": response,
    }


def supplement(db: Database, storage: Storage, code: str, request_id: str, images: list[ImageUpload]) -> dict:
    def additions(row: sqlite3.Row) -> list[ImageUpload]:
        existing = attachments(row)
        digests = {item.sha256 for item in existing}
        new = [item for item in images if item.attachment.sha256 not in digests]
        if new:
            if row["evidence_request_id"] != request_id:
                raise HTTPException(409, detail="This evidence request is no longer open.")
            if len(existing) + len(new) > 25:
                raise HTTPException(422, detail="Report already has the maximum number of images (25).")
        return new

    with db.session() as connection:
        row = lookup(connection, code)
        staged = additions(row)
        if not staged:
            if row["evidence_request_id"] == request_id:
                raise HTTPException(422, detail="Attach at least one new image.")
            return customer_view(row)

    store(storage, staged)
    committed = set()
    try:
        with db.session(write=True) as connection:
            row = lookup(connection, code)
            new = additions(row)
            if new:
                manifest = attachments(row) + [item.attachment for item in new]
                row = connection.execute(
                    """UPDATE reports SET attachments = ?, evidence_request = NULL,
                                          evidence_request_id = NULL, updated_at = ?
                       WHERE id = ? RETURNING *""",
                    (json.dumps([asdict(item) for item in manifest]), utc_now(), row["id"]),
                ).fetchone()
                enqueue(connection, row["id"], new_evidence=True)
                audit(
                    connection, "evidence_submitted", "customer", report_id=row["id"], case_id=row["case_id"],
                    details={"request_id": request_id, "attachment_ids": [item.attachment.id for item in new]},
                )
        committed = {item.attachment.id for item in new}
        return customer_view(row)
    finally:
        discard(storage, [item for item in staged if item.attachment.id not in committed])
