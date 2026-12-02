import json
import sqlite3

from fastapi import HTTPException

from backend.core.database import audit, utc_now
from backend.models.records import entity_view, record_id, report_view


RISK_QUERY = """
WITH duplicate_pairs AS MATERIALIZED (
    SELECT left_report_id, right_report_id FROM report_duplicate_pairs
), duplicate_reports AS (
    SELECT left_report_id AS id FROM duplicate_pairs
    UNION SELECT right_report_id FROM duplicate_pairs
), scored AS (
    SELECT r.*, 45 * r.urgent AS urgency_points,
        CASE WHEN r.amount_vnd >= :high_amount THEN 30 ELSE 0 END AS amount_points,
        CASE WHEN EXISTS (
            SELECT 1 FROM entities e JOIN blacklist b USING (kind, normalized_value, issuer)
            WHERE e.report_id = r.id AND e.verified = 1 AND e.role = 'suspect' AND b.case_id IS NOT r.case_id
        ) THEN 25 ELSE 0 END AS blacklist_points,
        d.id IS NOT NULL AS possible_duplicate
    FROM reports r LEFT JOIN duplicate_reports d ON d.id = r.id
), totals AS (
    SELECT scored.*, urgency_points + amount_points + blacklist_points AS risk_score FROM scored
), ranked AS (
    SELECT totals.*, CASE WHEN risk_score >= 45 THEN '01' WHEN risk_score >= 25 THEN '02' ELSE '03' END AS priority
    FROM totals
)
"""


def get_report(connection: sqlite3.Connection, report_id: str, *, writable: bool = False) -> sqlite3.Row:
    row = connection.execute("SELECT * FROM reports WHERE id = ?", (report_id,)).fetchone()
    if row is None:
        raise HTTPException(404, detail="Report not found.")
    if writable and row["status"] == "resolved":
        raise HTTPException(409, detail="Resolved report is read-only.")
    return row


def inbox(
    connection: sqlite3.Connection, high_amount: int, *, report_id=None, case_id=None,
    source=None, status=None, priority=None, duplicates_only=False, q=None, limit=50, offset=0,
    newest_first=False, analyzed_only=False,
) -> tuple[list[dict], int]:
    where = []
    parameters = {"high_amount": high_amount, "limit": limit, "offset": offset}
    for field, value in {"id": report_id, "case_id": case_id, "source": source,
                         "status": status, "priority": priority}.items():
        if value is not None:
            where.append(f"{field} = :{field}")
            parameters[field] = value
    if duplicates_only:
        where.append("possible_duplicate = 1")
    if analyzed_only:
        where.append("analysis_json IS NOT NULL")
    if q:
        where.append("""(
            instr(casefold(description), casefold(:q)) > 0
            OR instr(casefold(source_ref), casefold(:q)) > 0
            OR instr(casefold(transaction_ref), casefold(:q)) > 0
            OR instr(id, casefold(:q)) > 0
        )""")
        parameters["q"] = q
    filters = " WHERE " + " AND ".join(where) if where else ""
    total = connection.execute(RISK_QUERY + "SELECT count(*) FROM ranked" + filters, parameters).fetchone()[0]
    ordering = "created_at DESC, id" if newest_first else "risk_score DESC, created_at DESC, id"
    records = connection.execute(
        RISK_QUERY + "SELECT * FROM ranked" + filters + f" ORDER BY {ordering} LIMIT :limit OFFSET :offset",
        parameters,
    )
    items = []
    for row in records:
        item = report_view(row)
        item["possible_duplicate"] = bool(row["possible_duplicate"])
        item["risk_factors"] = {
            "urgency": item.pop("urgency_points"),
            "high_amount": item.pop("amount_points"),
            "prior_blacklist": item.pop("blacklist_points"),
        }
        items.append(item)
    return items, total


def missing_fields(transaction_ref: str | None, amount_vnd: int | None, has_images: bool) -> list[str]:
    fields = ((transaction_ref, "mã giao dịch"), (amount_vnd is not None, "số tiền"), (has_images, "ảnh bằng chứng"))
    return [name for present, name in fields if not present]


def analysis_state(connection: sqlite3.Connection, report_id: str) -> str | None:
    row = connection.execute(
        "SELECT state FROM analysis_jobs WHERE report_id = ?", (report_id,),
    ).fetchone()
    return row["state"] if row else None


def report_detail(connection: sqlite3.Connection, report_id: str, high_amount: int) -> dict:
    items, _ = inbox(connection, high_amount, report_id=report_id, limit=1)
    if not items:
        raise HTTPException(404, detail="Report not found.")
    duplicates = connection.execute(
        """SELECT d.id FROM report_duplicate_pairs p
           JOIN reports d ON d.id = CASE WHEN p.left_report_id = :id THEN p.right_report_id ELSE p.left_report_id END
           WHERE p.left_report_id = :id OR p.right_report_id = :id
           ORDER BY d.created_at, d.id LIMIT 100""",
        {"id": report_id},
    )
    events = [
        {**dict(event), "details": json.loads(event["details"])}
        for event in connection.execute("SELECT * FROM audit_logs WHERE report_id = ? ORDER BY id", (report_id,))
    ]
    receipt = next((event["details"] for event in events if event["action"] == "report_received"), {})
    item = items[0]
    missing = missing_fields(item["transaction_ref"], item["amount_vnd"], bool(item["attachments"]))
    return {
        **item,
        "analysis": json.loads(get_report(connection, report_id)["analysis_json"] or "null"),
        "analysis_state": analysis_state(connection, report_id) if item["status"] != "resolved" else None,
        "completeness": {"state": "needs_info" if missing else "ready", "missing": missing},
        "submitted_amount_vnd": receipt.get("amount_vnd"),
        "submitted_amount_known": "amount_vnd" in receipt,
        "possible_duplicate_ids": [item["id"] for item in duplicates],
        "entities": [
            entity_view(entity) for entity in connection.execute(
                "SELECT * FROM entities WHERE report_id = ? ORDER BY id", (report_id,)
            )
        ],
        "audit": events,
    }


def triage(connection: sqlite3.Connection, report_id: str, urgent: bool, amount_vnd: int | None, actor: str) -> None:
    row = get_report(connection, report_id, writable=True)
    if amount_vnd is None:
        amount_vnd = row["amount_vnd"]
    if row["status"] == "received" or row["urgent"] != urgent or row["amount_vnd"] != amount_vnd:
        connection.execute(
            "UPDATE reports SET urgent = ?, amount_vnd = ?, status = 'in_review', updated_at = ? WHERE id = ?",
            (urgent, amount_vnd, utc_now(), report_id),
        )
        audit(
            connection, "report_triaged", actor, report_id=report_id, case_id=row["case_id"],
            details={"urgent": urgent, "amount_vnd": amount_vnd},
        )


def request_evidence(connection: sqlite3.Connection, report_id: str, message: str, actor: str) -> None:
    row = get_report(connection, report_id, writable=True)
    if row["evidence_request"] != message:
        request_id = record_id()
        connection.execute(
            """UPDATE reports SET evidence_request = ?, evidence_request_id = ?, status = 'in_review',
                                  updated_at = ? WHERE id = ?""",
            (message, request_id, utc_now(), report_id),
        )
        audit(
            connection, "evidence_requested", actor, report_id=report_id, case_id=row["case_id"],
            details={"message": message, "request_id": request_id},
        )
