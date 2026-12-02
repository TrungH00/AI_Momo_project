import io
from typing import Annotated, Literal

from fastapi import APIRouter, File, Form, HTTPException, Query, Request, Response, UploadFile
from fastapi.responses import StreamingResponse
from PIL import Image, ImageOps

from backend.core.dependencies import Staff
from backend.core.storage import read_images, stream_evidence
from backend.models.local import ModelUnavailable
from backend.models.records import attachments
from backend.routers.customer import AmountVnd, ReportText, RequestKey, TransactionRef, report_form
from backend.schemas.core import (
    AnalysisBatchInput, CloseCase, EntitiesInput, Identifier, Priority, Reference, ReportStatus, RequestEvidence, Source,
    TriageInput,
    SplitWorkItem, WorkCaseInput, WorkQueueScope,
)
from backend.schemas.responses import (
    AnalysisJob, BatchAnalysisResult, CaseDetail, EntityList, EntityView, RelationshipGraph, ReportDetail, ReportPage,
    ReportHistoryItem, Submitted, WorkQueuePage,
)
from backend.services import analysis_jobs, case, inbox, intelligence, matching, report_history, work_queue
from backend.services.export import EXCEL, export_report
from backend.services.intake import idempotency_key, submit


router = APIRouter(prefix="/api/inbox", tags=["Report Hub"])


@router.get("/work-queue", response_model=WorkQueuePage)
def work_items(
    request: Request, actor: Staff, source: Source | None = None, priority: Priority | None = None,
    scope: WorkQueueScope = "all",
    duplicates_only: bool = False, review_only: bool = False, q: Annotated[str | None, Query(max_length=160)] = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 8, offset: Annotated[int, Query(ge=0, le=10**9)] = 0,
):
    state = request.app.state
    with state.database.session(snapshot=True) as connection:
        return work_queue.work_page(connection, state.settings.high_amount_vnd, source=source, priority=priority,
                                    q=q, duplicates_only=duplicates_only, review_only=review_only, scope=scope,
                                    limit=limit, offset=offset)


@router.post("/work-queue/case", response_model=CaseDetail, status_code=201)
def approve_work(request: Request, payload: WorkCaseInput, actor: Staff):
    state = request.app.state
    high_amount = state.settings.high_amount_vnd
    with state.database.session(write=True) as connection:
        case_id = work_queue.approve(connection, high_amount, payload.work_id, payload.title, payload.report_ids, actor)
        return case.case_detail(connection, case_id, high_amount)


@router.post("/work-queue/split", status_code=204, response_class=Response)
def split_work(request: Request, payload: SplitWorkItem, actor: Staff):
    state = request.app.state
    with state.database.session(write=True) as connection:
        work_queue.split(connection, state.settings.high_amount_vnd, payload.work_id, payload.report_id, actor)
    return Response(status_code=204)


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
    sort: Literal["priority", "newest"] = "priority",
    analyzed_only: bool = False,
):
    state = request.app.state
    with state.database.session(snapshot=True) as connection:
        items, total = inbox.inbox(
            connection, state.settings.high_amount_vnd, source=source, status=status, priority=priority,
            duplicates_only=duplicates_only, q=q, limit=limit, offset=offset,
            newest_first=sort == "newest", analyzed_only=analyzed_only,
        )
    return {"items": items, "total": total, "limit": limit, "offset": offset}


@router.get("/reports/{report_id}", response_model=ReportDetail)
def report_detail(request: Request, report_id: Identifier, actor: Staff):
    state = request.app.state
    with state.database.session(snapshot=True) as connection:
        return inbox.report_detail(connection, report_id, state.settings.high_amount_vnd)


@router.get("/reports/{report_id}/history", response_model=list[ReportHistoryItem])
def get_report_history(request: Request, report_id: Identifier, actor: Staff):
    with request.app.state.database.session(snapshot=True) as connection:
        return report_history.history(connection, report_id)


