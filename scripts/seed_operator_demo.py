import argparse
from datetime import UTC, datetime, timedelta, timezone
from pathlib import Path

from backend.core.database import Database
from backend.core.settings import Settings
from backend.core.storage import LocalStorage
from backend.demo_data import demo_receipt
from backend.schemas.core import ReportInput, Source
from backend.services.analysis_jobs import process_one
from backend.services.intake import submit


DEMO_DIR = Path("data/operator-demo-50")
VIETNAM = timezone(timedelta(hours=7))
ACTOR = "operator_demo_seed"
TOTAL = 50

SURNAMES = ("Nguyễn", "Trần", "Lê", "Phạm", "Hoàng", "Vũ", "Đặng", "Bùi", "Đỗ", "Hồ")
GIVEN_NAMES = ("Minh An", "Ngọc Bình", "Gia Chi", "Quang Duy", "Thanh Hà")

CAMPAIGNS = (
    ("Giả danh hỗ trợ ví", "Điện thoại", "Số người gọi: 0900 004 501", (
        "Người gọi tự xưng là nhân viên ví, yêu cầu tôi chuyển tiền để mở khóa tài khoản.",
        "Tôi được hướng dẫn gửi tiền vào ví lạ rồi chụp lại biên nhận để xác minh.",
        "Người gọi đọc tên tôi rồi nói ví có lỗi và hối chuyển ngay một khoản kiểm tra.",
        "Sau khi tôi chuyển tiền, người gọi tiếp tục đòi nộp thêm phí để trả lại số dư.",
    )),
    ("Trang giả mạo xác minh tài khoản", "Tin nhắn", "Đường dẫn nghi vấn: https://vi-tro-giup.invalid/xac-minh", (
        "Tin nhắn báo ví sắp bị khóa và dẫn tôi đến một trang yêu cầu nhập mã xác nhận.",
        "Trang nhận dạng giống ví, nhưng khi mở từ ứng dụng tôi không thấy yêu cầu xác minh nào.",
        "Tôi nhận email cập nhật hồ sơ, sau khi đăng nhập qua trang đó thì có giao dịch lạ.",
        "Người lạ nhắn có thể hoàn tiền nếu tôi điền thông tin tài khoản vào trang đã gửi.",
    )),
    ("Thu phí nhận lại tiền", "Mạng xã hội", "STK nghi vấn VCB: 000000004503", (
        "Một trang tự xưng có thể lấy lại tiền đã mất, yêu cầu tôi chuyển phí trước.",
        "Sau khi tôi báo bị lừa, có người nhắn riêng và gửi tài khoản để đóng phí xử lý.",
        "Tôi được hứa hoàn tiền trong ngày nếu đóng phí mở hồ sơ qua chuyển khoản.",
        "Bên nhận tiền nói cần thêm phí xác minh rồi chặn tin nhắn của tôi.",
    )),
    ("Giả danh đơn vị giao hàng", "Tin nhắn", "Số người gọi: 0900 004 504", (
        "Người gọi bảo tôi chuyển tiền cho đơn hàng, sau đó nói tôi vừa đăng ký gói giao hàng.",
        "Tôi được yêu cầu nộp thêm phí hủy gói dù chưa đặt giao hàng lần nào.",
        "Người tự xưng là shipper xin tôi chuyển khoản COD rồi xóa tin nhắn.",
        "Số này gọi ngay lúc giao hàng và nói cần chuyển vào ví khác để nhận hàng.",
    )),
    ("Ứng dụng cộng tác viên giả", "Mạng xã hội", "Đường dẫn nghi vấn: https://viec-tai-nha.invalid/nhiem-vu", (
        "Nhóm tuyển cộng tác viên bắt tôi nạp tiền để hoàn thành đơn rồi mới rút được hoa hồng.",
        "Sau vài nhiệm vụ nhỏ, trang báo tôi phải nâng hạn mức để lấy lại tiền đã nạp.",
        "Tôi hoàn thành đơn theo hướng dẫn nhưng tiền bị giữ vì hệ thống báo sai thao tác.",
        "Quản trị nhóm yêu cầu nộp phí mở khóa trước khi cho rút tiền làm nhiệm vụ.",
    )),
    ("Đặt cọc giữ chỗ qua mạng", "Mạng xã hội", "STK nghi vấn MBB: 000000004506", (
        "Tôi chuyển tiền giữ căn hộ, người đăng tin hủy lịch xem rồi ngừng trả lời.",
        "Người bán yêu cầu đặt cọc để giữ vé, nhưng tôi không nhận được vé sau khi thanh toán.",
        "Sau khi nhận cọc thuê phòng, người liên hệ gửi địa chỉ không tồn tại.",
        "Tôi đặt cọc mua hàng theo yêu cầu rồi tài khoản bán hàng biến mất.",
    )),
)

