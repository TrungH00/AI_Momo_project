import hashlib
import json
import sqlite3
from collections import defaultdict

from fastapi import HTTPException

from backend.core.database import audit
from backend.schemas.core import WorkQueueScope
from backend.services.case import create_case
from backend.services.inbox import RISK_QUERY


CASE_LIMIT = 100


def stable_id(*values) -> str:
    return hashlib.sha256(json.dumps(values, ensure_ascii=False).encode()).hexdigest()


def short_report(row: sqlite3.Row) -> dict:
    title = row["description"].strip().splitlines()[0]
    return {
        "id": row["id"], "title": title[:120], "source": row["source"],
        "source_ref": row["source_ref"], "status": row["status"],
    }


def independent_reports(rows: list[sqlite3.Row]) -> dict[str, list[sqlite3.Row]]:
    buckets = defaultdict(list)
    for row in rows:
        # A matching transaction or image flags possible duplication. A shared source reference confirms it.
        origin = ("origin", row["origin_ref"]) if row["origin_ref"] else ("report", row["id"])
        buckets[origin].append(row)
    groups = {}
    for reports in buckets.values():
        for start in range(0, len(reports), CASE_LIMIT):
            batch = reports[start:start + CASE_LIMIT]
            groups[batch[0]["id"]] = batch
    return groups


def active_work(connection: sqlite3.Connection, high_amount: int) -> list[dict]:
    rows = connection.execute(
        RISK_QUERY + """SELECT id, description, source, source_ref, origin_ref, transaction_ref,
                                status, created_at, priority, possible_duplicate
                         FROM ranked WHERE case_id IS NULL AND status <> 'resolved'
                         ORDER BY created_at, id""", {"high_amount": high_amount},
    ).fetchall()
    groups = independent_reports(rows)
    owners = {row["id"]: key for key, copies in groups.items() for row in copies}
    excluded = {
        (owners[row["report_id"]], row["evidence_key"])
        for row in connection.execute("SELECT report_id, evidence_key FROM work_queue_splits")
        if row["report_id"] in owners
    }
    similar = {
        owners[report_id]
        for row in connection.execute(
            "SELECT left_report_id, right_report_id FROM visible_report_links WHERE link_type = 'unconfirmed_similarity'"
        )
        for report_id in row if report_id in owners
    }

    anchors = defaultdict(lambda: defaultdict(set))
    evidence = {}
    for row in connection.execute(
        """SELECT l.left_report_id, l.right_report_id, a.kind, a.normalized_value, a.issuer,
                  a.quote AS left_quote, b.quote AS right_quote
           FROM visible_report_links l
           JOIN reports r ON r.id = l.left_report_id JOIN reports s ON s.id = l.right_report_id
           JOIN entities a ON a.id = l.left_entity_id JOIN entities b ON b.id = l.right_entity_id
           WHERE l.link_type = 'evidence_backed' AND r.case_id IS NULL AND s.case_id IS NULL
             AND r.status <> 'resolved' AND s.status <> 'resolved'
           ORDER BY l.id""",
    ):
        left, right = owners[row["left_report_id"]], owners[row["right_report_id"]]
        anchor = row["kind"], row["normalized_value"], row["issuer"]
        key = stable_id(*anchor)
        if left == right or (left, key) in excluded or (right, key) in excluded:
            continue
        anchors[anchor][left].add(right)
        anchors[anchor][right].add(left)
        for member, side in ((left, "left"), (right, "right")):
            evidence.setdefault((anchor, member), {
                "report_id": row[f"{side}_report_id"], "quote": row[f"{side}_quote"][:360],
            })

    items = []
    assigned = set()
    order = {key: index for index, key in enumerate(groups)}

    def add_item(members: list[str], anchor: tuple | None = None):
        records = [row for member in members for row in groups[member]]
        kind = "linked" if anchor else "duplicate" if len(records) > 1 else "single"
        indicator = dict(zip(("kind", "value", "issuer"), anchor, strict=True)) if anchor else None
        evidence_key = stable_id(*anchor) if anchor else None
        items.append({
            "id": stable_id(kind, evidence_key, [row["id"] for row in records]), "kind": kind,
            "priority": min(row["priority"] for row in records),
            "created_at": min(row["created_at"] for row in records), "report_count": len(records),
            "needs_review": kind != "linked" and any(member in similar for member in members), "indicator": indicator,
            "possible_duplicate": any(row["possible_duplicate"] for row in records),
            "members": [
                {"report": short_report(groups[member][0]), "copies": [short_report(copy) for copy in groups[member][1:]],
                 "evidence": evidence.get((anchor, member))}
                for member in members
            ],
            "records": records, "evidence_key": evidence_key,
        })
        assigned.update(members)

    # A group is backed by one shared indicator, and each pair has independent sources for it.
    for anchor, neighbors in sorted(anchors.items(), key=lambda entry: (-len(entry[1]), entry[0])):
        for leader in sorted(neighbors, key=order.__getitem__):
            if leader in assigned:
                continue
            members, size = [leader], len(groups[leader])
            for peer in sorted(neighbors[leader] - assigned, key=order.__getitem__):
                if size + len(groups[peer]) <= CASE_LIMIT and all(peer in neighbors[member] for member in members):
                    members.append(peer)
                    size += len(groups[peer])
            if len(members) > 1:
                add_item(members, anchor)
    for member in groups.keys() - assigned:
        add_item([member])
    return sorted(items, key=lambda item: (item["priority"], item["created_at"], item["id"]))


