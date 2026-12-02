import json
import logging
import re
import unicodedata

from fastapi import HTTPException
from pydantic import ValidationError

from backend.ai.client import Gemini, fallback
from backend.core.database import Database, audit, utc_now
from backend.core.storage import Storage, stream_evidence
from backend.models import local
from backend.models.records import attachments
from backend.schemas.core import EntityInput, PatternLink
from backend.services.inbox import get_report, report_detail
from backend.services.matching import ENTITY_COLUMNS, graph, normalize, replace_entities, save_pattern_link


logger = logging.getLogger(__name__)
PHONE = r"(?:\+84[ .-]?|0)[1-9](?:[ .-]?[0-9]){8,9}(?![0-9])"
PHONE_ROLE = r"Số người gọi|Caller phone|Số tổng đài|Tổng đài|Hotline|Số điện thoại của tôi|Số của tôi|Cuộc gọi từ số"
URL_ROLE = r"Link được gửi|Link sent|Đường dẫn nghi vấn|Gửi (?:cho tôi )?(?:đường dẫn|link)"
RULES = (
    ("url", re.compile(rf"(?:\b(?P<role>{URL_ROLE})[ \t]*:?[ \t]*)?(?P<value>https?://[^\s<>]+)", re.I)),
    (
        "bank_account",
        re.compile(r"\b(?:STK|Số tài khoản)(?P<role> nghi vấn)?\s+(?P<issuer>[A-Z][A-Z0-9-]{1,19})\s*:\s*(?P<value>[0-9]{5,24})\b", re.I),
    ),
    (
        "phone",
        re.compile(rf"(?:\b(?P<role>{PHONE_ROLE})[ \t]*:?[ \t]*)?(?<![\w+])(?P<value>{PHONE})", re.I),
    ),
)
ROLES = {
    "số người gọi": "suspect", "caller phone": "suspect", "cuộc gọi từ số": "suspect",
    "số tổng đài": "hotline", "tổng đài": "hotline", "hotline": "hotline",
    "số của tôi": "victim", "số điện thoại của tôi": "victim", "nghi vấn": "suspect",
    "link được gửi": "suspect", "link sent": "suspect", "gửi đường dẫn": "suspect", "gửi link": "suspect",
    "đường dẫn nghi vấn": "suspect",
    "gửi cho tôi đường dẫn": "suspect", "gửi cho tôi link": "suspect",
}
PATTERNS = (
    ("verification", "Dụ xác minh tài khoản", ("xac minh", "cap nhat tai khoan", "ma xac nhan", "dang nhap", "otp")),
    ("fee", "Yêu cầu nộp phí", ("nop phi", "phi xu ly", "chuyen them phi", "phi nhan qua")),
    ("deposit", "Yêu cầu chuyển tiền đặt cọc", ("dat coc", "giu cho")),
    ("impersonation", "Mạo danh bộ phận hỗ trợ", ("tu xung", "mao danh", "gia danh")),
)


def fold(text: str) -> str:
    plain = unicodedata.normalize("NFD", text.casefold().replace("đ", "d"))
    return "".join(char for char in plain if not unicodedata.combining(char))


def extract_identifiers(text: str, attachment_id: str | None = None) -> list[EntityInput]:
    items = []
    spans = []
    for kind, pattern in RULES:
        for found in pattern.finditer(text):
            raw = found["value"].rstrip(".,!?;)]}\"'")
            start, end = found.start(), found.start("value") + len(raw)
            if not raw or len(raw) > 2048 or end - start > 3000:
                continue
            if any(start < previous_end and previous_start < end for previous_start, previous_end in spans):
                continue
            fields = found.groupdict()
            role = ROLES.get((fields.get("role") or "").strip().casefold(), "unknown")
            if role == "suspect":
                clause = re.split(r"[.!?,;\r\n]", text[max(0, start - 64):start])[-1]
                if re.search(r"\b(?:khong|chua|chang)(?:\s+\w+){0,5}\s*$", fold(clause)):
                    role = "unknown"
            item = EntityInput(
                kind=kind, role=role, raw_value=raw, issuer=fields.get("issuer"),
                quote=text[start:end], attachment_id=attachment_id,
                start_offset=start if attachment_id is None else None,
                end_offset=end if attachment_id is None else None,
            )
            try:
                normalize(item)
            except HTTPException:
                continue
            items.append(item)
            spans.append((start, end))
            if len(items) == 60:
                return items
    return items


