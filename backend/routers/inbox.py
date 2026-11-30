from typing import Annotated

from fastapi import APIRouter, File, Form, HTTPException, Query, Request, Response, UploadFile
from fastapi.responses import StreamingResponse

from backend.core.dependencies import Staff
from backend.core.storage import read_images, stream_evidence
from backend.models.records import attachments
from backend.routers.customer import AmountVnd, ReportText, RequestKey, TransactionRef, report_form
from backend.schemas.core import (
    EntitiesInput, Identifier, Priority, Reference, ReportStatus, RequestEvidence, Source, TriageInput,
)
from backend.schemas.responses import EntityList, EntityView, RelationshipGraph, ReportDetail, ReportPage, Submitted
from backend.services import inbox, matching
from backend.services.intake import idempotency_key, submit


router = APIRouter(prefix="/api/inbox", tags=["Report Hub"])


@router.post("/reports", response_model=Submitted, status_code=201, responses={200: {"model": Submitted}})
def import_report(
    request: Request, response: Response, actor: Staff, source: Annotated[Source, Form()],
    description: ReportText, source_ref: Annotated[Reference, Form()], transaction_ref: TransactionRef = None,
    amount_vnd: AmountVnd = None, origin_ref: Annotated[Reference | None, Form()] = None,
    images: Annotated[list[UploadFile] | None, File()] = None, request_key: RequestKey = None,
):
    state = request.app.state
    key = idempotency_key(request_key, "staff")
    report = report_form(description, transaction_ref, amount_vnd)
    item, created = submit(
        state.database, state.storage, report, read_images(images or []),
        source=source, source_ref=source_ref, origin_ref=origin_ref, actor=actor, key=key,
    )
    response.status_code = 201 if created else 200
    response.headers["Cache-Control"] = "no-store"
    return item


@router.get("/reports", response_model=ReportPage)
def list_reports(
    request: Request, actor: Staff, source: Source | None = None, status: ReportStatus | None = None,
    priority: Priority | None = None, duplicates_only: bool = False,
    q: Annotated[str | None, Query(max_length=160)] = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 50, offset: Annotated[int, Query(ge=0, le=10**9)] = 0,
):
    state = request.app.state
    with state.database.session(snapshot=True) as connection:
        items, total = inbox.inbox(
            connection, state.settings.high_amount_vnd, source=source, status=status, priority=priority,
            duplicates_only=duplicates_only, q=q, limit=limit, offset=offset,
        )
    return {"items": items, "total": total, "limit": limit, "offset": offset}


@router.get("/reports/{report_id}", response_model=ReportDetail)
def report_detail(request: Request, report_id: Identifier, actor: Staff):
    state = request.app.state
    with state.database.session(snapshot=True) as connection:
        return inbox.report_detail(connection, report_id, state.settings.high_amount_vnd)


@router.patch("/reports/{report_id}/triage", response_model=ReportDetail)
def triage(request: Request, report_id: Identifier, payload: TriageInput, actor: Staff):
    state = request.app.state
    with state.database.session(write=True) as connection:
        inbox.triage(connection, report_id, payload.urgent, payload.amount_vnd, actor)
        return inbox.report_detail(connection, report_id, state.settings.high_amount_vnd)


@router.post("/reports/{report_id}/request-evidence", response_model=ReportDetail)
def request_evidence(request: Request, report_id: Identifier, payload: RequestEvidence, actor: Staff):
    state = request.app.state
    with state.database.session(write=True) as connection:
        inbox.request_evidence(connection, report_id, payload.message, actor)
        return inbox.report_detail(connection, report_id, state.settings.high_amount_vnd)


@router.get(
    "/reports/{report_id}/evidence/{attachment_id}", response_class=StreamingResponse,
    responses={200: {"content": {
        media_type: {"schema": {"type": "string", "format": "binary"}}
        for media_type in ("image/jpeg", "image/png", "image/webp")
    }}},
)
def image(request: Request, report_id: Identifier, attachment_id: Identifier, actor: Staff):
    state = request.app.state
    with state.database.session() as connection:
        report = inbox.get_report(connection, report_id)
        item = next((entry for entry in attachments(report) if entry.id == attachment_id), None)
    if item is None:
        raise HTTPException(404, detail="Evidence image not found.")
    return StreamingResponse(
        stream_evidence(state.storage, attachment_id), media_type=item.media_type,
        headers={"Content-Length": str(item.size), "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"},
    )


@router.put("/reports/{report_id}/entities", response_model=EntityList)
def replace_entities(request: Request, report_id: Identifier, payload: EntitiesInput, actor: Staff):
    with request.app.state.database.session(write=True) as connection:
        return {"items": matching.replace_entities(connection, report_id, payload.entities, actor)}


@router.post("/reports/{report_id}/entities/{entity_id}/verify-image", response_model=EntityView)
def verify_image(request: Request, report_id: Identifier, entity_id: Identifier, actor: Staff):
    with request.app.state.database.session(write=True) as connection:
        return matching.verify_image(connection, report_id, entity_id, actor)


@router.get("/reports/{report_id}/graph", response_model=RelationshipGraph)
def relationship_graph(request: Request, report_id: Identifier, actor: Staff):
    with request.app.state.database.session(snapshot=True) as connection:
        return matching.graph(connection, report_id)
