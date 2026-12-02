from typing import Annotated, Any, Literal

from pydantic import BaseModel, Field

from backend.schemas.core import CaseOutcome, EntityKind, EntityRole, Identifier, Priority, ReportStatus, Source
from backend.schemas.intelligence import ReportAnalysis, ReportCompleteness


class Tracking(BaseModel):
    lookup_code: str
    status: ReportStatus
    step: Literal[1, 2, 3]
    evidence_request: str | None
    evidence_request_id: Identifier | None
    updated_at: str


class Submitted(Tracking):
    id: Identifier


class CustomerResponse(BaseModel):
    message: str
    updated_at: str


class TrackingResult(Submitted):
    received_at: str
    evaluation_started_at: str | None
    response: CustomerResponse | None


class AttachmentView(BaseModel):
    id: Identifier
    media_type: Literal["image/jpeg", "image/png", "image/webp"]
    size: int


class RiskFactors(BaseModel):
    urgency: int
    high_amount: int
    prior_blacklist: int


class ReportSummary(BaseModel):
    id: Identifier
    source: Source
    source_ref: str | None
    origin_ref: str | None
    description: str
    transaction_ref: str | None
    amount_vnd: int | None
    urgent: bool
    status: ReportStatus
    attachments: list[AttachmentView]
    evidence_request: str | None
    evidence_request_id: Identifier | None
    case_id: Identifier | None
    created_at: str
    updated_at: str
    risk_score: int
    risk_factors: RiskFactors
    priority: Priority
    possible_duplicate: bool


class EntityView(BaseModel):
    id: Identifier
    report_id: Identifier
    kind: EntityKind
    role: EntityRole
    raw_value: str
    normalized_value: str
    issuer: str
    attachment_id: Identifier | None
    start_offset: int | None
    end_offset: int | None
    quote: str
    verified: bool


class AuditEvent(BaseModel):
    id: int
    report_id: Identifier | None
    case_id: Identifier | None
    action: str
    actor: str
    details: dict[str, Any]
    created_at: str


class ReportDetail(ReportSummary):
    possible_duplicate_ids: list[Identifier]
    entities: list[EntityView]
    audit: list[AuditEvent]
    analysis: ReportAnalysis | None = None
    completeness: ReportCompleteness
    submitted_amount_vnd: int | None = None
    submitted_amount_known: bool = False
    analysis_state: Literal["queued", "running", "done", "failed"] | None = None


class HistoryReference(BaseModel):
    id: Identifier
    source_ref: str | None
    created_at: str
    case_id: Identifier | None
    outcome: CaseOutcome | None


class ReportHistoryItem(BaseModel):
    kind: Literal["phone", "bank_account", "url", "transaction", "email"]
    value: str
    issuer: str
    count: int
    outcomes: list[CaseOutcome]
    references: list[HistoryReference]


class AnalysisJob(BaseModel):
    state: Literal["queued", "running", "done", "failed"] | None


class BatchAnalysisItem(BaseModel):
    id: Identifier
    source_ref: str | None = None
    title: str | None = None
    state: Literal["queued", "running", "done", "failed", "resolved", "missing", "idle"]


class BatchAnalysisLink(BaseModel):
    left_report_id: Identifier
    right_report_id: Identifier
    link_type: Literal["evidence_backed", "unconfirmed_similarity"]
    evidence_kinds: list[EntityKind]


class BatchAnalysisResult(BaseModel):
    items: list[BatchAnalysisItem]
    links: list[BatchAnalysisLink]


class QueueReport(BaseModel):
    id: Identifier
    source: Source
    source_ref: str | None
    title: str
    status: ReportStatus


class QueueEvidence(BaseModel):
    report_id: Identifier
    quote: str


class QueueMember(BaseModel):
    report: QueueReport
    copies: list[QueueReport]
    evidence: QueueEvidence | None = None


class QueueIndicator(BaseModel):
    kind: EntityKind
    value: str
    issuer: str


class WorkItem(BaseModel):
    id: str
    kind: Literal["single", "duplicate", "linked"]
    priority: Priority
    created_at: str
    report_count: int
    indicator: QueueIndicator | None
    needs_review: bool
    possible_duplicate: bool
    members: list[QueueMember]


class WorkQueueSummary(BaseModel):
    reports: int
    items: int
    focus: int
    priority: int
    linked: int
    duplicates: int
    pending: int


class WorkQueuePage(BaseModel):
    items: list[WorkItem]
    total: int
    limit: int
    offset: int
    pending_analysis: bool
    summary: WorkQueueSummary


class ReportPage(BaseModel):
    items: list[ReportSummary]
    total: int
    limit: int
    offset: int


class EntityList(BaseModel):
    items: list[EntityView]


class ReportNode(BaseModel):
    id: Identifier
    type: Literal["report"]
    source: Source
    source_ref: str | None = None


class EntityNode(BaseModel):
    id: str
    type: Literal["entity"]
    kind: EntityKind
    value: str
    issuer: str | None


class GraphEdge(BaseModel):
    id: Identifier
    source: Identifier
    target: str
    type: Literal["evidence_backed", "unconfirmed_similarity"]
    link_ids: list[Identifier]


class Link(BaseModel):
    id: Identifier
    left_report_id: Identifier
    right_report_id: Identifier
    reason: str


class EvidenceLink(Link):
    link_type: Literal["evidence_backed"]
    similarity: None
    evidence: tuple[EntityView, EntityView]


class PatternSuggestion(Link):
    link_type: Literal["unconfirmed_similarity"]
    similarity: float | None
    method: Literal["recorded", "embedding"] = "recorded"


class RelationshipGraph(BaseModel):
    nodes: list[Annotated[ReportNode | EntityNode, Field(discriminator="type")]]
    edges: list[GraphEdge]
    links: list[Annotated[EvidenceLink | PatternSuggestion, Field(discriminator="link_type")]]


class CaseSummary(BaseModel):
    id: Identifier
    title: str
    status: Literal["open", "closed"]
    outcome: CaseOutcome | None
    resolution: str | None
    created_at: str
    closed_at: str | None


class CasePage(BaseModel):
    items: list[CaseSummary]
    limit: int
    offset: int


class BlacklistEntry(BaseModel):
    kind: EntityKind
    normalized_value: str
    issuer: str
    case_id: Identifier
    entity_id: Identifier
    created_at: str


class CaseDetail(CaseSummary):
    reports: list[ReportSummary]
    blacklist: list[BlacklistEntry]
    audit: list[AuditEvent]