def work_page(connection: sqlite3.Connection, high_amount: int, *, source=None, priority=None, q=None,
              duplicates_only=False, review_only=False, scope: WorkQueueScope = "all", limit=8, offset=0) -> dict:
    query = q.casefold() if q else ""

    def matches(item):
        records = item["records"]
        if priority and item["priority"] != priority:
            return False
        if source and not any(row["source"] == source for row in records):
            return False
        if duplicates_only and not item["possible_duplicate"]:
            return False
        if review_only and not item["needs_review"]:
            return False
        return not query or any(
            query in (row[key] or "").casefold()
            for row in records for key in ("description", "source_ref", "transaction_ref", "id")
        )

    summary = dict.fromkeys(("reports", "items", "focus", "priority", "linked", "duplicates"), 0)
    items = []
    for item in active_work(connection, high_amount):
        if not matches(item):
            continue
        groups = {
            "all": True,
            "priority": item["priority"] != "03",
            "linked": item["kind"] == "linked",
            "duplicates": item["possible_duplicate"],
        }
        groups["focus"] = groups["priority"] or groups["linked"] or groups["duplicates"] or item["needs_review"]
        summary["items"] += 1
        summary["reports"] += item["report_count"]
        for key in ("focus", "priority", "linked", "duplicates"):
            summary[key] += groups[key]
        if groups[scope]:
            items.append(item)

    if scope == "focus":
        items.sort(key=lambda item: (item["priority"], item["kind"] != "linked", not item["possible_duplicate"],
                                     item["created_at"], item["id"]))
    summary["pending"] = connection.execute(
        """SELECT count(*) FROM analysis_jobs j JOIN reports r ON r.id = j.report_id
           WHERE j.state IN ('queued', 'running') AND r.status <> 'resolved' AND r.case_id IS NULL"""
    ).fetchone()[0]
    return {"items": items[offset:offset + limit], "total": len(items), "limit": limit, "offset": offset,
            "pending_analysis": summary["pending"] > 0, "summary": summary}


def get_item(connection: sqlite3.Connection, high_amount: int, work_id: str) -> dict:
    item = next((item for item in active_work(connection, high_amount) if item["id"] == work_id), None)
    if item is None:
        raise HTTPException(409, "Cụm phản ánh vừa thay đổi. Mở lại hàng chờ để kiểm tra.")
    return item


def approve(connection: sqlite3.Connection, high_amount: int, work_id: str, title: str, report_ids: list[str], actor: str) -> str:
    item = get_item(connection, high_amount, work_id)
    members = {member["report"]["id"]: member for member in item["members"]}
    chosen = set(report_ids)
    if not chosen <= members.keys() or item["kind"] == "single":
        raise HTTPException(409, "Danh sách phản ánh trong cụm vừa thay đổi.")
    if item["kind"] == "linked" and len(chosen) < 2:
        raise HTTPException(422, "Chọn ít nhất hai phản ánh để gom.")
    related = [
        report["id"] for member in members.values() if member["report"]["id"] in chosen
        for report in [member["report"], *member["copies"]]
    ]
    return create_case(connection, title, related, actor)


def split(connection: sqlite3.Connection, high_amount: int, work_id: str, report_id: str, actor: str) -> None:
    item = get_item(connection, high_amount, work_id)
    if item["kind"] != "linked" or not any(member["report"]["id"] == report_id for member in item["members"]):
        raise HTTPException(409, "Phản ánh vừa thay đổi. Mở lại cụm để kiểm tra.")
    connection.execute(
        "INSERT INTO work_queue_splits(report_id, evidence_key) VALUES (?, ?)", (report_id, item["evidence_key"]),
    )
    audit(connection, "work_cluster_split", actor, report_id=report_id, details={"evidence_key": item["evidence_key"]})
