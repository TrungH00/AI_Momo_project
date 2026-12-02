from typing import Annotated

from fastapi import APIRouter, File, Form, Header, HTTPException, Request, Response, UploadFile
from pydantic import ValidationError

from backend.ai.client import fallback
from backend.core.storage import read_images
from backend.models.records import customer_view
from backend.schemas.ai_extraction import PreCheckInput, PreCheckResult
from backend.schemas.core import Identifier, LookupInput, Reference, ReportInput
from backend.schemas.responses import Submitted, Tracking, TrackingResult
from backend.services.intake import idempotency_key, lookup, submit, supplement, tracking_result


router = APIRouter(prefix="/api/customer", tags=["Customer"])
ReportText = Annotated[str, Form(min_length=1, max_length=12_000)]
TransactionRef = Annotated[Reference | None, Form()]
AmountVnd = Annotated[int | None, Form(ge=0, le=10**15)]
RequestKey = Annotated[str | None, Header(alias="Idempotency-Key")]
PRECHECK_PROMPTS = {
    "transaction": "Bạn có thể bổ sung mã giao dịch nếu có.",
    "amount": "Bạn có thể bổ sung số tiền đã chuyển hoặc bị yêu cầu chuyển.",
    "images": "Bạn có thể đính kèm ảnh tin nhắn hoặc biên nhận nếu có.",
}


@router.post("/reports/pre-check", response_model=PreCheckResult)
def precheck(request: Request, payload: PreCheckInput):
    state = request.app.state
    host = request.client.host if request.client else "unknown"
    if not state.precheck_limit.allow(host):
        raise HTTPException(429, "Bạn có thể gửi phản ánh hoặc thử kiểm tra lại sau.", headers={"Retry-After": "60"})
    missing = [key for key, present in (
        ("transaction", payload.has_transaction), ("amount", payload.has_amount), ("images", payload.has_images),
    ) if not present]
    draft = fallback(lambda: state.ai.precheck_report(payload.description, missing), None) if state.ai and missing else None
    ranked = [key for key in (draft.fields if draft else []) if key in missing]
    return {"missing_prompts": [PRECHECK_PROMPTS[key] for key in list(dict.fromkeys(ranked + missing))[:2]]}


def report_form(description: str, transaction_ref: str | None, amount_vnd: int | None) -> ReportInput:
    try:
        return ReportInput(description=description, transaction_ref=transaction_ref, amount_vnd=amount_vnd)
    except ValidationError as exc:
        raise HTTPException(422, detail=exc.errors(include_input=False, include_context=False)) from exc


@router.post("/reports", response_model=Submitted, status_code=201, responses={200: {"model": Submitted}})
def receive(
    request: Request, response: Response, description: ReportText, transaction_ref: TransactionRef = None,
    amount_vnd: AmountVnd = None, images: Annotated[list[UploadFile] | None, File()] = None,
    request_key: RequestKey = None,
):
    state = request.app.state
    key = idempotency_key(request_key, "customer")
    report = report_form(description, transaction_ref, amount_vnd)
    item, created = submit(
        state.database, state.storage, report, read_images(images or []),
        source="in_app", actor="customer", key=key,
    )
    response.status_code = 201 if created else 200
    response.headers["Cache-Control"] = "no-store"
    return item


@router.post("/reports/status", response_model=Tracking)
def status(request: Request, response: Response, payload: LookupInput):
    with request.app.state.database.session() as connection:
        item = customer_view(lookup(connection, payload.lookup_code))
    response.headers["Cache-Control"] = "no-store"
    return item


@router.post("/reports/result", response_model=TrackingResult)
def result(request: Request, response: Response, payload: LookupInput):
    with request.app.state.database.session(snapshot=True) as connection:
        item = tracking_result(connection, payload.lookup_code)
    response.headers["Cache-Control"] = "no-store"
    return item


@router.post("/reports/evidence", response_model=Tracking)
def evidence(
    request: Request, response: Response, lookup_code: Annotated[str, Form(min_length=24, max_length=64)],
    evidence_request_id: Annotated[Identifier, Form()], images: Annotated[list[UploadFile], File()],
):
    state = request.app.state
    item = supplement(state.database, state.storage, lookup_code, evidence_request_id, read_images(images))
    response.headers["Cache-Control"] = "no-store"
    return item
