import re
import sqlite3
from ipaddress import ip_address
from urllib.parse import urlsplit, urlunsplit

import idna
from fastapi import HTTPException

from backend.core.database import audit, utc_now
from backend.models.records import attachments, entity_view, record_id
from backend.schemas.core import EntityInput, PatternLink
from backend.services.inbox import get_report


def normalize(item: EntityInput) -> tuple[str, str]:
    issuer = (item.issuer or "").upper()
    value = item.raw_value.strip()
    if item.kind == "phone":
        phone = re.sub(r"[ .()\-]", "", value)
        if re.fullmatch(r"0[1-9][0-9]{8,9}", phone):
            return "+84" + phone[1:], ""
        if re.fullmatch(r"\+?84[1-9][0-9]{8,9}", phone):
            return "+" + phone.removeprefix("+"), ""
        if re.fullmatch(r"\+(?!84)[1-9][0-9]{7,14}", phone):
            return phone, ""
    elif item.kind == "bank_account":
        account = re.sub(r"[ \-]", "", value)
        if re.fullmatch(r"[0-9]{5,34}", account) and (not issuer or re.fullmatch(r"[A-Z0-9-]+", issuer)):
            return account, issuer
    elif not any(char.isspace() or ord(char) < 32 or char == "\\" for char in value):
        try:
            parts = urlsplit(value)
            if parts.scheme in {"http", "https"} and parts.hostname and parts.username is None:
                if ":" in parts.hostname:
                    host = f"[{ip_address(parts.hostname).compressed}]"
                else:
                    host = idna.encode(parts.hostname, uts46=True).decode("ascii").removesuffix(".")
                port = parts.port
                if port is not None and (parts.scheme, port) not in {("http", 80), ("https", 443)}:
                    host += f":{port}"
                return urlunsplit((parts.scheme, host, parts.path or "/", parts.query, parts.fragment)), ""
        except (UnicodeError, ValueError):
            pass
    raise HTTPException(422, detail=f"Invalid {item.kind} value or issuer.")


EXACT_MATCH = """
INSERT INTO report_links(
    id, left_report_id, right_report_id, left_entity_id, right_entity_id, link_type, reason, created_at
)
SELECT lower(hex(randomblob(16))),
    min(e.report_id, other.report_id), max(e.report_id, other.report_id),
    CASE WHEN e.report_id < other.report_id THEN e.id ELSE other.id END,
    CASE WHEN e.report_id < other.report_id THEN other.id ELSE e.id END,
    'evidence_backed', 'exact_' || e.kind, :created_at
FROM entities e
JOIN entities other
    ON other.kind = e.kind AND other.normalized_value = e.normalized_value AND other.issuer = e.issuer
    AND other.role = 'suspect' AND other.verified = 1 AND other.report_id <> e.report_id
WHERE e.report_id = :report_id AND e.verified = 1 AND e.role = 'suspect'
    AND (e.kind <> 'bank_account' OR e.issuer <> '')
    AND NOT EXISTS (
        SELECT 1 FROM report_duplicate_pairs p
        WHERE p.left_report_id = min(e.report_id, other.report_id)
          AND p.right_report_id = max(e.report_id, other.report_id)
    )
ON CONFLICT DO NOTHING
"""


def refresh_links(connection: sqlite3.Connection, report_id: str) -> None:
    connection.execute(EXACT_MATCH, {"report_id": report_id, "created_at": utc_now()})


ENTITY_COLUMNS = (
    "kind", "role", "raw_value", "normalized_value", "issuer", "attachment_id", "start_offset", "end_offset", "quote",
)


