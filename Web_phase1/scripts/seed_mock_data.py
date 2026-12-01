import json
from pathlib import Path

MOCK_REPORTS = [
    {
        "report_code": "BR-001245",
        "source": "in_app",
        "created_at": "12/04/2025 14:20",
        "amount": 2500000,
        "content": (
            "Số 0901234567 gọi giả danh công an thông báo tôi liên quan vụ án rửa tiền, "
            "gửi link http://congan-gov.info và yêu cầu chuyển 2500000đ vào STK 123456789012 để xác minh."
        ),
    },
    {
        "report_code": "BR-001246",
        "source": "email",
        "created_at": "12/04/2025 15:05",
        "amount": 5000000,
        "content": (
            "Tôi nhận cuộc gọi từ số 0901234567 tự xưng cán bộ điều tra, đe dọa phong tỏa tài sản "
            "và bắt chuyển 5000000đ vào tài khoản 123456789012."
        ),
    },
    {
        "report_code": "BR-001247",
        "source": "cs",
        "created_at": "12/04/2025 16:10",
        "amount": 2500000,
        "content": (
            "Báo cáo gửi lại: lúc 14h20 tôi bị số 0901234567 giả danh công an lừa chuyển 2.500.000đ "
            "vào STK 123456789012 qua link http://congan-gov.info."
        ),
    },
    {
        "report_code": "BR-001248",
        "source": "in_app",
        "created_at": "11/04/2025 09:30",
        "amount": 850000,
        "content": (
            "Có người gọi từ số 0988777666 giả danh shipper Giao Hàng Nhanh nói có đơn 0 đồng, "
            "nhắn link http://ghn-kh.com bảo chuyển 850000đ vào STK 190388889999 để hủy gói hội viên."
        ),
    },
    {
        "report_code": "BR-001249",
        "source": "partner",
        "created_at": "11/04/2025 11:15",
        "amount": 1200000,
        "content": (
            "Người lạ dùng số 0977111222 mạo danh nhân viên giao hàng thông báo đăng ký nhầm gói thành viên, "
            "yêu cầu truy cập web giả mạo và chuyển 1200000đ sang STK 999988887777 để hủy tự động trừ tiền."
        ),
    },
    {
        "report_code": "BR-001250",
        "source": "in_app",
        "created_at": "10/04/2025 20:00",
        "amount": 12000000,
        "content": (
            "Bị dụ làm cộng tác viên chốt đơn nhận hoa hồng trên Telegram, chuyển 12000000đ nhưng không rút được tiền."
        ),
    },
]


def export_mock_data():
    output_file = Path(__file__).parent / "mock_reports.json"
    output_file.write_text(json.dumps(MOCK_REPORTS, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Đã tạo thành công {len(MOCK_REPORTS)} báo cáo mẫu tại: {output_file}")


if __name__ == "__main__":
    export_mock_data()
