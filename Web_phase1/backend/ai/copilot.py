from pathlib import Path
from typing import List, Dict
from google.genai import types

from app.ai.client import ai_client, GEMINI_MODEL_SMART
from app.schemas.ai_extraction import CaseOverviewAI, CopilotAnswer

PROMPT_DIR = Path(__file__).parent / "prompts"


def _load_prompt(filename: str) -> str:
    return (PROMPT_DIR / filename).read_text(encoding="utf-8").strip()


def _format_case_context(case_reports: List[Dict]) -> str:
    blocks = []
    for r in case_reports:
        blocks.append(
            f"[{r.get('report_code', 'UNKNOWN')}] | Nguồn: {r.get('source', 'N/A')} | "
            f"Thời gian: {r.get('created_at', 'N/A')} | Số tiền: {r.get('amount', 'N/A')}\n"
            f"Nội dung & Bằng chứng: {r.get('content', '')}"
        )
    return "\n\n---\n\n".join(blocks)


def analyze_case_overview(case_reports: List[Dict]) -> CaseOverviewAI:
    """Feature 4: Sinh bảng 'Phân tích và đối chiếu' (%) và 'Kết luận gợi ý từ AI'."""
    context = _format_case_context(case_reports)
    prompt = (
        "Bạn là Fraud Operations Analyst. Dựa trên các báo cáo trong cùng một Case dưới đây, "
        "hãy chấm mức độ trùng khớp (%) cho 5 tiêu chí cố định: "
        "'Thông tin tài khoản', 'Thiết bị giao dịch', 'Địa chỉ IP', 'Hành vi giao dịch', 'Thời gian giao dịch'. "
        "Nếu thiếu thông tin thiết bị/IP, hãy đánh giá ước lượng mức độ nhất quán dựa trên kịch bản (50-70%). "
        "Sau đó viết đoạn kết luận gợi ý ngắn gọn (2-3 câu) và mức độ rủi ro.\n\n"
        f"{context}"
    )
    response = ai_client.models.generate_content(
        model=GEMINI_MODEL_SMART,
        contents=prompt,
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
            response_schema=CaseOverviewAI,
            temperature=0.1,
        ),
    )
    return CaseOverviewAI.model_validate_json(response.text)


def ask_copilot(case_reports: List[Dict], question: str) -> CopilotAnswer:
    """Feature 4: Trả lời câu hỏi của Analyst về Case kèm trích dẫn bằng chứng gốc."""
    system_prompt = _load_prompt("copilot_prompt.txt")
    context = _format_case_context(case_reports)
    prompt = (
        f"{system_prompt}\n\n"
        f"=== DỮ LIỆU CASE ===\n{context}\n\n"
        f"=== CÂU HỎI CỦA ANALYST ===\n{question}"
    )
    response = ai_client.models.generate_content(
        model=GEMINI_MODEL_SMART,
        contents=prompt,
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
            response_schema=CopilotAnswer,
            temperature=0.1,
        ),
    )
    return CopilotAnswer.model_validate_json(response.text)
