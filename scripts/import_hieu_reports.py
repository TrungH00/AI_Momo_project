"""Import Hieu's sample reports into an explicitly chosen local FraudBridge database."""
import argparse
import json
import sys
from datetime import UTC, datetime
from pathlib import Path
from zoneinfo import ZoneInfo

from pydantic import BaseModel


ROOT = Path(__file__).resolve().parents[1]
ACTOR = "hieu_sample_import"
VIETNAM = ZoneInfo("Asia/Ho_Chi_Minh")


class SampleReport(BaseModel):
    report_code: str
    source: str
    created_at: str
    amount: int
    content: str

    def received_at(self) -> str:
        return (
            datetime.strptime(self.created_at, "%d/%m/%Y %H:%M")
            .replace(tzinfo=VIETNAM)
            .astimezone(UTC)
            .isoformat(timespec="milliseconds")
        )


def import_reports(data_dir: Path) -> tuple[int, int]:
    from backend.core.database import Database
    from backend.core.storage import LocalStorage
    from backend.schemas.core import ReportInput, Source
    from backend.services.intake import submit
    from pydantic import TypeAdapter

    records = json.loads((ROOT / "data" / "hieu" / "reports.json").read_text(encoding="utf-8"))
    reports = [SampleReport.model_validate(record) for record in records]
    source_type = TypeAdapter(Source)
    database = Database(data_dir / "fraudbridge.sqlite3")
    database.initialize()
    storage = LocalStorage(data_dir / "images")
    created = 0

    for report in reports:
        received_at = report.received_at()
        item, inserted = submit(
            database, storage, ReportInput(description=report.content, amount_vnd=report.amount), [],
            source=source_type.validate_python(report.source), source_ref=report.report_code, actor=ACTOR,
        )
        created += inserted
        # Stamp only rows from this import so a retry can finish the timestamp update safely.
        with database.session(write=True) as connection:
            connection.execute(
                """UPDATE reports SET created_at = ?
                   WHERE id = ? AND created_at <> ? AND EXISTS (
                       SELECT 1 FROM audit_logs
                       WHERE report_id = reports.id AND action = 'report_received' AND actor = ?
                   )""",
                (received_at, item["id"], received_at, ACTOR),
            )

    return created, len(reports) - created


if __name__ == "__main__":
    sys.path.insert(0, str(ROOT / "AI_Momo_project" / "Web_phase1"))
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data-dir", type=Path, required=True, help="Local sample database directory")
    inserted, existing = import_reports(parser.parse_args().data_dir)
    print(f"Imported {inserted} reports. Already present: {existing}.")
