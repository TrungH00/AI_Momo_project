from app.ai.extractor import extract_report, precheck_report
from app.ai.embedder import find_similar_patterns
from app.ai.copilot import analyze_case_overview, ask_copilot


def run_all_tests():
    # 1. Test Mobile Pre-check (gemini-3.5-flash-lite)
    print("=== 1. TEST MOBILE PRE-CHECK ===")
    pre = precheck_report("Tôi vừa bị lừa chuyển 2 triệu cho shipper giả", has_images=False)
    print(pre.model_dump_json(indent=2, ensure_ascii=False))

    # 2. Test Feature 2: Trích xuất & PII Masking (gemini-3.5-flash-lite)
    print("\n=== 2. TEST FEATURE 2 EXTRACTION ===")
    r1_text = (
        "Lúc 14:20 ngày 12/04/2025, số 0901234567 gọi giả danh công an nói tôi liên quan vụ án rửa tiền, "
        "gửi link http://congan-gov.info và yêu cầu chuyển 2500000đ vào STK 123456789012 để xác minh."
    )
    ext = extract_report(r1_text)
    print(ext.model_dump_json(indent=2, ensure_ascii=False))

    # 3. Test Feature 3: Pattern Matching (gemini-embedding-2 + gemini-3.5-flash-lite)
    print("\n=== 3. TEST FEATURE 3 PATTERN MATCHING ===")
    target = {"report_id": "BR-001245", "scam_summary": ext.scam_summary}
    candidates = [
        {
            "report_id": "BR-001246",
            "scam_summary": "Đối tượng gọi điện mạo danh cán bộ điều tra thông báo nạn nhân dính đường dây rửa tiền và yêu cầu chuyển tiền xác minh.",
        },
        {
            "report_id": "BR-001250",
            "scam_summary": "Lừa tuyển cộng tác viên chốt đơn nhận hoa hồng trên Telegram.",
        },
    ]
    links = find_similar_patterns(target, candidates, threshold=0.75)
    for link in links:
        print(link.model_dump_json(indent=2, ensure_ascii=False))

    # 4. Test Feature 4: Case Overview & AI Copilot (gemini-4-hydrogen)
    print("\n=== 4. TEST FEATURE 4 CASE OVERVIEW & COPILOT ===")
    case_docs = [
        {
            "report_code": "BR-001245",
            "source": "In-App",
            "created_at": "12/04/2025 14:20",
            "amount": "2.500.000đ",
            "content": r1_text,
        },
        {
            "report_code": "BR-001246",
            "source": "Email",
            "created_at": "12/04/2025 15:05",
            "amount": "5.000.000đ",
            "content": "Kẻ gian dùng số 0901234567 giả danh công an yêu cầu chuyển 5000000đ vào STK 123456789012.",
        },
    ]
    overview = analyze_case_overview(case_docs)
    print("Case Overview:\n", overview.model_dump_json(indent=2, ensure_ascii=False))

    ans = ask_copilot(case_docs, "Các báo cáo này dùng chung số tài khoản và số điện thoại nào?")
    print("\nCopilot Answer:\n", ans.model_dump_json(indent=2, ensure_ascii=False))


if __name__ == "__main__":
    run_all_tests()