INDEPENDENT = (
    ("Thanh toán hiển thị hai lần", "Tôi thấy hai thông báo cho cùng một lần thanh toán tại quầy và muốn kiểm tra số tiền thực trừ."),
    ("Hoàn tiền chưa về ví", "Cửa hàng báo đã hủy đơn, nhưng số dư ví chưa có khoản hoàn tương ứng."),
    ("Chuyển khoản nhầm người nhận", "Tôi nhập nhầm người nhận và muốn tra lại giao dịch để được hướng dẫn."),
    ("Số dư chưa cập nhật sau khi nạp", "Ngân hàng đã báo trừ tiền, còn ví chưa hiển thị khoản nạp vừa thực hiện."),
    ("Mã QR tại quầy không đúng", "Tên người nhận sau khi quét mã khác với tên cửa hàng nên tôi muốn kiểm tra giao dịch."),
    ("Phí dịch vụ hiển thị khác dự kiến", "Khoản quyết toán có thêm phí mà tôi chưa thấy khi xác nhận thanh toán."),
    ("Thanh toán hóa đơn còn treo", "Ví báo thành công, nhưng bên cung cấp dịch vụ vẫn ghi hóa đơn chưa thanh toán."),
    ("Giao dịch thất bại vẫn có thông báo trừ", "Tôi thử thanh toán một lần, màn hình báo lỗi trong khi ngân hàng gửi thông báo trừ tiền."),
    ("Đơn hàng hủy sau khi thanh toán", "Bên bán hủy đơn vì hết hàng. Tôi gửi biên nhận để nhờ đối soát khoản hoàn."),
    ("Phát sinh khoản trừ định kỳ", "Tôi thấy khoản gia hạn dịch vụ sau khi đã gửi yêu cầu ngừng gói."),
    ("Tên người hưởng không khớp", "Tên người hưởng hiện trong lịch sử khác với tên tôi đã chọn trước lúc gửi."),
    ("Giá trị hóa đơn thay đổi", "Số tiền trên biên nhận khác số tiền cửa hàng báo trước khi tôi thanh toán."),
    ("Thông báo giao dịch đến muộn", "Tôi nhận thông báo sau khi rời cửa hàng và muốn biết giờ giao dịch thực tế."),
    ("Đối soát khoản giữ chỗ", "Tôi đã tất toán tại quầy nhưng còn một khoản giữ chỗ trong lịch sử."),
    ("Thanh toán máy bán hàng không nhận hàng", "Máy báo hết thời gian sau khi tôi thanh toán. Tôi gửi ảnh biên nhận để nhờ đối soát."),
    ("Khoản nạp thẻ chưa nhận", "Tài khoản đã bị trừ, nhưng dịch vụ chưa ghi nhận số dư nạp."),
    ("Thanh toán vé nhưng chưa có mã", "Tôi thanh toán xong mà ứng dụng bán vé chưa cấp mã sử dụng."),
    ("Bên nhận chưa thấy giao dịch", "Ví báo giao dịch hoàn tất nhưng người nhận bảo chưa thấy tiền."),
    ("Yêu cầu xem lại khoản trừ nhỏ", "Tôi muốn biết khoản trừ trong lịch sử thuộc dịch vụ nào vì nội dung hiển thị quá ngắn."),
    ("Hóa đơn thanh toán còn báo nợ", "Đơn vị cung cấp gửi nhắc nợ sau khi tôi trả qua ví, nên tôi gửi lại biên nhận."),
    ("Kiểm tra giao dịch sau đổi thiết bị", "Tôi muốn đối soát lần thanh toán đầu tiên sau khi chuyển sang điện thoại mới."),
)