def detect_tactic(text: str, attachment_id: str | None = None) -> dict | None:
    for key, label, cues in PATTERNS:
        for quote in re.split(r"[\r\n]+|(?<=[.!?])\s+", text):
            if any(cue in fold(quote) for cue in cues):
                return {"key": key, "label": label, "quote": quote.strip()[:360], "attachment_id": attachment_id}
    return None


def merge_extraction(connection, report_id, candidates, actor):
    columns = tuple(key for key in ENTITY_COLUMNS if key != "normalized_value")
    current = [
        EntityInput(**{key: (row[key] or None) if key == "issuer" else row[key] for key in columns})
        for row in connection.execute("SELECT * FROM entities WHERE report_id = ? ORDER BY id", (report_id,))
    ]
    # A newer reading must preserve the staff-reviewed interpretation of each source.
    known = {(item.kind, item.raw_value, item.attachment_id) for item in current}
    for item in candidates:
        key = item.kind, item.raw_value, item.attachment_id
        if key not in known and len(current) < 60:
            current.append(item)
            known.add(key)
    replace_entities(connection, report_id, current, actor)


def confirmed_quotes(description, extracted) -> list[EntityInput]:
    items = []
    for entity in extracted.entities:
        start = description.find(entity.evidence_quote)
        if start == -1 or entity.value not in entity.evidence_quote:
            continue
        # An exact quote is useful for review. Only the existing core rules or staff decide the role.
        issuer = entity.issuer.strip().upper() if entity.entity_type == "bank_account" else ""
        if issuer and not re.search(r"(?<!\w)" + re.escape(issuer) + r"(?!\w)", entity.evidence_quote, re.I):
            issuer = ""
        try:
            item = EntityInput(
                kind=entity.entity_type, role="unknown", raw_value=entity.value, issuer=issuer or None,
                quote=entity.evidence_quote, start_offset=start, end_offset=start + len(entity.evidence_quote),
            )
            normalize(item)
        except (HTTPException, ValidationError):
            continue
        items.append(item)
    return items


def analyze_report(
    db: Database, storage: Storage, report_id: str, actor: str, high_amount: int, *, claim_token: str | None = None,
    ai: Gemini | None = None,
) -> dict | None:
    with db.session(snapshot=True) as connection:
        report = get_report(connection, report_id, writable=True)
        previous = json.loads(report["analysis_json"] or '{"images":[]}')
    description = report["description"]
    cloud_ocr = ai is not None and ai.settings.gemini_send_images
    previous_images = {
        item["attachment_id"]: item for item in previous["images"]
        if item["status"] == "read" or (item["status"] == "empty" and not cloud_ocr)
    }
    images = []
    for index, attachment in enumerate(attachments(report)):
        if attachment.id in previous_images:
            images.append(previous_images[attachment.id])
            continue
        try:
            image = b"".join(stream_evidence(storage, attachment.id))
            try:
                text = local.read_image(image)
            except local.ModelUnavailable:
                text = None
            if not text and cloud_ocr and index < 3:
                text = fallback(lambda: ai.read_image(image, attachment.media_type), text)
            images.append({
                "attachment_id": attachment.id,
                "status": "unavailable" if text is None else "read" if text else "empty",
                "text": text or "",
            })
        except (HTTPException, OSError, RuntimeError):
            if claim_token is not None:
                raise
            logger.warning("Unable to read attachment %s", attachment.id)
            images.append({"attachment_id": attachment.id, "status": "unavailable", "text": ""})

    tactic = detect_tactic(description)
    candidates = extract_identifiers(description)
    for image in images:
        if not image["text"]:
            continue
        candidates.extend(extract_identifiers(image["text"], image["attachment_id"]))
        tactic = tactic or detect_tactic(image["text"], image["attachment_id"])

    extracted = fallback(lambda: ai.extract_report(description), None) if ai else None
    if extracted:
        candidates.extend(confirmed_quotes(description, extracted))

    with db.session(write=True) as connection:
        current = get_report(connection, report_id, writable=True)
        if current["attachments"] != report["attachments"]:
            raise HTTPException(409, "Ảnh bằng chứng vừa thay đổi. Hãy phân tích lại.")
        if claim_token is not None and not connection.execute(
            "SELECT 1 FROM analysis_jobs WHERE report_id = ? AND claim_token = ?", (report_id, claim_token),
        ).fetchone():
            raise HTTPException(409, "The analysis job was already reclaimed.")
        merge_extraction(connection, report_id, candidates, actor)
        analysis = {"tactic": tactic, "images": images, "analyzed_at": utc_now()}
        if extracted:
            analysis["ai_review"] = extracted.model_dump(exclude={"entities"})
        elif previous.get("ai_review"):
            analysis["ai_review"] = previous["ai_review"]
        connection.execute(
            "UPDATE reports SET analysis_json = ? WHERE id = ?",
            (json.dumps(analysis, ensure_ascii=False), report_id),
        )
        audit(connection, "report_analyzed", actor, report_id=report_id, case_id=current["case_id"],
              details={"tactic": tactic["key"] if tactic else None})
        if claim_token is None:
            connection.execute(
                "UPDATE analysis_jobs SET state = 'done' WHERE report_id = ? AND state IN ('queued', 'failed')",
                (report_id,),
            )
            return report_detail(connection, report_id, high_amount)
    return None


