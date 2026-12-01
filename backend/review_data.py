"""Build isolated, synthetic FraudBridge databases and check their expected behavior."""

import argparse
import hashlib
import io
import statistics
import time
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

from backend.core.database import Database
from backend.core.storage import ImageUpload, LocalStorage
from backend.models.records import Attachment, record_id
from backend.schemas.core import ReportInput
from backend.services.inbox import inbox, triage
from backend.services.intake import submit
from backend.services.intelligence import analyze_report, extract_identifiers, similar_reports
from backend.services.matching import replace_entities, verify_image
from backend.services.work_queue import work_page


ACTOR = "synthetic_review"
AMOUNT_THRESHOLD = 5_000_000
CHANNELS = ("in_app", "email", "cs", "partner")


def image_sample(words: str) -> ImageUpload:
    image = Image.new("RGB", (840, 180), "white")
    if words:
        ImageDraw.Draw(image).text((35, 55), words, fill="black", font=ImageFont.load_default(34))
    with io.BytesIO() as buffer:
        image.save(buffer, format="PNG")
        content = buffer.getvalue()
    return ImageUpload(Attachment(record_id(), "image/png", len(content), hashlib.sha256(content).hexdigest()), content)


def seed_reports(db, storage, rows):
    report_ids = {}
    for ref, channel, description, fields in rows:
        payload = ReportInput(
            description=description, transaction_ref=fields.get("transaction", f"TX-{ref}"),
            amount_vnd=fields.get("amount"),
        )
        images = [image_sample(fields["image"])] if "image" in fields else []
        saved, created = submit(db, storage, payload, images, source=channel, source_ref=ref,
                                origin_ref=fields.get("origin"), actor=ACTOR)
        if not created:
            raise AssertionError(f"Duplicate seed reference {ref}")
        report_ids[ref] = saved["id"]
    return report_ids


def pair(a, b):
    return frozenset((a, b))


def exact_pairs(db):
    with db.session(snapshot=True) as connection:
        rows = connection.execute(
            """SELECT a.source_ref, b.source_ref FROM visible_report_links l
               JOIN reports a ON a.id = l.left_report_id JOIN reports b ON b.id = l.right_report_id
               WHERE l.link_type = 'evidence_backed'"""
        )
        return {pair(*row) for row in rows}


REVIEW_ROWS = (
    ("QA-P01", "in_app", "Người gọi đề nghị xác minh ví.\nSố người gọi: 0999 990 001", {"amount": 8_000_000}),
    ("QA-P02", "email", "Cuộc gọi từ số +84 999 990 001 đề nghị xác nhận ví.", {}),
    ("QA-P03", "cs", "Tôi tự liên hệ hỗ trợ. Tổng đài: 0999 990 001", {}),
    ("QA-P04", "partner", "Người báo để lại số của tôi: 0999 990 001", {}),
    ("QA-P05", "email", "Tôi chưa biết đây có phải số người gọi: 0999 990 001", {}),
    ("QA-P06", "in_app", "Tôi bị số 0999 990 001 gọi liên tục sau khi mua hàng.", {}),
    ("QA-D01", "cs", "Yêu cầu tìm lại biên nhận.\nSố người gọi: 0999 990 002", {"origin": "QA-TICKET-02"}),
    ("QA-D02", "partner", "Gửi lại cùng yêu cầu tìm biên nhận.\nSố người gọi: 0999 990 002", {"origin": "QA-TICKET-02"}),
    ("QA-D03", "email", "Có xác nhận thanh toán nhưng trạng thái đang chờ.", {"transaction": "QA-TX-CHUNG"}),
    ("QA-D04", "partner", "Tôi muốn xem chi tiết giao dịch đã gửi.", {"transaction": "QA-TX-CHUNG"}),
    ("QA-B01", "cs", "Đề nghị kiểm tra tài khoản nhận.\nSTK nghi vấn VCB: 000100200300", {}),
    ("QA-B02", "email", "Phản ánh độc lập về tài khoản nhận.\nSTK nghi vấn VCB: 000100200300", {}),
    ("QA-B03", "in_app", "Thông tin thụ hưởng khác.\nSTK nghi vấn TCB: 000100200300", {}),
    ("QA-B04", "partner", "Khách không ghi ngân hàng nhận.\nSTK nghi vấn: 000100200300", {}),
    ("QA-U01", "email", "Thư gửi liên kết kiểm tra.\nLink được gửi: https://review-test.invalid/kiem-tra", {}),
    ("QA-U02", "in_app", "Độc lập với thư trên.\nLink được gửi: https://review-test.invalid:443/kiem-tra", {}),
    ("QA-U03", "partner", "Đường dẫn đến trang khác.\nLink được gửi: https://review-test.invalid/huong-dan", {}),
    ("QA-U04", "cs", "Đường dẫn ở tên miền khác.\nLink được gửi: https://review-check.invalid/kiem-tra", {}),
    ("QA-O01", "in_app", "Khách chỉ gửi ảnh nhật ký cuộc gọi.", {"image": "Caller phone: 0999 990 003"}),
    ("QA-O02", "email", "Có cuộc gọi kèm phản ánh độc lập.\nSố người gọi: 0999 990 003", {}),
    ("QA-O03", "partner", "Ảnh quá sáng nên không đọc được thông tin.", {"image": ""}),
    ("QA-S01", "cs", "Người lạ yêu cầu đọc mã xác nhận để nhận khoản hoàn tiền của ví.", {}),
    ("QA-S02", "email", "Có người nhắn bảo gửi mã xác nhận để hoàn lại tiền về ví.", {}),
    ("QA-M01", "in_app", "Tôi thấy một giao dịch cần kiểm tra, hiện chưa có biên nhận.", {"transaction": None}),
    ("QA-M02", "email", "Ghi nhận 0 đồng cho giao dịch hiển thị trong ví.", {"amount": 0}),
    ("QA-M03", "partner", "Đối chiếu nội dung dài.\n" + "Tôi bổ sung lời kể theo từng phần.\n" * 120, {}),
)
EXPECTED_LINKS = {pair("QA-P01", "QA-P02"), pair("QA-B01", "QA-B02"), pair("QA-U01", "QA-U02")}
NATURAL_LANGUAGE_TARGET = pair("QA-P01", "QA-P06")


