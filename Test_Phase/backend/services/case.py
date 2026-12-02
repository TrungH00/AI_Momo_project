import json
import sqlite3

from fastapi import HTTPException

from backend.core.database import audit, utc_now
from backend.models.records import record_id
from backend.schemas.core import CloseCase
from backend.services.inbox import get_report, inbox


def get_case(connection: sqlite3.Connection, case_id: str, *, writable: bool = False) -> sqlite3.Row:
    row = connection.execute("SELECT * FROM cases WHERE id = ?", (case_id,)).fetchone()
    if row is None:
        raise HTTPException(404, detail="Case not found.")
    if writable and row["status"] == "closed":
        raise HTTPException(409, detail="Case is already closed.")
    return row


def case_detail(connection: sqlite3.Connection, case_id: str, high_amount: int) -> dict:
    case = get_case(connection, case_id)
    reports, _ = inbox(connection, high_amount, case_id=case_id, limit=100)
    return {
        **dict(case), "reports": reports,
        "blacklist": [
            dict(row) for row in connection.execute(
                "SELECT * FROM blacklist WHERE case_id = ? ORDER BY kind, normalized_value, issuer", (case_id,)
            )
        ],
        "audit": [
            {**dict(row), "details": json.loads(row["details"])}
            for row in connection.execute(
                """SELECT * FROM audit_logs WHERE case_id = ? OR report_id IN (
                       SELECT id FROM reports WHERE case_id = ?
                   ) ORDER BY id""",
                (case_id, case_id),
            )
        ],
    }


def add_reports(connection: sqlite3.Connection, case_id: str, report_ids: list[str], actor: str) -> None:
    get_case(connection, case_id, writable=True)
    added = []
    now = utc_now()
    for report_id in dict.fromkeys(report_ids):
        report = get_report(connection, report_id, writable=True)
        if report["case_id"] == case_id:
            continue
        if report["case_id"] is not None:
            raise HTTPException(409, detail="A selected report belongs to another case.")
        connection.execute(
            "UPDATE reports SET case_id = ?, status = 'in_review', updated_at = ? WHERE id = ?",
            (case_id, now, report_id),
        )
        added.append(report_id)
    total = connection.execute("SELECT count(*) FROM reports WHERE case_id = ?", (case_id,)).fetchone()[0]
    if total > 100:
        raise HTTPException(422, detail="A case can contain up to 100 reports.")
    if added:
        audit(connection, "reports_grouped", actor, case_id=case_id, details={"report_ids": added})


def create_case(connection: sqlite3.Connection, title: str, report_ids: list[str], actor: str) -> str:
    case_id = record_id()
    connection.execute("INSERT INTO cases(id, title, created_at) VALUES (?, ?, ?)", (case_id, title, utc_now()))
    audit(connection, "case_created", actor, case_id=case_id)
    add_reports(connection, case_id, report_ids, actor)
    return case_id


def close_single_report(connection: sqlite3.Connection, report_id: str, decision: CloseCase, actor: str) -> None:
    report = get_report(connection, report_id)
    case_id = report["case_id"]
    if case_id is None:
        title = report["description"].strip().splitlines()[0][:160].rstrip()
        case_id = create_case(connection, title, [report_id], actor)
    else:
        member_count = connection.execute("SELECT count(*) FROM reports WHERE case_id = ?", (case_id,)).fetchone()[0]
        if report["status"] != "resolved" or member_count != 1:
            raise HTTPException(409, detail="Phản ánh đã vào hồ sơ. Mở hồ sơ để xử lý.")

    close_case(connection, case_id, decision, actor)


def close_case(connection: sqlite3.Connection, case_id: str, decision: CloseCase, actor: str) -> None:
    case = get_case(connection, case_id)
    entity_ids = sorted(set(decision.blacklist_entity_ids))
    if case["status"] == "closed":
        prior = connection.execute(
            "SELECT details FROM audit_logs WHERE case_id = ? AND action = 'case_closed' ORDER BY id DESC LIMIT 1",
            (case_id,),
        ).fetchone()
        previous = json.loads(prior["details"]) if prior else {}
        if (prior and case["resolution"] == decision.resolution and case["outcome"] == decision.outcome
                and previous.get("blacklist_entity_ids") == entity_ids
                and previous.get("customer_response") == decision.customer_response):
            return
        raise HTTPException(409, detail="Case is already closed.")

    now = utc_now()
    inserted = []
    for entity_id in entity_ids:
        entity = connection.execute(
            """SELECT e.* FROM entities e JOIN reports r ON r.id = e.report_id
               WHERE e.id = ? AND r.case_id = ? AND e.verified = 1 AND e.role = 'suspect'
                 AND (e.kind <> 'bank_account' OR e.issuer <> '')""",
            (entity_id, case_id),
        ).fetchone()
        if entity is None:
            raise HTTPException(422, detail="Blacklist requires verified suspect evidence from this case.")
        cursor = connection.execute(
            """INSERT INTO blacklist(kind, normalized_value, issuer, case_id, entity_id, created_at)
               VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(kind, normalized_value, issuer) DO NOTHING""",
            (entity["kind"], entity["normalized_value"], entity["issuer"], case_id, entity_id, now),
        )
        if cursor.rowcount:
            inserted.append(entity_id)

    connection.execute(
        "UPDATE cases SET status = 'closed', outcome = ?, resolution = ?, closed_at = ? WHERE id = ?",
        (decision.outcome, decision.resolution, now, case_id),
    )
    connection.execute(
        """UPDATE reports SET status = 'resolved', evidence_request = NULL, evidence_request_id = NULL,
                              updated_at = ? WHERE case_id = ?""",
        (now, case_id),
    )
    details = {"outcome": decision.outcome, "blacklist_entity_ids": entity_ids, "added_to_blacklist": inserted}
    if decision.customer_response:
        details["customer_response"] = decision.customer_response
    audit(connection, "case_closed", actor, case_id=case_id, details=details)