def submission(index: int) -> tuple[str, str, str, str, str]:
    if index < 24:
        title, channel, indicator, messages = CAMPAIGNS[index // 4]
        return title, messages[index % 4], channel, indicator, "Nghi ngờ lừa đảo"
    if index < 26:
        title = "Hỏi lại thông tin tổng đài"
        message = "Tôi ghi số tổng đài để hỏi về biên nhận, số này xuất hiện trong phần hỗ trợ tôi đã lưu."
        hotline = "0900 004 501" if index == 24 else "0900 004 504"
        return title, message, "Điện thoại", f"Số tổng đài: {hotline}", "Cần xác minh giao dịch"
    title, message = INDEPENDENT[index - 26]
    return title, message, "Trong ứng dụng", "", "Cần xác minh giao dịch"


def seed() -> tuple[int, int]:
    db = Database(DEMO_DIR / "fraudbridge.sqlite3")
    db.initialize()
    storage = LocalStorage(DEMO_DIR / "images")
    first = datetime(2026, 12, 2, 9, 12, tzinfo=VIETNAM)
    originals = {47: 0, 48: 0, 49: 8}
    with db.session() as connection:
        foreign_report = connection.execute(
            """SELECT 1 FROM reports r WHERE NOT EXISTS (
                   SELECT 1 FROM audit_logs a WHERE a.report_id = r.id AND a.action = 'report_received' AND a.actor = ?
               ) LIMIT 1""", (ACTOR,),
        ).fetchone()
        if foreign_report:
            raise RuntimeError("Thư mục demo đang chứa dữ liệu ngoài bộ mẫu.")

    created = 0
    for index in range(TOTAL):
        original = originals.get(index, index)
        title, message, channel, indicator, category = submission(original)
        received = first - timedelta(minutes=53 * original + 47 * (index != original))
        occurred = (first - timedelta(minutes=53 * original + 17)).astimezone(UTC)
        name = f"{SURNAMES[original % len(SURNAMES)]} {GIVEN_NAMES[original // len(SURNAMES)]}"
        phone = f"0900 005 {original + 101:03d}"
        amount = (120_000 + original * 137_000) if original % 4 else (6_200_000 + original * 415_000)
        transaction = f"TX-OP-{original + 1:03d}"
        description = "\n".join(filter(None, (
            title, f"\n{message}", indicator, f"\nHọ và tên: {name}", f"Số điện thoại của tôi: {phone}",
            f"Loại phản ánh: {category}", f"Thời điểm xảy ra (UTC): {occurred.isoformat(timespec='seconds')}",
            f"Kênh xảy ra sự việc: {channel}",
        )))
        ref = f"FB-{index + 2001}"
        source: Source = {47: "cs", 48: "email", 49: "partner"}.get(index, "in_app")
        result, new = submit(
            db, storage, ReportInput(description=description, transaction_ref=transaction, amount_vnd=amount),
            [demo_receipt(transaction, amount)], source=source, source_ref=ref,
            origin_ref=f"OP-{original}" if original in {0, 8} else None, actor=ACTOR,
        )
        if new:
            created += 1
            stamp = received.astimezone(UTC).isoformat(timespec="milliseconds")
            with db.session(write=True) as connection:
                connection.execute("UPDATE reports SET created_at = ?, updated_at = ?, urgent = ? WHERE id = ?",
                                   (stamp, stamp, original in {0, 4, 12}, result["id"]))
                connection.execute("UPDATE audit_logs SET created_at = ? WHERE report_id = ? AND action = 'report_received'",
                                   (stamp, result["id"]))

    while process_one(db, storage, Settings.high_amount_vnd):
        pass
    with db.session() as connection:
        done = connection.execute("SELECT count(*) FROM analysis_jobs WHERE state = 'done'").fetchone()[0]
    return created, done


if __name__ == "__main__":
    argparse.ArgumentParser(description="Nạp 50 phản ánh giả lập vào data/operator-demo-50.").parse_args()
    created, done = seed()
    print(f"Thêm {created} phản ánh. Đã phân tích {done}/{TOTAL} phản ánh mẫu.")