def review_set(db, storage, with_ai):
    ids = seed_reports(db, storage, REVIEW_ROWS)
    results = {}
    for ref, report_id in ids.items():
        results[ref] = analyze_report(db, storage, report_id, ACTOR, AMOUNT_THRESHOLD)
    found = exact_pairs(db)
    if not EXPECTED_LINKS <= found or found - EXPECTED_LINKS - {NATURAL_LANGUAGE_TARGET, pair("QA-P02", "QA-P06")}:
        raise AssertionError(f"Unexpected exact links: {found}")
    if set(results["QA-M01"]["completeness"]["missing"]) != {"mã giao dịch", "số tiền", "ảnh bằng chứng"}:
        raise AssertionError("The missing fields changed")
    if "số tiền" in results["QA-M02"]["completeness"]["missing"]:
        raise AssertionError("Zero was treated as missing")
    print(f"Reviewed {len(ids)} reports. Verified {len(EXPECTED_LINKS)} reference matches, with no incorrect exact links.")
    print(f"Natural language without an explicit role cue linked: {NATURAL_LANGUAGE_TARGET in found}.")
    if with_ai:
        image = results["QA-O01"]
        pending = [item for item in image["entities"] if item["kind"] == "phone" and not item["verified"]]
        if len(pending) != 1 or results["QA-O03"]["analysis"]["images"][0]["status"] != "empty":
            raise AssertionError("OCR did not produce the expected candidate or blank detection")
        with db.session(write=True) as connection:
            verify_image(connection, ids["QA-O01"], pending[0]["id"], ACTOR)
        if pair("QA-O01", "QA-O02") not in exact_pairs(db):
            raise AssertionError("Confirmed OCR evidence did not become an exact link")
        learned = similar_reports(db, ids["QA-S01"])
        matches = [x for x in learned["links"] if ids["QA-S02"] in (x["left_report_id"], x["right_report_id"])]
        if not matches or matches[0]["link_type"] != "unconfirmed_similarity":
            raise AssertionError("The embedding did not surface the expected unconfirmed report")
        print("OCR confirmed only after human review; blank image produced no evidence; E5 returned a separate suggestion.")


def load_rows(count):
    for index in range(count):
        ref = f"LOAD-{index + 1:04d}"
        if index < 18:
            description = f"Phản ánh độc lập {index + 1}.\nLink được gửi: https://load-review.invalid/kiem-tra"
        elif index < 24:
            description = f"Chuyển lại phản ánh QA từ nguồn đầu, bản {index - 17}."
        else:
            description = f"Phản ánh riêng {index + 1} cần đối chiếu giao dịch trên ứng dụng."
        origin = "QA-LOAD-ORIGIN" if index == 0 or 18 <= index < 24 else None
        yield ref, CHANNELS[index % len(CHANNELS)], description, {"origin": origin}


def load_set(db, storage, count):
    ids = seed_reports(db, storage, load_rows(count))
    with db.session(write=True) as connection:
        for ref in list(ids)[:18]:
            description = connection.execute("SELECT description FROM reports WHERE id = ?", (ids[ref],)).fetchone()[0]
            replace_entities(connection, ids[ref], extract_identifiers(description), ACTOR)
        triage(connection, ids["LOAD-0001"], True, None, ACTOR)

    samples = {"reports": [], "work": []}
    for _ in range(9):
        with db.session(snapshot=True) as connection:
            start = time.perf_counter()
            _, total = inbox(connection, AMOUNT_THRESHOLD, limit=8)
            samples["reports"].append((time.perf_counter() - start) * 1000)
            start = time.perf_counter()
            work = work_page(connection, AMOUNT_THRESHOLD, limit=8)
            samples["work"].append((time.perf_counter() - start) * 1000)
        head = work["items"][0]
        if (total, work["total"], head["report_count"], len(head["members"])) != (count, count - 23, 24, 18):
            raise AssertionError("The load group or queue total is incorrect")
    print(f"{count} reports, {work['total']} work items, first group holds 18 distinct reports and 6 forwarded records.")
    for mode, durations in samples.items():
        print(f"{mode} median {statistics.median(durations):.1f} ms; max {max(durations):.1f} ms (9 local reads)")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("profile", choices=("review", "load"))
    parser.add_argument("--data-dir", type=Path, help="New or empty directory for a generated database")
    parser.add_argument("--count", type=int, default=300, help="Number of reports for the load profile")
    parser.add_argument("--with-ai", action="store_true", help="Check Tesseract and E5 in the review profile")
    args = parser.parse_args()
    if args.profile == "load" and args.count < 24:
        parser.error("The load profile needs at least 24 reports")
    directory = args.data_dir or Path(f"data/audit-{args.profile}")
    if directory.exists() and (not directory.is_dir() or any(directory.iterdir())):
        parser.error("Choose an empty directory so no reports are overwritten")
    database = Database(directory / "fraudbridge.sqlite3")
    database.initialize()
    evidence_storage = LocalStorage(directory / "images")
    if args.profile == "review":
        review_set(database, evidence_storage, args.with_ai)
    else:
        load_set(database, evidence_storage, args.count)
