import os
from pathlib import Path
from typing import List, Optional
from PIL import Image
from google.genai import types

from app.ai.client import ai_client, GEMINI_MODEL_FAST
from app.ai.pii_masker import PIIMasker
from app.schemas.ai_extraction import AIExtractionResult, PreCheckResult

PROMPT_DIR = Path(__file__).parent / "prompts"
ENABLE_PII_MASKING = os.getenv("ENABLE_PII_MASKING", "true").lower() == "true"
masker = PIIMasker()


def _load_prompt(filename: str) -> str:
    return (PROMPT_DIR / filename).read_text(encoding="utf-8").strip()


def extract_report(report_text: str, image_paths: Optional[List[str]] = None) -> AIExtractionResult:
    """Feature 2: Đọc ảnh (OCR) + lời khai, trích xuất thực thể, Evidence Mapping và chấm điểm."""
    system_prompt = _load_prompt("extraction_prompt.txt")
    mapping = {}

    processed_text = report_text
    if ENABLE_PII_MASKING:
        processed_text, mapping = masker.mask(report_text)

    contents = [f"{system_prompt}\n\n--- LỜI KHAI KHÁCH HÀNG ---\n{processed_text}"]
    if image_paths:
        for img_path in image_paths:
            if os.path.exists(img_path):
                contents.append(Image.open(img_path))

    response = ai_client.models.generate_content(
        model=GEMINI_MODEL_FAST,
        contents=contents,
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
            response_schema=AIExtractionResult,
            temperature=0.1,
        ),
    )

    raw_json = response.text
    if ENABLE_PII_MASKING and mapping:
        raw_json = masker.unmask(raw_json, mapping)

    return AIExtractionResult.model_validate_json(raw_json)


def precheck_report(report_text: str, has_images: bool = False) -> PreCheckResult:
    """Trang 1 Mobile: Kiểm tra nhanh thông tin thiếu để bật pop-up nhắc khách hàng."""
    system_prompt = _load_prompt("precheck_prompt.txt")
    prompt = (
        f"{system_prompt}\n\n"
        f"Khách hàng đã đính kèm ảnh chưa: {'Có' if has_images else 'Chưa'}\n"
        f"Lời khai: {report_text}"
    )

    response = ai_client.models.generate_content(
        model=GEMINI_MODEL_FAST,
        contents=prompt,
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
            response_schema=PreCheckResult,
            temperature=0.2,
        ),
    )
    return PreCheckResult.model_validate_json(response.text)
