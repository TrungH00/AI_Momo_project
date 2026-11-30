import hashlib
import io
import re
from datetime import UTC, datetime, timedelta

from fastapi import HTTPException
from PIL import Image, ImageDraw, ImageFont

from backend.core.database import Database
from backend.core.storage import ImageUpload, Storage
from backend.models.records import Attachment, record_id
from backend.schemas.core import CloseCase, EntityInput, PatternLink, ReportInput
from backend.services.case import close_case, create_case
from backend.services.inbox import request_evidence, triage
from backend.services.intake import submit
from backend.services.matching import normalize, replace_entities, save_pattern_link


SEED_ACTOR = "demo_seed"
PHONE = r"(?:\+84[ .-]?|0)[1-9](?:[ .-]?[0-9]){8,9}(?![0-9])"
RULES = (
    ("url", re.compile(r"(?:(?P<role>Link được gửi)\s*:\s*)?(?P<value>https?://[^\s<>]+)", re.I)),
    (
        "bank_account",
        re.compile(r"\b(?:STK|Số tài khoản)(?P<role> nghi vấn)?\s+(?P<issuer>[A-Z][A-Z0-9-]{1,19})\s*:\s*(?P<value>[0-9]{5,24})\b", re.I),
    ),
    (
        "phone",
        re.compile(rf"(?:(?P<role>Số người gọi|Tổng đài|Số của tôi)\s*:\s*)?(?<![\w+])(?P<value>{PHONE})", re.I),
    ),
)
ROLES = {
    "số người gọi": "suspect", "tổng đài": "hotline", "số của tôi": "victim",
    "link được gửi": "suspect", "nghi vấn": "suspect",
}


def extract_identifiers(text: str) -> list[EntityInput]:
    items = []
    spans = []
    for kind, pattern in RULES:
        for found in pattern.finditer(text):
            raw = found["value"].rstrip(".,!?;)]}")
            start, end = found.start(), found.start("value") + len(raw)
            if any(start < previous_end and previous_start < end for previous_start, previous_end in spans):
                continue
            fields = found.groupdict()
            role = ROLES.get((fields.get("role") or "").strip().casefold(), "unknown")
            if len(raw) > 2048 or end - start > 3000:
                continue
            item = EntityInput(
                kind=kind, role=role, raw_value=raw, issuer=fields.get("issuer"),
                quote=text[start:end], start_offset=start, end_offset=end,
            )
            try:
                normalize(item)
            except HTTPException:
                continue
            items.append(item)
            spans.append((start, end))
            if len(items) == 60:
                return items
    return items


SAMPLES = (
    ("in_app", 0, 12500000, "Giả danh hỗ trợ ví điện tử", "Người gọi yêu cầu tôi chuyển tiền để xác minh ví.\nSố người gọi: 0900 000 123\nLink được gửi: https://xacminh-vi.invalid/kiem-tra\nTôi đã chuyển tiền trước khi nhận ra trang không phải của MoMo."),
    ("email", 1, 8750000, "Trang giả mạo đăng nhập", "Tôi nhận được email yêu cầu cập nhật tài khoản ví. Sau đó có người gọi hướng dẫn chuyển tiền.\nSố người gọi: +84 900 000 123\nLink được gửi: https://xacminh-vi.invalid/kiem-tra"),
    ("cs", 2, 3200000, "Đề nghị xác minh tài khoản", "Tài khoản của tôi nhận tin nhắn yêu cầu vào trang xác minh để nhận hoàn tiền.\nLink được gửi: https://xacminh-vi.invalid/kiem-tra"),
    ("partner", 3, 4500000, "Yêu cầu nộp phí nhận quà", "Đối tác chuyển tiếp phản ánh về chương trình nhận quà yêu cầu nộp phí.\nSTK nghi vấn VCB: 000123456789"),
    ("in_app", 0, 2150000, "Chuyển khoản giữ chỗ", "Tôi đã chuyển tiền để giữ chỗ. Sau giao dịch người bán không phản hồi.\nSTK nghi vấn VCB: 000123456789"),
    ("cs", 1, 950000, "Yêu cầu kiểm tra tổng đài", "Tôi tự gọi để hỏi tình trạng giao dịch.\nTổng đài: 0900 000 123"),
    ("email", 4, 6800000, "Mạo danh nhân viên thu hồi tiền", "Email hứa hoàn tiền và yêu cầu tôi chuyển phí xử lý vào tài khoản nhận.\nSTK nghi vấn VCB: 000123456789"),
    ("in_app", 5, 1290000, "Lời mời nhận hoàn tiền", "Một người lạ nhắn tin hứa hoàn lại tiền từ đơn hàng cũ nếu tôi cung cấp mã xác nhận."),
    ("email", 6, 2700000, "Thanh toán trùng đơn hàng", "Tôi thấy có hai thông báo trừ tiền cho cùng một đơn hàng online."),
    ("partner", 6, 2700000, "Bản chuyển tiếp thanh toán trùng", "Đối tác gửi lại yêu cầu kiểm tra biên nhận của cùng giao dịch."),
    ("cs", 8, 4600000, "Kiểm tra khoản chuyển nhầm", "Khách gửi biên nhận và hỏi cách kiểm tra trạng thái khoản chuyển."),
    ("in_app", 8, 2020000, "Phí hoàn hàng bất thường", "Người bán yêu cầu chuyển thêm phí trước khi chấp nhận hoàn hàng."),
    ("email", 10, 1750000, "Tài khoản nhận tiền chưa rõ", "Tôi mua lại một món hàng qua mạng và đã chuyển tiền đặt cọc."),
    ("in_app", 11, 790000, "Biên nhận chưa được xác nhận", "Ứng dụng báo đã gửi tiền nhưng bên nhận chưa xác nhận."),
    ("partner", 12, 1320000, "Giao dịch đơn hàng đã hủy", "Đối tác đề nghị kiểm tra giao dịch chuyển tiền sau khi đơn hàng hủy."),
    ("email", 13, 5350000, "Tin nhắn mạo danh hỗ trợ", "Sau khi nhắn với người tự xưng là nhân viên hỗ trợ, tôi phát hiện một khoản tiền lạ."),
    ("in_app", 14, 398000, "Giao dịch đăng ký dịch vụ", "Tôi muốn rà soát phí đăng ký dịch vụ đã trừ tự động."),
    ("cs", 16, 1100000, "Kiểm tra giao dịch chờ xử lý", "Khách nhờ kiểm tra thanh toán hóa đơn chưa hoàn tất."),
    ("partner", 18, 2400000, "Thay đổi thông tin nhận tiền", "Đối tác nhận được yêu cầu cập nhật tài khoản thụ hưởng sau khi khách đã thanh toán."),
    ("email", 23, 1800000, "Thông báo nạp ví bất thường", "Email xác nhận một giao dịch nạp mà tôi không nhớ đã thực hiện."),
)


