import re
from collections import defaultdict
from sqlite3 import Connection

from backend.services.inbox import get_report


EMAIL = re.compile(
    r"(?<![\w.%+@-])[A-Z0-9._%+-]+@[A-Z0-9-]+(?:\.[A-Z0-9-]+)*\.[A-Z]{2,}(?![\w@-])",
    re.IGNORECASE | re.ASCII,
)
REFERENCE_LIMIT = 3
ROW_FIELDS = "r.id, r.source_ref, r.created_at, r.case_id, c.outcome"


def history(connection: Connection, report_id: str) -> list[dict]:
    report = get_report(connection, report_id)
    groups = defaultdict(dict)
    for row in connection.execute(
        f"""WITH matches AS (
              SELECT l.right_report_id AS peer, e.kind, e.normalized_value, e.issuer
              FROM visible_report_links l JOIN entities e ON e.id = l.left_entity_id
              WHERE l.left_report_id = :id AND l.link_type = 'evidence_backed'
              UNION
              SELECT l.left_report_id, e.kind, e.normalized_value, e.issuer
              FROM visible_report_links l JOIN entities e ON e.id = l.right_entity_id
              WHERE l.right_report_id = :id AND l.link_type = 'evidence_backed'
           )
           SELECT {ROW_FIELDS}, m.kind, m.normalized_value, m.issuer
           FROM matches m JOIN reports r ON r.id = m.peer LEFT JOIN cases c ON c.id = r.case_id
           ORDER BY r.created_at DESC, r.id""",
        {"id": report_id},
    ):
        groups[row["kind"], row["normalized_value"], row["issuer"]][row["id"]] = row

    if report["transaction_ref"]:
        for row in connection.execute(
            f"""SELECT {ROW_FIELDS} FROM reports r LEFT JOIN cases c ON c.id = r.case_id
                WHERE r.id <> ? AND r.transaction_ref = ? ORDER BY r.created_at DESC, r.id""",
            (report_id, report["transaction_ref"]),
        ):
            groups["transaction", report["transaction_ref"], ""][row["id"]] = row

    # Email matches are informational and carry no role or evidence-backed link.
    addresses = dict.fromkeys(match.group().lower() for match in EMAIL.finditer(report["description"]))
    for address in list(addresses)[:4]:
        for row in connection.execute(
            f"""SELECT {ROW_FIELDS}, r.description FROM reports r LEFT JOIN cases c ON c.id = r.case_id
                WHERE r.id <> ? AND instr(lower(r.description), ?) > 0
                ORDER BY r.created_at DESC, r.id""",
            (report_id, address),
        ):
            if any(match.group().lower() == address for match in EMAIL.finditer(row["description"])):
                groups["email", address, ""][row["id"]] = row

    result = []
    for (kind, value, issuer), matches in groups.items():
        outcome_examples = {}
        for row in matches.values():
            if row["outcome"]:
                outcome_examples.setdefault(row["outcome"], row["id"])
        examples = dict.fromkeys(outcome_examples.values())
        examples.update(dict.fromkeys(matches))
        result.append({
            "kind": kind, "value": value, "issuer": issuer,
            "count": len(matches), "outcomes": list(outcome_examples),
            "references": [
                {field: matches[key][field] for field in ("id", "source_ref", "created_at", "case_id", "outcome")}
                for key in list(examples)[:REFERENCE_LIMIT]
            ],
        })
    return result
