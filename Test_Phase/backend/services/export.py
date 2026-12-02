import io
import json
import sqlite3

from openpyxl import Workbook
from openpyxl.cell.cell import ILLEGAL_CHARACTERS_RE
from openpyxl.styles import Font, PatternFill
from openpyxl.utils import get_column_letter

from backend.services.case import case_detail
from backend.services.inbox import report_detail


EXCEL = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


def add_sheet(book: Workbook, name: str, columns: tuple[str, ...], rows) -> None:
    sheet = book.create_sheet(name)
    sheet.append(columns)
    for cell in sheet[1]:
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = PatternFill("solid", fgColor="373052")
    for row_number, record in enumerate(rows, 2):
        for index, column in enumerate(columns, 1):
            value = record[column]
            if isinstance(value, (list, dict)):
                value = json.dumps(value, ensure_ascii=False)
            if isinstance(value, str):
                value = ILLEGAL_CHARACTERS_RE.sub("", value)[:32767]
            cell = sheet.cell(row_number, index, value)
            if isinstance(value, str):
                cell.data_type = "s"
    sheet.freeze_panes = "A2"
    sheet.auto_filter.ref = sheet.dimensions
    for index, name in enumerate(columns, 1):
        sheet.column_dimensions[get_column_letter(index)].width = max(22, len(name) + 2)


def export_case(connection: sqlite3.Connection, case_id: str, high_amount: int) -> bytes:
    case = case_detail(connection, case_id, high_amount)
    book = Workbook()
    book.remove(book.active)
    add_sheet(book, "Case", ("id", "title", "status", "outcome", "resolution", "created_at", "closed_at"), [case])
    add_sheet(book, "Reports", (
        "id", "source", "source_ref", "transaction_ref", "description", "amount_vnd", "status",
        "risk_score", "priority", "created_at", "attachments",
    ), case["reports"])
    entities = connection.execute(
        "SELECT e.* FROM entities e JOIN reports r ON e.report_id = r.id WHERE r.case_id = ? ORDER BY e.report_id, e.id",
        (case_id,),
    )
    add_sheet(book, "Evidence", (
        "id", "report_id", "kind", "role", "raw_value", "normalized_value", "issuer", "quote", "attachment_id",
        "start_offset", "end_offset", "verified",
    ), entities)
    links = connection.execute(
        """SELECT l.* FROM visible_report_links l
           JOIN reports a ON a.id = left_report_id JOIN reports b ON b.id = right_report_id
           WHERE a.case_id = ? AND b.case_id = ? ORDER BY link_type, l.id""",
        (case_id, case_id),
    )
    add_sheet(book, "Links", (
        "id", "left_report_id", "right_report_id", "left_entity_id", "right_entity_id", "link_type", "reason", "similarity",
    ), links)
    add_sheet(book, "Blacklist", ("kind", "normalized_value", "issuer", "entity_id", "created_at"), case["blacklist"])
    add_sheet(book, "Audit", ("created_at", "action", "actor", "report_id", "case_id", "details"), case["audit"])
    return workbook_bytes(book)


def export_report(connection: sqlite3.Connection, report_id: str, high_amount: int) -> bytes:
    report = report_detail(connection, report_id, high_amount)
    book = Workbook()
    book.remove(book.active)
    add_sheet(book, "Report", (
        "id", "source", "source_ref", "origin_ref", "description", "transaction_ref",
        "submitted_amount_vnd", "amount_vnd", "created_at", "status", "attachments",
    ), [report])
    analysis = report["analysis"] or {}
    tactic = analysis.get("tactic") or {}
    completeness = report["completeness"]
    add_sheet(book, "Analysis", ("tactic", "quote", "attachment_id", "analyzed_at", "completeness", "missing"), [{
        "tactic": tactic.get("label"), "quote": tactic.get("quote"), "attachment_id": tactic.get("attachment_id"),
        "analyzed_at": analysis.get("analyzed_at"), "completeness": completeness["state"],
        "missing": ", ".join(completeness["missing"]),
    }])
    add_sheet(book, "Entities", (
        "kind", "role", "raw_value", "issuer", "quote", "attachment_id", "start_offset", "end_offset", "verified",
    ), report["entities"])
    add_sheet(book, "OCR", ("attachment_id", "status", "text"), analysis.get("images", []))
    return workbook_bytes(book)


def workbook_bytes(book: Workbook) -> bytes:
    with io.BytesIO() as buffer:
        book.save(buffer)
        return buffer.getvalue()
