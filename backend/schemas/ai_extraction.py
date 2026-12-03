from typing import Annotated, Literal

from pydantic import BaseModel, Field, StringConstraints

from backend.schemas.core import InputModel


class PreCheckInput(InputModel):
    description: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=12000)]
    has_images: bool = False
    has_transaction: bool = False
    has_amount: bool = False


class PreCheckResult(BaseModel):
    missing_prompts: list[Annotated[str, StringConstraints(min_length=1, max_length=180)]] = Field(max_length=2)


class PreCheckDraft(BaseModel):
    fields: list[Literal["transaction", "amount", "images"]] = Field(max_length=2)


class TextEntity(BaseModel):
    entity_type: Literal["phone", "bank_account", "url"]
    value: str = Field(min_length=1, max_length=2048)
    evidence_quote: str = Field(min_length=1, max_length=3000)
    issuer: str = Field(max_length=20)


class AIExtractionResult(BaseModel):
    scam_pattern: Literal[
        "fake_shipper", "fake_authority", "advance_fee_scam", "account_takeover", "fake_investment", "other",
    ]
    scam_summary: str = Field(min_length=1, max_length=800)
    missing_info: list[Annotated[str, StringConstraints(min_length=1, max_length=180)]] = Field(max_length=4)
    entities: list[TextEntity] = Field(max_length=30)


class ImageText(BaseModel):
    text: str = Field(max_length=12000)


class CopilotSources(BaseModel):
    citations: list[int] = Field(max_length=3)
