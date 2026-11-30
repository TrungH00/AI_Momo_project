import json
import sqlite3
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import UTC, datetime
from pathlib import Path

SCHEMA_VERSION = 2


def utc_now() -> str:
    return datetime.now(UTC).isoformat(timespec="milliseconds")


class Database:
    def __init__(self, path: Path) -> None:
        self.path = path

    def connect(self) -> sqlite3.Connection:
        connection = sqlite3.connect(self.path, timeout=10)
        connection.row_factory = sqlite3.Row
        connection.execute("PRAGMA foreign_keys = ON")
        connection.create_function("casefold", 1, lambda value: value.casefold() if value is not None else None,
                                   deterministic=True)
        return connection

    def initialize(self) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with self.session() as connection:
            connection.execute("PRAGMA journal_mode = WAL")
            version = connection.execute("PRAGMA user_version").fetchone()[0]
            if version > SCHEMA_VERSION:
                raise RuntimeError(f"Unsupported database schema version: {version}")
            if version < SCHEMA_VERSION:
                ddl = Path(__file__).with_name("schema.sql").read_text(encoding="utf-8")
                connection.executescript(ddl)

    @contextmanager
    def session(self, *, write: bool = False, snapshot: bool = False) -> Iterator[sqlite3.Connection]:
        connection = self.connect()
        try:
            if write or snapshot:
                connection.execute("BEGIN IMMEDIATE" if write else "BEGIN")
            with connection:
                yield connection
        finally:
            connection.close()


def audit(
    connection: sqlite3.Connection,
    action: str,
    actor: str,
    *,
    report_id: str | None = None,
    case_id: str | None = None,
    details: dict | None = None,
) -> None:
    connection.execute(
        """INSERT INTO audit_logs(action, actor, report_id, case_id, details, created_at)
           VALUES (?, ?, ?, ?, ?, ?)""",
        (action, actor, report_id, case_id, json.dumps(details or {}, ensure_ascii=False), utc_now()),
    )
