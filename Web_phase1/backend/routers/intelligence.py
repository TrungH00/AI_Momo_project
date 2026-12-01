from typing import List, Optional, Dict
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from app.ai.extractor import extract_report, precheck_report
from app.ai.embedder import find_similar_patterns
from app.ai.copilot import analyze_case_overview, ask_copilot
from app.schemas.ai_extraction import (
    AIExtractionResult,
    PreCheckResult,
    PatternMatchResult,
    CaseOverviewAI,
    CopilotAnswer,
)

router = APIRouter(prefix="/api/intelligence", tags=["AI Intelligence"])


class PreCheckRequest(BaseModel):
    report_text: str
    has_images: bool = False


class AnalyzeReportRequest(BaseModel):
    report_text: str
    image_paths: Optional[List[str]] = None


class PatternMatchRequest(BaseModel):
    target_report: Dict[str, str]
    candidate_reports: List[Dict[str, str]]
    threshold: float = 0.80


class CaseAIRequest(BaseModel):
    case_reports: List[Dict]
    question: Optional[str] = None


@router.post("/pre-check", response_model=PreCheckResult)
def api_precheck(payload: PreCheckRequest):
    try:
        return precheck_report(payload.report_text, payload.has_images)
    except Exception as e:
        raise HTTPException(status_code=503, detail=f"Lỗi AI Pre-check: {str(e)}")


@router.post("/analyze", response_model=AIExtractionResult)
def api_analyze(payload: AnalyzeReportRequest):
    try:
        return extract_report(payload.report_text, payload.image_paths)
    except Exception as e:
        raise HTTPException(status_code=503, detail=f"Lỗi AI Extraction: {str(e)}")


@router.post("/pattern-match", response_model=List[PatternMatchResult])
def api_pattern_match(payload: PatternMatchRequest):
    try:
        return find_similar_patterns(
            payload.target_report, payload.candidate_reports, payload.threshold
        )
    except Exception as e:
        raise HTTPException(status_code=503, detail=f"Lỗi Pattern Matching: {str(e)}")


@router.post("/case-overview", response_model=CaseOverviewAI)
def api_case_overview(payload: CaseAIRequest):
    try:
        return analyze_case_overview(payload.case_reports)
    except Exception as e:
        raise HTTPException(status_code=503, detail=f"Lỗi Case Overview AI: {str(e)}")


@router.post("/copilot", response_model=CopilotAnswer)
def api_copilot(payload: CaseAIRequest):
    if not payload.question:
        raise HTTPException(status_code=400, detail="Vui lòng nhập câu hỏi.")
    try:
        return ask_copilot(payload.case_reports, payload.question)
    except Exception as e:
        raise HTTPException(status_code=503, detail=f"Lỗi AI Copilot: {str(e)}")