def report_tactic(row):
    analysis = json.loads(row["analysis_json"] or "{}")
    return analysis.get("tactic") or detect_tactic(row["description"])


def tactic_text(row, tactic):
    without_links = re.sub(r"https?://\S+", "đường dẫn", f"{tactic['quote']} {row['description']}", flags=re.I)
    without_ids = re.sub(r"\d[\d .-]+\d", " ", without_links)
    return f"query: {tactic['label']}. {without_ids[:1200]}"


def similar_reports(db: Database, report_id: str, *, ai: Gemini | None = None) -> dict:
    with db.session(snapshot=True) as connection:
        report = get_report(connection, report_id, writable=True)
        tactic = report_tactic(report)
        pool = connection.execute(
            """SELECT id, description, analysis_json FROM reports r WHERE id <> :id
               AND NOT EXISTS (SELECT 1 FROM report_duplicate_pairs p
                               WHERE p.left_report_id = min(r.id, :id) AND p.right_report_id = max(r.id, :id))
               AND NOT EXISTS (SELECT 1 FROM visible_report_links l WHERE l.link_type = 'evidence_backed'
                               AND l.left_report_id = min(r.id, :id) AND l.right_report_id = max(r.id, :id))
               ORDER BY updated_at DESC, id LIMIT 100""",
            {"id": report_id},
        ).fetchall()

    candidates = [(row, hint) for row in pool if (hint := report_tactic(row)) and tactic and hint["key"] == tactic["key"]]
    suggestions = []
    if candidates:
        texts = [tactic_text(report, tactic)] + [tactic_text(row, hint) for row, hint in candidates]
        scores = fallback(lambda: ai.find_similar_patterns(texts[:9]), None) if ai else None
        if scores is None:
            vectors = local.embed(texts)
            scores = [float(vectors[0] @ other) for other in vectors[1:]]
        scores = [max(0.0, min(1.0, score)) for score in scores]
        for index in sorted(range(len(scores)), key=scores.__getitem__, reverse=True)[:5]:
            if scores[index] >= .80:
                row, hint = candidates[index]
                suggestions.append(PatternLink(
                    report_id=report_id, related_report_id=row["id"], similarity=scores[index],
                    reason=f"Cùng dấu hiệu {hint['label'].lower()}. Hai báo cáo cần được xác minh riêng.",
                ))

    with db.session(write=True) as connection:
        get_report(connection, report_id, writable=True)
        connection.execute(
            """DELETE FROM report_links WHERE method = 'embedding'
               AND (left_report_id = :id OR right_report_id = :id)""",
            {"id": report_id},
        )
        for candidate in suggestions:
            save_pattern_link(connection, candidate, method="embedding")
        return graph(connection, report_id)
