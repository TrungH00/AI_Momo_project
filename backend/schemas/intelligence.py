from typing import Annotated, Literal

from pydantic import BaseModel, StringConstraints

from backend.schemas.core import EntityKind, EntityRole, Identifier, InputModel


class Tactic(BaseModel):
    key: str
    label: str
    quote: str
    attachment_id: Identifier | None = None


class ImageReading(BaseModel):
    attachment_id: Identifier
    status: Literal["read", "empty", "unavailable"]
    text: str = ""


class AIReview(BaseModel):
    scam_pattern: str
    scam_summary: str
    missing_info: list[str]


class ReportAnalysis(BaseModel):
    tactic: Tactic | None = None
    images: list[ImageReading]
    analyzed_at: str
    ai_review: AIReview | None = None


class ReportCompleteness(BaseModel):
    state: Literal["ready", "needs_info"]
    missing: list[str]


class SourceCitation(BaseModel):
    report_id: Identifier
    report_ref: str | None
    quote: str
    attachment_id: Identifier | None = None
    entity_id: Identifier | None = None
    verified: bool = False


class EvidenceGroup(BaseModel):
    kind: EntityKind
    role: EntityRole
    value: str
    issuer: str
    state: Literal["shared", "different", "review"]
    sources: list[SourceCitation]


class CaseComparison(BaseModel):
    groups: list[EvidenceGroup]


class CaseQuestion(InputModel):
    question: Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=400)]


class CaseAnswer(BaseModel):
    answer: str
    sources: list[SourceCitation]
