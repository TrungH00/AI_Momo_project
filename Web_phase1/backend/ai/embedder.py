import math
from typing import List, Dict
from google.genai import types

from app.ai.client import ai_client, GEMINI_EMBED_MODEL, GEMINI_MODEL_FAST
from app.schemas.ai_extraction import PatternMatchResult


def get_embedding(text: str) -> List[float]:
    response = ai_client.models.embed_content(
        model=GEMINI_EMBED_MODEL,
        contents=text,
    )
    return response.embeddings[0].values


def cosine_similarity(vec_a: List[float], vec_b: List[float]) -> float:
    dot_product = sum(a * b for a, b in zip(vec_a, vec_b))
    norm_a = math.sqrt(sum(a * a for a in vec_a))
    norm_b = math.sqrt(sum(b * b for b in vec_b))
    if norm_a == 0.0 or norm_b == 0.0:
        return 0.0
    return dot_product / (norm_a * norm_b)


def _explain_similarity(summary_a: str, summary_b: str, score: float) -> str:
    prompt = (
        f"Hai báo cáo lừa đảo sau có độ tương đồng kịch bản {score:.0%}.\n"
        f"- Báo cáo A: {summary_a}\n"
        f"- Báo cáo B: {summary_b}\n"
        "Viết đúng 1 câu tiếng Việt ngắn gọn giải thích điểm chung về thủ đoạn để Analyst xem xét "
        "(nêu rõ đây chỉ là tín hiệu tương đồng thủ đoạn, chưa có định danh trùng khớp)."
    )
    res = ai_client.models.generate_content(
        model=GEMINI_MODEL_FAST,
        contents=prompt,
        config=types.GenerateContentConfig(temperature=0.1),
    )
    return res.text.strip()


def find_similar_patterns(
    target_report: Dict[str, str],
    candidate_reports: List[Dict[str, str]],
    threshold: float = 0.80,
) -> List[PatternMatchResult]:
    """Feature 3: Đối chiếu thủ đoạn tương đồng bằng Embedding + Cosine Similarity."""
    target_vec = get_embedding(target_report["scam_summary"])
    matches: List[PatternMatchResult] = []

    for cand in candidate_reports:
        if cand["report_id"] == target_report["report_id"]:
            continue
        cand_vec = get_embedding(cand["scam_summary"])
        score = cosine_similarity(target_vec, cand_vec)

        if score >= threshold:
            reason = _explain_similarity(target_report["scam_summary"], cand["scam_summary"], score)
            matches.append(
                PatternMatchResult(
                    source_report_id=target_report["report_id"],
                    target_report_id=cand["report_id"],
                    similarity_score=round(score, 3),
                    explanation=reason,
                )
            )
    return matches
