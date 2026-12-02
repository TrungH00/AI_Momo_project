import json
import sqlite3
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import UTC, datetime
from pathlib import Path

SCHEMA_VERSION = 5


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
            if version < 2:
                ddl = Path(__file__).with_name("schema.sql").read_text(encoding="utf-8")
                connection.executescript(ddl)
        with self.session(write=True) as connection:
            version = connection.execute("PRAGMA user_version").fetchone()[0]
            if version < 3:
                if not any(row["name"] == "analysis_json" for row in connection.execute("PRAGMA table_info(reports)")):
                    connection.execute(
                        "ALTER TABLE reports ADD COLUMN analysis_json TEXT CHECK (json_valid(analysis_json))"
                    )
                if not any(row["name"] == "method" for row in connection.execute("PRAGMA table_info(report_links)")):
                    connection.execute(
                        """ALTER TABLE report_links ADD COLUMN method TEXT NOT NULL DEFAULT 'recorded'
                           CHECK (method IN ('recorded', 'embedding'))"""
                    )
                connection.execute("PRAGMA user_version = 3")
            if version < 4:
                connection.execute(
                    """CREATE TABLE IF NOT EXISTS analysis_jobs (
                           report_id TEXT PRIMARY KEY REFERENCES reports(id),
                           state TEXT NOT NULL CHECK (state IN ('queued', 'running', 'done', 'failed')),
                           revision INTEGER NOT NULL DEFAULT 1,
                           attempts INTEGER NOT NULL DEFAULT 0,
                           available_at TEXT NOT NULL,
                           lease_until TEXT,
                           claim_token TEXT
                       )"""
                )
                connection.execute(
                    """CREATE INDEX IF NOT EXISTS analysis_jobs_ready_idx
                           ON analysis_jobs(state, available_at)"""
                )
                connection.execute(
                    """CREATE UNIQUE INDEX IF NOT EXISTS analysis_jobs_running_idx
                           ON analysis_jobs(state) WHERE state = 'running'"""
                )
                connection.execute(
                    """CREATE TABLE IF NOT EXISTS work_queue_splits (
                           report_id TEXT NOT NULL REFERENCES reports(id),
                           evidence_key TEXT NOT NULL,
                           PRIMARY KEY (report_id, evidence_key)
                       )"""
                )
                connection.execute(
                    """INSERT OR IGNORE INTO analysis_jobs(report_id, state, available_at)
                       SELECT id, 'queued', created_at FROM reports
                       WHERE status <> 'resolved' AND analysis_json IS NULL"""
                )
                connection.execute("PRAGMA user_version = 4")
            if version < 5:
                connection.execute("DROP VIEW visible_report_links")
                connection.execute("DROP VIEW report_duplicate_pairs")
                connection.execute(Path(__file__).with_name("duplicate_pairs.sql").read_text(encoding="utf-8"))
                connection.execute(
                    """CREATE VIEW visible_report_links AS
                       SELECT l.* FROM report_links l WHERE NOT EXISTS (
                           SELECT 1 FROM report_duplicate_pairs p
                           WHERE p.left_report_id = l.left_report_id AND p.right_report_id = l.right_report_id
                       )"""
                )
                connection.execute("PRAGMA user_version = 5")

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