def demo_receipt(reference: str, amount: int) -> ImageUpload:
    image = Image.new("RGB", (840, 480), "#f1f3ee")
    canvas = ImageDraw.Draw(image)
    canvas.rounded_rectangle((24, 24, 816, 456), 28, fill="white")
    canvas.rounded_rectangle((54, 54, 197, 101), 8, fill="#9eff1f")
    canvas.text((71, 64), "DEMO", fill="#162214", font=ImageFont.load_default(26))
    canvas.text((54, 126), reference, fill="#22251f", font=ImageFont.load_default(31))
    canvas.text((54, 194), f"{amount:,} VND", fill="#10130d", font=ImageFont.load_default(66))
    canvas.line((54, 291, 785, 291), fill="#e3e8df", width=3)
    canvas.text((54, 328), "FRAUDBRIDGE  /  SAMPLE RECEIPT", fill="#59604e", font=ImageFont.load_default(23))
    buffer = io.BytesIO()
    image.save(buffer, "PNG")
    data = buffer.getvalue()
    return ImageUpload(Attachment(record_id(), "image/png", len(data), hashlib.sha256(data).hexdigest()), data)


def seeded(connection) -> bool:
    return connection.execute(
        "SELECT 1 FROM audit_logs WHERE actor = ? AND action = 'case_created' LIMIT 1", (SEED_ACTOR,)
    ).fetchone() is not None


def seed_demo(database: Database, storage: Storage) -> None:
    with database.session() as connection:
        if seeded(connection):
            return

    now = datetime.now(UTC)
    reports = []
    for index, (source, days, amount, subject, body) in enumerate(SAMPLES):
        ref = f"FB-{1048 - index}"
        transaction = "TX-DEMO-040" if index == 9 else f"TX-DEMO-{48 - index:03}"
        report = ReportInput(description=f"{subject}\n\n{body}", amount_vnd=amount, transaction_ref=transaction)
        files = [demo_receipt(ref, amount)] if index in {0, 1, 3, 6, 8} else []
        item, _ = submit(database, storage, report, files, source=source, source_ref=ref, actor=SEED_ACTOR)
        created_at = (now - timedelta(days=days, minutes=7 * index)).isoformat(timespec="milliseconds")
        reports.append((item["id"], report.description, created_at))

    with database.session(write=True) as connection:
        if seeded(connection):
            return
        for report_id, text, created_at in reports:
            connection.execute("UPDATE reports SET created_at = ?, updated_at = ? WHERE id = ?", (created_at, created_at, report_id))
            connection.execute("UPDATE audit_logs SET created_at = ? WHERE report_id = ? AND action = 'report_received'", (created_at, report_id))
            items = extract_identifiers(text)
            if items:
                replace_entities(connection, report_id, items, SEED_ACTOR)
        ids = [row[0] for row in reports]
        triage(connection, ids[0], True, None, SEED_ACTOR)
        request_evidence(connection, ids[2], "Bạn vui lòng gửi thêm ảnh tin nhắn có đường dẫn.", SEED_ACTOR)
        save_pattern_link(connection, PatternLink(
            report_id=ids[0], related_report_id=ids[7],
            reason="Cả hai lời kể đều có người liên hệ và yêu cầu xác nhận.", similarity=0.72,
        ))
        create_case(connection, "Đối soát giữ chỗ và phí nhận quà", [ids[3], ids[4]], SEED_ACTOR)
        create_case(connection, "Kiểm tra giao dịch đã hủy", [ids[10], ids[14]], SEED_ACTOR)
        resolved = create_case(connection, "Đối soát thông báo thanh toán trùng", [ids[8], ids[9]], SEED_ACTOR)
        close_case(connection, resolved, CloseCase(outcome="no_fraud", resolution="Đã đối soát biên nhận. Chỉ có một giao dịch hoàn tất."), SEED_ACTOR)
