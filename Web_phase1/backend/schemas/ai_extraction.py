from typing import List, Literal
from pydantic import BaseModel, Field


# --- FEATURE 2: AI REPORT INTELLIGENCE & MOBILE PRE-CHECK ---
class ExtractedEntity(BaseModel):
    entity_type: Literal["phone", "bank_account", "url", "amount", "datetime", "device", "other"]
    value: str = Field(..., description="Giá trị đã chuẩn hóa (ví dụ SĐT viết liền không dấu cách)")
    evidence_quote: str = Field(..., description="Trích dẫn nguyên văn câu văn hoặc mô tả vị trí trong ảnh")
    source_type: Literal["text", "image"] = Field(..., description="Nguồn trích xuất từ văn bản hay ảnh")


class AIExtractionResult(BaseModel):
    scam_pattern: Literal[
        "fake_shipper",
        "fake_authority",
        "advance_fee_scam",
        "account_takeover",
        "fake_investment",
        "other",
    ]
    scam_summary: str = Field(..., description="Tóm tắt ngắn gọn diễn biến lừa đảo trong 2-3 câu")
    entities: List[ExtractedEntity] = Field(default_factory=list)
    missing_info: List[str] = Field(default_factory=list)
    completeness_score: int = Field(..., ge=0, le=100)
    is_ready_for_investigation: bool


class PreCheckResult(BaseModel):
    is_sufficient: bool
    missing_prompts: List[str] = Field(
        default_factory=list,
        description="Tối đa 2 câu hỏi gợi ý cực ngắn gọn, thân thiện cho người lớn tuổi",
    )


# --- FEATURE 3: CROSS-REPORT PATTERN MATCHING ---
class PatternMatchResult(BaseModel):
    source_report_id: str
    target_report_id: str
    link_type: Literal["unconfirmed_similarity"] = "unconfirmed_similarity"
    similarity_score: float = Field(..., ge=0.0, le=1.0)
    explanation: str = Field(..., description="Lý do giải thích sự tương đồng thủ đoạn cho Analyst")


# --- FEATURE 4: CASE WORKSPACE & AI COPILOT ---
class ComparisonCriterion(BaseModel):
    criterion_name: str
    match_percentage: int = Field(..., ge=0, le=100)
    status: Literal["Trùng khớp", "Khác biệt"]


class CaseOverviewAI(BaseModel):
    comparison_table: List[ComparisonCriterion]
    suggested_conclusion: str
    risk_level: Literal["Cao", "Trung bình", "Thấp"]


class EvidenceCitation(BaseModel):
    report_code: str
    quote: str
    source_label: str


class CopilotAnswer(BaseModel):
    answer: str
    citations: List[EvidenceCitation] = Field(default_factory=list)