def replace_entities(
    connection: sqlite3.Connection, report_id: str, items: list[EntityInput], actor: str,
) -> list[dict]:
    report = get_report(connection, report_id, writable=True)
    attachment_ids = {item.id for item in attachments(report)}
    existing = {
        tuple(row[key] for key in ENTITY_COLUMNS): row["id"]
        for row in connection.execute("SELECT * FROM entities WHERE report_id = ?", (report_id,))
    }
    desired = {}
    for item in items:
        normalized, issuer = normalize(item)
        if item.attachment_id is None:
            if (item.end_offset > len(report["description"])
                    or report["description"][item.start_offset:item.end_offset] != item.quote):
                raise HTTPException(422, detail="Quote does not match the report at these offsets.")
        elif item.attachment_id not in attachment_ids:
            raise HTTPException(422, detail="Evidence image does not belong to this report.")
        values = (
            item.kind, item.role, item.raw_value, normalized, issuer,
            item.attachment_id, item.start_offset, item.end_offset, item.quote,
        )
        desired[values] = item.attachment_id is None

    removed = [existing[key] for key in existing.keys() - desired.keys()]
    inserted = []
    for key, verified in desired.items():
        if key not in existing:
            entity_id = record_id()
            connection.execute(
                """INSERT INTO entities(
                       id, report_id, kind, role, raw_value, normalized_value, issuer,
                       attachment_id, start_offset, end_offset, quote, verified
                   ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (entity_id, report_id, *key, verified),
            )
            inserted.append(entity_id)
    if removed or inserted:
        connection.executemany("DELETE FROM entities WHERE id = ?", [(entity_id,) for entity_id in removed])
        refresh_links(connection, report_id)
        audit(
            connection, "entities_updated", actor, report_id=report_id, case_id=report["case_id"],
            details={"added_ids": inserted, "removed_ids": sorted(removed)},
        )
    return [
        entity_view(row) for row in connection.execute("SELECT * FROM entities WHERE report_id = ? ORDER BY id", (report_id,))
    ]


def verify_image(connection: sqlite3.Connection, report_id: str, entity_id: str, actor: str) -> dict:
    report = get_report(connection, report_id, writable=True)
    entity = connection.execute("SELECT * FROM entities WHERE report_id = ? AND id = ?", (report_id, entity_id)).fetchone()
    if entity is None:
        raise HTTPException(404, detail="Entity not found.")
    if not entity["verified"]:
        entity = connection.execute("UPDATE entities SET verified = 1 WHERE id = ? RETURNING *", (entity_id,)).fetchone()
        refresh_links(connection, report_id)
        audit(
            connection, "image_evidence_verified", actor, report_id=report_id, case_id=report["case_id"],
            details={"entity_id": entity_id, "attachment_id": entity["attachment_id"]},
        )
    return entity_view(entity)


def save_pattern_link(connection: sqlite3.Connection, pattern: PatternLink, *, method="recorded") -> str:
    left, right = sorted((pattern.report_id, pattern.related_report_id))
    if left == right:
        raise HTTPException(422, detail="Pattern matching needs two different reports.")
    get_report(connection, pattern.report_id, writable=True)
    get_report(connection, pattern.related_report_id)
    duplicate = connection.execute(
        "SELECT 1 FROM report_duplicate_pairs WHERE left_report_id = ? AND right_report_id = ?",
        (left, right),
    ).fetchone()
    if duplicate:
        raise HTTPException(422, detail="Pattern matching needs distinct reports.")
    row = connection.execute(
        """INSERT INTO report_links(
               id, left_report_id, right_report_id, link_type, reason, similarity, created_at, method
           ) VALUES (?, ?, ?, 'unconfirmed_similarity', ?, ?, ?, ?)
           ON CONFLICT(left_report_id, right_report_id) WHERE link_type = 'unconfirmed_similarity'
           DO UPDATE SET reason = excluded.reason, similarity = excluded.similarity,
                         method = excluded.method
           WHERE excluded.method = 'recorded' OR report_links.method = 'embedding'
           RETURNING id""",
        (record_id(), left, right, pattern.reason, pattern.similarity, utc_now(), method),
    ).fetchone()
    if row is not None:
        return row["id"]
    return connection.execute(
        """SELECT id FROM report_links WHERE left_report_id = ? AND right_report_id = ?
           AND link_type = 'unconfirmed_similarity'""", (left, right),
    ).fetchone()["id"]


def graph(connection: sqlite3.Connection, report_id: str) -> dict:
    report = get_report(connection, report_id)
    nodes = {
        report_id: {"id": report_id, "type": "report", "source": report["source"], "source_ref": report["source_ref"]}
    }
    edges = {}
    links = []
    pairs = connection.execute(
        """SELECT l.*, a.source AS left_source, b.source AS right_source,
                  a.source_ref AS left_ref, b.source_ref AS right_ref
           FROM visible_report_links l
           JOIN reports a ON a.id = left_report_id JOIN reports b ON b.id = right_report_id
           WHERE left_report_id = ? OR right_report_id = ?
           ORDER BY link_type, l.id""",
        (report_id, report_id),
    ).fetchall()
    evidence_by_id = {
        row["id"]: entity_view(row)
        for row in connection.execute(
            """SELECT e.* FROM entities e WHERE e.id IN (
                   SELECT left_entity_id FROM visible_report_links WHERE left_report_id = :id OR right_report_id = :id
                   UNION
                   SELECT right_entity_id FROM visible_report_links WHERE left_report_id = :id OR right_report_id = :id
               )""",
            {"id": report_id},
        )
    }
    for pair in pairs:
        link = {key: pair[key] for key in (
            "id", "left_report_id", "right_report_id", "link_type", "reason", "similarity",
        )}
        for side in ("left", "right"):
            endpoint = pair[f"{side}_report_id"]
            nodes[endpoint] = {
                "id": endpoint, "type": "report", "source": pair[f"{side}_source"], "source_ref": pair[f"{side}_ref"],
            }
        if pair["link_type"] == "unconfirmed_similarity":
            link["method"] = pair["method"]
            edges[pair["id"]] = {
                "id": pair["id"], "source": pair["left_report_id"], "target": pair["right_report_id"],
                "type": "unconfirmed_similarity", "link_ids": [pair["id"]],
            }
        else:
            evidence = [evidence_by_id[pair["left_entity_id"]], evidence_by_id[pair["right_entity_id"]]]
            first = evidence[0]
            node_id = f"{first['kind']}:{first['issuer']}:{first['normalized_value']}"
            nodes[node_id] = {
                "id": node_id, "type": "entity", "kind": first["kind"],
                "value": first["normalized_value"], "issuer": first["issuer"] or None,
            }
            for entity in evidence:
                edge = edges.setdefault(entity["id"], {
                    "id": entity["id"], "source": entity["report_id"], "target": node_id,
                    "type": "evidence_backed", "link_ids": [],
                })
                edge["link_ids"].append(pair["id"])
            link["evidence"] = evidence
        links.append(link)
    return {"nodes": list(nodes.values()), "edges": list(edges.values()), "links": links}
