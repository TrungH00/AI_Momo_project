from typing import Annotated, Literal

from fastapi import APIRouter, Query, Request, Response

from backend.core.dependencies import Staff
from backend.schemas.core import CaseInput, CaseMembers, CloseCase, Identifier
from backend.schemas.intelligence import CaseAnswer, CaseComparison, CaseQuestion
from backend.schemas.responses import CaseDetail, CasePage
from backend.services import case, case_review
from backend.services.export import EXCEL, export_case


router = APIRouter(prefix="/api/cases", tags=["Cases"])


@router.get("", response_model=CasePage)
def list_cases(
    request: Request, actor: Staff, status: Literal["open", "closed"] | None = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 50, offset: Annotated[int, Query(ge=0, le=10**9)] = 0,
):
    with request.app.state.database.session() as connection:
        rows = connection.execute(
            "SELECT * FROM cases WHERE (? IS NULL OR status = ?) ORDER BY created_at DESC, id LIMIT ? OFFSET ?",
            (status, status, limit, offset),
        )
        return {"items": [dict(row) for row in rows], "limit": limit, "offset": offset}


@router.post("", response_model=CaseDetail, status_code=201)
def create_case(request: Request, payload: CaseInput, actor: Staff):
    state = request.app.state
    with state.database.session(write=True) as connection:
        case_id = case.create_case(connection, payload.title, payload.report_ids, actor)
        return case.case_detail(connection, case_id, state.settings.high_amount_vnd)


@router.get("/{case_id}", response_model=CaseDetail)
def case_detail(request: Request, case_id: Identifier, actor: Staff):
    state = request.app.state
    with state.database.session(snapshot=True) as connection:
        return case.case_detail(connection, case_id, state.settings.high_amount_vnd)


@router.get("/{case_id}/comparison", response_model=CaseComparison)
def compare(request: Request, case_id: Identifier, actor: Staff):
    with request.app.state.database.session(snapshot=True) as connection:
        return case_review.comparison(connection, case_id)


@router.post("/{case_id}/ask", response_model=CaseAnswer)
def ask(request: Request, case_id: Identifier, payload: CaseQuestion, actor: Staff):
    state = request.app.state
    return case_review.answer_case(state.database, case_id, payload.question, ai=state.ai)


@router.put("/{case_id}/reports", response_model=CaseDetail)
def add_reports(request: Request, case_id: Identifier, payload: CaseMembers, actor: Staff):
    state = request.app.state
    with state.database.session(write=True) as connection:
        case.add_reports(connection, case_id, payload.report_ids, actor)
        return case.case_detail(connection, case_id, state.settings.high_amount_vnd)


@router.post("/{case_id}/close", response_model=CaseDetail)
def close_case(request: Request, case_id: Identifier, payload: CloseCase, actor: Staff):
    state = request.app.state
    with state.database.session(write=True) as connection:
        case.close_case(connection, case_id, payload, actor)
        return case.case_detail(connection, case_id, state.settings.high_amount_vnd)


@router.get(
    "/{case_id}/export", response_class=Response,
    responses={200: {"content": {EXCEL: {"schema": {"type": "string", "format": "binary"}}}}},
)
def download_case(request: Request, case_id: Identifier, actor: Staff):
    state = request.app.state
    with state.database.session(snapshot=True) as connection:
        data = export_case(connection, case_id, state.settings.high_amount_vnd)
    return Response(
        data, media_type=EXCEL,
        headers={"Content-Disposition": f'attachment; filename="fraudbridge-{case_id}.xlsx"', "Cache-Control": "no-store"},
    )
