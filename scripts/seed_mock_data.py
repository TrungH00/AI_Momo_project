import argparse
from pathlib import Path

from backend.core.database import Database
from backend.core.storage import LocalStorage
from backend.schemas.core import ReportInput
from backend.services.intake import submit


SAMPLES = (
    ("in_app", 2500000, "Giả danh công an và yêu cầu chuyển tiền xác minh.\nSố người gọi: 0900 000 211"),
    ("email", 5000000, "Tự xưng cán bộ điều tra, đe dọa phong tỏa và yêu cầu xác minh.\nSố người gọi: +84 900 000 211"),
    ("cs", 2500000, "Chuyển tiếp phản ánh cuộc gọi mạo danh.\nSố người gọi: 0900 000 211"),
    ("in_app", 850000, "Giả danh shipper, gửi link hủy gói hội viên.\nLink được gửi: https://giao-hang.invalid/huy"),
    ("partner", 1200000, "Mạo danh nhân viên giao hàng và yêu cầu nộp phí hủy gói hội viên."),
    ("in_app", 12000000, "Được mời làm cộng tác viên nhận hoa hồng, sau khi nộp phí thì không rút được tiền."),
    ("email", 560000, "Email yêu cầu cập nhật tài khoản.\nLink được gửi: https://cap-nhat.invalid/vi"),
    ("cs", 780000, "Khách được nhắn yêu cầu xác minh ví và nhập thông tin đăng nhập."),
    ("partner", 1300000, "Người bán yêu cầu đặt cọc.\nSTK nghi vấn VCB: 000000000183"),
    ("in_app", 3250000, "Đã chuyển khoản giữ chỗ nhưng người bán mất liên lạc."),
    ("email", 4630000, "Nhận nhiều thông báo trừ tiền cho một giao dịch, chưa xác định có bị trừ trùng."),
    ("cs", 0, "Khách cần đối soát một giao dịch đã báo hủy."),
)


def seed(data_dir: Path) -> int:
    db = Database(data_dir / "fraudbridge.sqlite3")
    db.initialize()
    storage = LocalStorage(data_dir / "images")
    created = 0
    for index, (source, amount, description) in enumerate(SAMPLES, start=1):
        reference = f"AI-DEMO-{index:02d}"
        origin = "AI-DEMO-FORWARD" if index in {1, 3} else None
        _, new = submit(
            db, storage, ReportInput(description=description, amount_vnd=amount, transaction_ref=reference), [],
            source=source, source_ref=reference, origin_ref=origin, actor="demo_seed",
        )
        created += int(new)
    return created


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Nạp 12 phản ánh tổng hợp vào SQLite FraudBridge.")
    parser.add_argument("--data-dir", type=Path, default=Path("data/ai-demo"))
    args = parser.parse_args()
    print(f"Đã thêm {seed(args.data_dir)}/{len(SAMPLES)} phản ánh mẫu.")