@router.patch("/reports/{report_id}/triage", response_model=ReportDetail)
def triage(request: Request, report_id: Identifier, payload: TriageInput, actor: Staff):
    state = request.app.state
    with state.database.session(write=True) as connection:
        inbox.triage(connection, report_id, payload.urgent, payload.amount_vnd, actor)
        return inbox.report_detail(connection, report_id, state.settings.high_amount_vnd)


@router.post("/reports/{report_id}/close", response_model=ReportDetail)
def close_report(request: Request, report_id: Identifier, payload: CloseCase, actor: Staff):
    state = request.app.state
    with state.database.session(write=True) as connection:
        case.close_single_report(connection, report_id, payload, actor)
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
def image(request: Request, report_id: Identifier, attachment_id: Identifier, actor: Staff, preview: bool = False):
    state = request.app.state
    with state.database.session() as connection:
        report = inbox.get_report(connection, report_id)
        item = next((entry for entry in attachments(report) if entry.id == attachment_id), None)
    if item is None:
        raise HTTPException(404, detail="Evidence image not found.")
    content = stream_evidence(state.storage, attachment_id)
    if preview:
        with Image.open(io.BytesIO(b"".join(content))) as original, io.BytesIO() as output:
            thumbnail = ImageOps.exif_transpose(original).convert("RGB")
            thumbnail.thumbnail((360, 240), Image.Resampling.LANCZOS)
            thumbnail.save(output, format="JPEG", quality=82)
            return Response(output.getvalue(), media_type="image/jpeg", headers={
                "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff",
            })
    return StreamingResponse(
        content, media_type=item.media_type,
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


@router.post("/reports/{report_id}/analysis", response_model=ReportDetail)
def analyze(request: Request, report_id: Identifier, actor: Staff):
    state = request.app.state
    return intelligence.analyze_report(state.database, state.storage, report_id, actor, state.settings.high_amount_vnd, ai=state.ai)


@router.get("/reports/{report_id}/analysis-job", response_model=AnalysisJob)
def get_analysis_job(request: Request, report_id: Identifier, actor: Staff):
    with request.app.state.database.session(snapshot=True) as connection:
        row = inbox.get_report(connection, report_id)
        return {"state": inbox.analysis_state(connection, report_id) if row["status"] != "resolved" else None}


@router.post("/analysis-batch", response_model=BatchAnalysisResult, status_code=202)
def queue_batch(request: Request, payload: AnalysisBatchInput, actor: Staff):
    with request.app.state.database.session(write=True) as connection:
        return analysis_jobs.batch_status(connection, payload.report_ids, submit=True)


@router.get("/analysis-batch", response_model=BatchAnalysisResult)
def get_batch(request: Request, actor: Staff, report_ids: Annotated[list[Identifier], Query(min_length=1, max_length=20)]):
    with request.app.state.database.session(snapshot=True) as connection:
        return analysis_jobs.batch_status(connection, report_ids)


@router.post("/reports/{report_id}/analysis-job", response_model=AnalysisJob, status_code=202)
def queue_analysis(request: Request, report_id: Identifier, actor: Staff):
    with request.app.state.database.session(write=True) as connection:
        inbox.get_report(connection, report_id, writable=True)
        return {"state": analysis_jobs.enqueue(connection, report_id)}


@router.post("/reports/{report_id}/similarities", response_model=RelationshipGraph)
def similar(request: Request, report_id: Identifier, actor: Staff):
    try:
        state = request.app.state
        return intelligence.similar_reports(state.database, report_id, ai=state.ai)
    except ModelUnavailable as exc:
        raise HTTPException(503, str(exc)) from exc


@router.get("/reports/{report_id}/export", response_class=Response)
def download_report(request: Request, report_id: Identifier, actor: Staff):
    state = request.app.state
    with state.database.session(snapshot=True) as connection:
        content = export_report(connection, report_id, state.settings.high_amount_vnd)
    return Response(content, media_type=EXCEL, headers={
        "Content-Disposition": f'attachment; filename="fraudbridge-report-{report_id}.xlsx"',
        "Cache-Control": "no-store",
    })
