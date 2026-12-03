from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator


Source = Literal["in_app", "email", "cs", "partner"]
ReportStatus = Literal["received", "in_review", "resolved"]
EntityKind = Literal["phone", "bank_account", "url"]
EntityRole = Literal["suspect", "victim", "hotline", "unknown"]
CaseOutcome = Literal["confirmed_fraud", "no_fraud", "inconclusive"]
Priority = Literal["01", "02", "03"]
WorkQueueScope = Literal["all", "focus", "priority", "linked", "duplicates"]
Identifier = Annotated[str, StringConstraints(pattern=r"^[a-f0-9]{32}$")]
Reference = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=160)]
Amount = Annotated[int, Field(ge=0, le=10**15)]


class InputModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class ReportInput(InputModel):
    description: str = Field(min_length=1, max_length=12_000)
    transaction_ref: Reference | None = None
    amount_vnd: Amount | None = None

    @model_validator(mode="after")
    def require_text(self) -> "ReportInput":
        if not self.description.strip():
            raise ValueError("description must contain text")
        return self


class LookupInput(InputModel):
    lookup_code: str = Field(min_length=24, max_length=64)


class TriageInput(InputModel):
    urgent: bool
    amount_vnd: Amount | None = None


class RequestEvidence(InputModel):
    message: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=600)]


class EntityInput(InputModel):
    kind: EntityKind
    role: EntityRole
    raw_value: str = Field(min_length=1, max_length=2048)
    issuer: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=32)] | None = None
    attachment_id: Identifier | None = None
    start_offset: int | None = Field(default=None, ge=0)
    end_offset: int | None = Field(default=None, ge=1)
    quote: str = Field(min_length=1, max_length=3000)

    @model_validator(mode="after")
    def validate_anchor(self) -> "EntityInput":
        if self.attachment_id is None:
            if self.start_offset is None or self.end_offset is None or self.end_offset <= self.start_offset:
                raise ValueError("report evidence needs a valid start_offset and end_offset")
        elif self.start_offset is not None or self.end_offset is not None:
            raise ValueError("image evidence uses attachment_id")
        if not self.raw_value.strip() or self.raw_value not in self.quote:
            raise ValueError("quote must contain raw_value")
        if self.issuer is not None and self.kind != "bank_account":
            raise ValueError("issuer applies only to bank_account")
        return self


class EntitiesInput(InputModel):
    entities: list[EntityInput] = Field(max_length=60)


class PatternLink(InputModel):
    report_id: Identifier
    related_report_id: Identifier
    reason: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)]
    similarity: float = Field(ge=0, le=1)


class CaseMembers(InputModel):
    report_ids: list[Identifier] = Field(min_length=1, max_length=100)


class AnalysisBatchInput(InputModel):
    report_ids: list[Identifier] = Field(min_length=1, max_length=20)


class CaseInput(CaseMembers):
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=160)]


WorkItemId = Annotated[str, StringConstraints(pattern=r"^[a-f0-9]{64}$")]


class WorkCaseInput(CaseInput):
    work_id: WorkItemId


class SplitWorkItem(InputModel):
    work_id: WorkItemId
    report_id: Identifier


class CloseCase(InputModel):
    outcome: CaseOutcome
    resolution: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)]
    customer_response: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)] | None = None
    blacklist_entity_ids: list[Identifier] = Field(default_factory=list, max_length=60)

    @model_validator(mode="after")
    def validate_blacklist(self) -> "CloseCase":
        if self.blacklist_entity_ids and self.outcome != "confirmed_fraud":
            raise ValueError("blacklist requires confirmed_fraud")
        return self
