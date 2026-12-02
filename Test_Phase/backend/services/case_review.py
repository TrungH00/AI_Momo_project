import re
import sqlite3

from backend.ai.client import Gemini, fallback
from backend.core.database import Database
from backend.models import local
from backend.services.case import get_case
from backend.services.inbox import missing_fields
from backend.services.intelligence import fold


KIND_LABELS = {"phone": "Số điện thoại", "bank_account": "Số tài khoản", "url": "Đường dẫn"}
ROW_ORDER = {"shared": 0, "different": 1, "review": 2}
QUESTION_WORDS = set("anh bao biet cac cho cua dau day dieu giup hinh info ket lieu nay nao noi phan sao the thong toi tren trong truong voi xin".split())


def terms(text: str) -> set[str]:
    return set(re.findall(r"[a-z0-9]{3,}", fold(text))) - QUESTION_WORDS


def cite(report_id, source_ref, quote, attachment_id=None) -> dict:
    return {"report_id": report_id, "report_ref": source_ref, "quote": quote, "attachment_id": attachment_id}


def comparison(connection: sqlite3.Connection, case_id: str) -> dict:
    get_case(connection, case_id)
    linked = connection.execute(
        """SELECT l.left_entity_id, l.right_entity_id FROM visible_report_links l
           JOIN reports a ON a.id = l.left_report_id
           JOIN reports b ON b.id = l.right_report_id
           WHERE l.link_type = 'evidence_backed' AND a.case_id = ? AND b.case_id = ?""",
        (case_id, case_id),
    ).fetchall()
    matched_ids = {entity for pair in linked for entity in pair}
    groups = {}
    for row in connection.execute(
        """SELECT e.*, r.source_ref FROM entities e JOIN reports r ON r.id = e.report_id
           WHERE r.case_id = ? ORDER BY e.verified DESC, r.created_at, e.id""",
        (case_id,),
    ):
        key = row["kind"], row["role"], row["normalized_value"], row["issuer"]
        group = groups.setdefault(key, {
            "kind": row["kind"], "role": row["role"], "value": row["normalized_value"], "issuer": row["issuer"],
            "state": "review", "sources": {},
        })
        if row["id"] in matched_ids:
            group["state"] = "shared"
        elif row["verified"] and group["state"] == "review":
            group["state"] = "different"
        source = {
            **cite(row["report_id"], row["source_ref"], row["quote"], row["attachment_id"]),
            "entity_id": row["id"], "verified": bool(row["verified"]),
        }
        # For a shared group, include just the sources that back the verified match.
        if row["id"] in matched_ids or row["report_id"] not in group["sources"]:
            group["sources"][row["report_id"]] = (source, row["id"] in matched_ids)
    for group in groups.values():
        matched = group["state"] == "shared"
        group["sources"] = [source for source, supports in group["sources"].values() if supports or not matched]
    return {"groups": sorted(groups.values(), key=lambda item: ROW_ORDER[item["state"]])}


def answer_case(db: Database, case_id: str, question: str, *, ai: Gemini | None = None) -> dict:
    with db.session(snapshot=True) as connection:
        compare = comparison(connection, case_id)
        reports = connection.execute(
            """SELECT id, source_ref, description, transaction_ref, amount_vnd, attachments
               FROM reports WHERE case_id = ? ORDER BY created_at, id""", (case_id,),
        ).fetchall()
    query = fold(question)
    if any(token in query for token in ("thieu", "bo sung", "xac minh tiep")):
        missing = []
        for row in reports:
            gaps = missing_fields(row["transaction_ref"], row["amount_vnd"], row["attachments"] != "[]")
            if gaps:
                missing.append(cite(row["id"], row["source_ref"], "Chưa có " + ", ".join(gaps) + "."))
        if missing:
            return {"answer": "Có thông tin có thể bổ sung ở các phản ánh sau.", "sources": missing[:3]}
        return {"answer": "Các phản ánh trong hồ sơ đã có mã giao dịch, số tiền và ảnh.", "sources": []}
    if "so tien" in query or "bao nhieu tien" in query:
        amounts = [
            cite(row["id"], row["source_ref"], f"Số tiền ghi nhận {row['amount_vnd']:,} VND.".replace(",", "."))
            for row in reports if row["amount_vnd"] is not None
        ]
        return {
            "answer": "Số tiền được ghi theo từng phản ánh dưới đây." if amounts else "Các phản ánh chưa có số tiền.",
            "sources": amounts[:3],
        }
    if any(token in query for token in ("diem khac", "khac nhau", "rieng")):
        distinct = [group for group in compare["groups"] if group["state"] == "different"]
        return {
            "answer": "Dưới đây là định danh đã có nguồn và chưa có liên kết chung trong hồ sơ." if distinct else
                "Chưa có định danh riêng đã xác minh trong hồ sơ.",
            "sources": [source for group in distinct for source in group["sources"] if source["verified"]][:3],
        }
    if any(token in query for token in ("trung", "giong nhau", "diem chung", "noi voi nhau", "lien ket", "gom")):
        matched = [item for item in compare["groups"] if item["state"] == "shared"]
        if not matched:
            return {"answer": "Hồ sơ chưa có cặp định danh khớp được hai nguồn xác nhận.", "sources": []}
        evidence = matched[0]
        label = KIND_LABELS[evidence["kind"]]
        return {
            "answer": f"{label} {evidence['value']} là một điểm chung có bằng chứng trong hồ sơ.",
            "sources": evidence["sources"][:3],
        }

    sources = [source for group in compare["groups"] for source in group["sources"] if source["verified"]]
    for row in reports:
        parts = re.split(r"[\r\n]+|(?<=[.!?])\s+", row["description"])
        sources.extend(cite(row["id"], row["source_ref"], part.strip()[:360]) for part in parts if part.strip())
    keywords = terms(query)
    candidates = list({
        (item["report_id"], item["quote"], item["attachment_id"]): item
        for item in sources if keywords & terms(item["quote"])
    }.values())[:60]
    no_source = {"answer": "Chưa có đoạn nguồn phù hợp để trả lời câu hỏi này.", "sources": []}
    if ai:
        # Source text and the existing authority boundary stay on this side of the provider.
        scope = (sources if "tom tat" in query else candidates)[:20]
        if scope:
            selected = fallback(lambda: ai.ask_copilot(question, scope), None)
            if selected:
                return {"answer": "Các đoạn nguồn được chọn từ hồ sơ.", "sources": selected}
            if selected == []:
                return no_source
    if not candidates:
        return no_source
    try:
        vectors = local.embed([f"query: {question}"] + [f"passage: {item['quote']}" for item in candidates])
    except local.ModelUnavailable:
        return {"answer": "Hãy hỏi về điểm chung, số tiền hoặc thông tin cần bổ sung trong hồ sơ.", "sources": []}
    scored = [(float(vectors[0] @ vector), item) for vector, item in zip(vectors[1:], candidates, strict=True)]
    found = [item for score, item in sorted(scored, key=lambda pair: pair[0], reverse=True) if score >= .84][:2]
    return {"answer": "Các đoạn trong hồ sơ liên quan đến câu hỏi.", "sources": found} if found else no_source
