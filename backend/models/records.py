import json
import sqlite3
from dataclasses import dataclass, asdict
from uuid import uuid4


def record_id() -> str:
    return uuid4().hex


@dataclass(frozen=True)
class Attachment:
    id: str
    media_type: str
    size: int
    sha256: str

    def public(self) -> dict:
        data = asdict(self)
        del data["sha256"]
        return data


def attachments(row: sqlite3.Row) -> list[Attachment]:
    return [Attachment(**item) for item in json.loads(row["attachments"])]


def customer_view(row: sqlite3.Row) -> dict:
    status = row["status"]
    return {
        "lookup_code": row["lookup_code"],
        "status": status,
        "step": ("received", "in_review", "resolved").index(status) + 1,
        "evidence_request": row["evidence_request"],
        "evidence_request_id": row["evidence_request_id"],
        "updated_at": row["updated_at"],
    }


def report_view(row: sqlite3.Row) -> dict:
    data = dict(row)
    data.pop("lookup_code", None)
    data.pop("dedup_key", None)
    data.pop("request_digest", None)
    data.pop("duplicate_digest", None)
    data.pop("analysis_json", None)
    data["attachments"] = [item.public() for item in attachments(row)]
    data["urgent"] = bool(data["urgent"])
    return data


def entity_view(row: sqlite3.Row) -> dict:
    data = dict(row)
    data["verified"] = bool(data["verified"])
    return data
