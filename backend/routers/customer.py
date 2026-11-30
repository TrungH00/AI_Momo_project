from typing import Annotated

from fastapi import APIRouter, File, Form, Header, HTTPException, Request, Response, UploadFile
from pydantic import BaseModel, ValidationError

from backend.core.storage import read_images
from backend.models.records import customer_view
from backend.schemas.core import Identifier, LookupInput, Reference, ReportInput, ReportStatus
from backend.services.intake import idempotency_key, lookup, submit, supplement


router = APIRouter(prefix="/api/customer", tags=["Customer"])
ReportText = Annotated[str, Form(min_length=1, max_length=12_000)]
TransactionRef = Annotated[Reference | None, Form()]
AmountVnd = Annotated[int | None, Form(ge=0, le=10**15)]
RequestKey = Annotated[str | None, Header(alias="Idempotency-Key")]


class Tracking(BaseModel):
    lookup_code: str
    status: ReportStatus
    step: int
    evidence_request: str | None
    evidence_request_id: str | None
    updated_at: str


class Submitted(Tracking):
    id: Identifier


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


@router.post("/reports/evidence", response_model=Tracking)
def evidence(
    request: Request, response: Response, lookup_code: Annotated[str, Form(min_length=24, max_length=64)],
    evidence_request_id: Annotated[Identifier, Form()], images: Annotated[list[UploadFile], File()],
):
    state = request.app.state
    item = supplement(state.database, state.storage, lookup_code, evidence_request_id, read_images(images))
    response.headers["Cache-Control"] = "no-store"
    return item
