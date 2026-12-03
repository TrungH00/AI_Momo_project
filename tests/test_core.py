import io
import sqlite3
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from unittest.mock import MagicMock, patch
from uuid import uuid4

import boto3
from botocore.response import StreamingBody
from botocore.stub import Stubber
from fastapi import HTTPException
from fastapi.testclient import TestClient
from openpyxl import load_workbook
from PIL import Image

from backend.app import create_app
from backend.core.settings import Settings
from backend.core.storage import S3Storage
from backend.schemas.core import PatternLink
from backend.services import analysis_jobs
from backend.services.matching import save_pattern_link


STAFF_KEY = "local-test-key" * 4
STAFF = {"X-Staff-Key": STAFF_KEY}
PHONE = "0900000123"


def png(color: str) -> bytes:
    with io.BytesIO() as buffer:
        Image.new("RGB", (12, 12), color).save(buffer, format="PNG")
        return buffer.getvalue()


class CoreTest(unittest.TestCase):
    def setUp(self):
        directory = self.enterContext(tempfile.TemporaryDirectory())
        self.app = create_app(Settings(STAFF_KEY, Path(directory), run_analysis_worker=False))
        self.client = self.enterContext(TestClient(self.app))
        self.db = self.app.state.database

    def submit(self, text, *, source=None, amount=None, origin=None):
        data = {"description": text}
        if amount is not None:
            data["amount_vnd"] = str(amount)
        path = "/api/customer/reports"
        if source:
            path = "/api/inbox/reports"
            data.update(source=source, source_ref=uuid4().hex)
            if origin:
                data["origin_ref"] = origin
        response = self.client.post(path, data=data, headers=STAFF if source else {})
        self.assertEqual(response.status_code, 201, response.text)
        return response.json()

    def entity(self, report, quote, value=PHONE, *, kind="phone", role="suspect", issuer=None, attachment=None):
        item = {
            "kind": kind, "role": role, "raw_value": value, "quote": quote, "issuer": issuer,
        }
        if attachment:
            item["attachment_id"] = attachment
        else:
            item["start_offset"], item["end_offset"] = 0, len(quote)
        return self.client.put(
            f"/api/inbox/reports/{report['id']}/entities", headers=STAFF, json={"entities": [item]},
        )

    def tracking(self, report):
        return self.client.post("/api/customer/reports/status", json={"lookup_code": report["lookup_code"]}).json()

    def detail(self, report):
        return self.client.get(f"/api/inbox/reports/{report['id']}", headers=STAFF).json()

    def graph(self, report):
        return self.client.get(f"/api/inbox/reports/{report['id']}/graph", headers=STAFF).json()

    def test_customer_tracking_retry_and_evidence(self):
        headers = {"Idempotency-Key": str(uuid4())}
        data = {"description": "Khách phản ánh giao dịch đã chọn", "transaction_ref": "TX-DEMO-01"}
        files = {"images": ("receipt.png", png("pink"), "image/png")}
        first = self.client.post("/api/customer/reports", data=data, files=files, headers=headers)
        again = self.client.post("/api/customer/reports", data=data, files=files, headers=headers)
        self.assertEqual((first.status_code, again.status_code), (201, 200), (first.text, again.text))
        self.assertEqual(first.json(), again.json())
        report = first.json()
        path = f"/api/inbox/reports/{report['id']}"
        self.assertEqual(self.tracking(report)["step"], 1)
        self.assertEqual(self.client.get(path).status_code, 401)
        detail = self.detail(report)
        self.assertNotIn("lookup_code", detail)
        evidence_url = f"{path}/evidence/{detail['attachments'][0]['id']}"
        self.assertEqual(self.client.get(evidence_url).status_code, 401)
        self.assertEqual(self.client.get(evidence_url, headers=STAFF).content, files["images"][1])
        other = self.submit("Một khách gửi riêng")
        self.assertEqual(self.client.get(evidence_url.replace(report["id"], other["id"]), headers=STAFF).status_code, 404)

        conflict = self.client.post(
            "/api/customer/reports", data={"description": "Nội dung khác"}, headers=headers,
        )
        self.assertEqual(conflict.status_code, 409)
        bad = self.client.post(
            "/api/customer/reports", data=data, files={"images": ("invalid.png", b"invalid", "image/png")},
        )
        self.assertEqual(bad.status_code, 415)
        self.client.post(f"{path}/request-evidence", headers=STAFF, json={"message": "Gửi ảnh biên lai."})
        tracking = self.tracking(report)
        self.assertEqual(tracking["step"], 2)
        self.assertEqual(tracking["evidence_request"], "Gửi ảnh biên lai.")
        evidence_data = {key: tracking[key] for key in ("lookup_code", "evidence_request_id")}
        extra = {"images": ("more.png", png("blue"), "image/png")}
        endpoint = "/api/customer/reports/evidence"
        sent = self.client.post(endpoint, data=evidence_data, files=extra)
        self.assertEqual(sent.status_code, 200, sent.text)
        self.assertIsNone(sent.json()["evidence_request"])

        self.client.post(f"{path}/request-evidence", headers=STAFF, json={"message": "Gửi ảnh đoạn chat."})
        retried = self.client.post(endpoint, data=evidence_data, files=extra)
        self.assertEqual(retried.json()["evidence_request"], "Gửi ảnh đoạn chat.")
        stale = self.client.post(endpoint, data=evidence_data, files={"images": ("old.png", png("red"), "image/png")})
        self.assertEqual(stale.status_code, 409)
        self.assertEqual(len(self.detail(report)["attachments"]), 2)

    def test_original_report_and_ocr_evidence(self):
        intake = self.client.post(
            "/api/customer/reports",
            data={"description": "Tôi có ảnh chụp tin nhắn cần kiểm tra.", "amount_vnd": "150000"},
            files={"images": ("message.png", png("blue"), "image/png")},
        )
        self.assertEqual(intake.status_code, 201, intake.text)
        report = intake.json()
        other = self.submit(f"Tôi nhận cuộc gọi từ số {PHONE} yêu cầu xác minh.", source="email")
        hotline = self.submit(f"Số tổng đài: {PHONE}", source="cs")
        unsure = self.submit(f"Tôi chưa biết đây có phải số người gọi: {PHONE}", source="email")
        for item in (other, hotline, unsure):
            response = self.client.post(f"/api/inbox/reports/{item['id']}/analysis", headers=STAFF)
            self.assertEqual(response.status_code, 200, response.text)
        path = f"/api/inbox/reports/{report['id']}"
        self.assertIsNone(self.detail(report)["analysis"])
        self.client.patch(f"{path}/triage", headers=STAFF, json={"urgent": False, "amount_vnd": 200000})
        with patch("backend.models.local.read_image", return_value=f"Số người gọi: {PHONE}") as ocr:
            analyzed = self.client.post(f"{path}/analysis", headers=STAFF)
            self.assertEqual(analyzed.status_code, 200, analyzed.text)
            data = analyzed.json()
            self.assertEqual((data["submitted_amount_vnd"], data["amount_vnd"]), (150000, 200000))
            self.assertTrue(data["submitted_amount_known"])
            self.assertEqual(data["completeness"], {"state": "needs_info", "missing": ["mã giao dịch"]})
            entity, = data["entities"]
            self.assertFalse(entity["verified"])
            self.assertEqual(entity["attachment_id"], data["analysis"]["images"][0]["attachment_id"])
            self.assertEqual(self.graph(report)["links"], [])
            proof = f"{path}/evidence/{entity['attachment_id']}?preview=1"
            self.assertEqual(self.client.get(proof).status_code, 401)
            preview = self.client.get(proof, headers=STAFF)
            self.assertEqual(preview.headers["Content-Type"], "image/jpeg")
            self.assertEqual(preview.headers["Cache-Control"], "no-store")
            verified = self.client.post(f"{path}/entities/{entity['id']}/verify-image", headers=STAFF)
            self.assertEqual(verified.status_code, 200, verified.text)
            repeated = self.client.post(f"{path}/analysis", headers=STAFF).json()
            self.assertEqual(repeated["entities"], [verified.json()])
            ocr.assert_called_once()
        exact, = self.graph(report)["links"]
        self.assertEqual({exact["left_report_id"], exact["right_report_id"]}, {report["id"], other["id"]})
        exported = self.client.get(f"{path}/export", headers=STAFF)
        self.assertEqual(exported.status_code, 200, exported.text)
        book = load_workbook(io.BytesIO(exported.content), read_only=True)
        self.addCleanup(book.close)
        self.assertEqual(book.sheetnames, ["Report", "Analysis", "Entities", "OCR"])
        self.assertIn(PHONE, book["OCR"]["C2"].value)

    def test_case_uses_evidence_and_similarity_stays_unconfirmed(self):
        first = self.submit(f"Người gọi đòi xác minh ví.\nSố người gọi: {PHONE}")
        second = self.submit(f"Email yêu cầu cập nhật tài khoản.\nSố người gọi: {PHONE}", source="email")
        similar = self.submit("Họ bảo gửi mã xác nhận để nhận hoàn tiền.", source="cs")
        for item in (first, second):
            response = self.client.post(f"/api/inbox/reports/{item['id']}/analysis", headers=STAFF)
            self.assertEqual(response.status_code, 200, response.text)
        vector = MagicMock()
        vector.__matmul__.return_value = .91
        with patch("backend.models.local.embed", return_value=[vector, object()]) as embed:
            path = f"/api/inbox/reports/{first['id']}/similarities"
            result = self.client.post(path, headers=STAFF)
        self.assertEqual(result.status_code, 200, result.text)
        self.assertEqual(len(embed.call_args.args[0]), 2)
        exact, suggestion = result.json()["links"]
        self.assertEqual(exact["link_type"], "evidence_backed")
        self.assertEqual((suggestion["link_type"], suggestion["method"]), ("unconfirmed_similarity", "embedding"))
        self.assertIn(similar["id"], (suggestion["left_report_id"], suggestion["right_report_id"]))

        case = self.client.post("/api/cases", headers=STAFF, json={
            "title": "Rà soát yêu cầu xác minh", "report_ids": [first["id"], second["id"]],
        })
        self.assertEqual(case.status_code, 201, case.text)
        case_path = f"/api/cases/{case.json()['id']}"
        comparison, = self.client.get(f"{case_path}/comparison", headers=STAFF).json()["groups"]
        self.assertEqual(comparison["state"], "shared")
        answer = self.client.post(f"{case_path}/ask", headers=STAFF, json={"question": "Điểm chung là gì?"}).json()
        self.assertEqual({source["report_id"] for source in answer["sources"]}, {first["id"], second["id"]})
        self.assertTrue(all(PHONE in source["quote"] for source in answer["sources"]))
        unrelated = self.client.post(f"{case_path}/ask", headers=STAFF, json={"question": "Sao Mộc quay quanh gì?"}).json()
        self.assertEqual(unrelated["sources"], [])

    def test_truncated_jpeg_is_rejected_before_storage(self):
        with io.BytesIO() as buffer:
            Image.new("RGB", (12, 12), "red").save(buffer, format="JPEG")
            broken = buffer.getvalue()[:-10]
        response = self.client.post(
            "/api/customer/reports", data={"description": "Ảnh biên lai"},
            files={"images": ("receipt.jpg", broken, "image/jpeg")},
        )
        self.assertEqual(response.status_code, 415)
        self.assertEqual(list(self.app.state.storage.directory.iterdir()), [])

    def test_concurrent_idempotency_and_failed_storage(self):
        headers = {"Idempotency-Key": str(uuid4())}
        path = "/api/customer/reports"
        data = {"description": "Gửi lại hai lần"}
        files = {"images": ("same.png", png("white"), "image/png")}
        with ThreadPoolExecutor(max_workers=2) as pool:
            responses = list(pool.map(lambda _: self.client.post(path, data=data, files=files, headers=headers), range(2)))
        self.assertEqual(sorted(result.status_code for result in responses), [200, 201])
        self.assertEqual(responses[0].json()["lookup_code"], responses[1].json()["lookup_code"])

        class BrokenStorage:
            def put(self, item):
                raise OSError("offline")

            def delete(self, attachment_id):
                pass

        local = self.app.state.storage
        self.app.state.storage = BrokenStorage()
        rejected = self.client.post(path, data=data, files=files)
        self.assertEqual(rejected.status_code, 503)
        self.assertEqual(len(list(local.directory.iterdir())), 1)
        with self.db.session() as connection:
            self.assertEqual(connection.execute("SELECT count(*) FROM reports").fetchone()[0], 1)

    def test_sources_duplicates_and_matching_roles(self):
        joined = f"Người gọi tự xưng công an, số {PHONE}."
        left = self.submit(joined, source="email", origin="mail:root-1")
        copy = self.submit(f"Chuyển tiếp từ email: {joined}", source="cs", origin="mail:root-1")
        hotline_text = f"Tôi gọi lại tổng đài {PHONE}."
        hotline = self.submit(hotline_text)
        suspect_text = "Tôi nhận cuộc gọi từ +84 900 000 123."
        suspect = self.submit(suspect_text, source="partner")
        for report, quote, raw_value, role in (
            (left, joined, PHONE, "suspect"),
            (copy, f"Chuyển tiếp từ email: {joined}", PHONE, "suspect"),
            (hotline, hotline_text, PHONE, "hotline"),
            (suspect, suspect_text, "+84 900 000 123", "suspect"),
        ):
            response = self.entity(report, quote, raw_value, role=role)
            self.assertEqual(response.status_code, 200, response.text)
        links = self.graph(left)["links"]
        self.assertEqual(len(links), 1)
        self.assertEqual(links[0]["link_type"], "evidence_backed")
        self.assertEqual({entity["quote"] for entity in links[0]["evidence"]}, {joined, suspect_text})
        self.assertEqual(self.graph(hotline)["links"], [])
        self.assertEqual(self.detail(left)["possible_duplicate_ids"], [copy["id"]])
        items = self.client.get("/api/inbox/reports?source=cs&duplicates_only=true", headers=STAFF).json()
        self.assertEqual([item["id"] for item in items["items"]], [copy["id"]])
        query = self.client.get("/api/inbox/reports", params={"q": "TỔNG ĐÀI"}, headers=STAFF).json()
        self.assertEqual([item["id"] for item in query["items"]], [hotline["id"]])
        self.assertEqual(self.entity(left, f"Văn bản bịa {PHONE}").status_code, 422)
        self.assertEqual(len(self.graph(left)["links"]), 1)
        pattern = PatternLink(report_id=left["id"], related_report_id=hotline["id"], reason="Cùng có cuộc gọi", similarity=0.81)
        with self.db.session(write=True) as connection:
            link_id = save_pattern_link(connection, pattern)
            self.assertEqual(save_pattern_link(connection, pattern), link_id)
        self.assertEqual(self.graph(hotline)["links"][0]["link_type"], "unconfirmed_similarity")

    def test_banks_urls_and_image_verification(self):
        left_text = "Chuyển tới VCB 001234567."
        left = self.submit(left_text)
        same_text = "Xin chuyển vào VCB 001234567."
        same = self.submit(same_text)
        other_text = "Chuyển tới BIDV 001234567."
        other = self.submit(other_text)
        for report, text, issuer in ((left, left_text, "VCB"), (same, same_text, "vcb"), (other, other_text, "BIDV")):
            result = self.entity(report, text, "001234567", kind="bank_account", issuer=issuer)
            self.assertEqual(result.status_code, 200, result.text)
        self.assertEqual(len(self.graph(left)["links"]), 1)
        self.assertEqual(self.graph(other)["links"], [])

        url = "https://VI-DU.invalid/Nhan"
        url_text = f"Đối tượng gửi {url}."
        url_report = self.submit(url_text)
        self.assertEqual(self.entity(url_report, url_text, url, kind="url").status_code, 200)
        screenshot = self.client.post(
            "/api/customer/reports", data={"description": "Link nằm trong ảnh"},
            files={"images": ("screen.png", png("green"), "image/png")},
        ).json()
        photo = self.detail(screenshot)["attachments"][0]["id"]
        result = self.entity(screenshot, "https://vi-du.invalid/Nhan", "https://vi-du.invalid/Nhan", kind="url", attachment=photo)
        self.assertEqual(result.status_code, 200, result.text)
        entity = result.json()["items"][0]
        self.assertFalse(entity["verified"])
        self.assertEqual(self.graph(url_report)["links"], [])
        verified = self.client.post(
            f"/api/inbox/reports/{screenshot['id']}/entities/{entity['id']}/verify-image", headers=STAFF,
        )
        self.assertTrue(verified.json()["verified"])
        self.assertEqual(len(self.graph(url_report)["links"]), 1)

    def test_url_distinguishes_idn_from_a_different_domain(self):
        def submit_url(url):
            quote = f"Tin nhắn chứa {url}."
            report = self.submit(quote)
            result = self.entity(report, quote, url, kind="url")
            self.assertEqual(result.status_code, 200, result.text)
            return report

        original = submit_url("https://faß.invalid/Login")
        alias = submit_url("https://xn--fa-hia.invalid/Login")
        different = submit_url("https://fass.invalid/Login")
        self.assertEqual(len(self.graph(original)["links"]), 1)
        self.assertEqual(len(self.graph(alias)["links"]), 1)
        self.assertEqual(self.graph(different)["links"], [])

    def test_deduplication_by_transaction_or_shared_image(self):
        evidence = {"images": ("receipt.png", png("teal"), "image/png")}
        first_text = f"Tôi nhận cuộc gọi từ {PHONE}."
        first = self.client.post(
            "/api/customer/reports", data={"description": first_text, "transaction_ref": "TX-05"}, files=evidence,
        ).json()
        second_text = f"Người báo cáo ghi số liên hệ {PHONE}."
        second = self.client.post(
            "/api/inbox/reports", headers=STAFF,
            data={"description": second_text, "source": "cs", "source_ref": "CS-05", "transaction_ref": "TX-05"},
        ).json()
        third_text = f"Tôi có biên lai và số người gọi {PHONE}."
        third = self.submit(third_text)
        for report, quote in ((first, first_text), (second, second_text), (third, third_text)):
            result = self.entity(report, quote)
            self.assertEqual(result.status_code, 200, result.text)
        self.assertCountEqual(self.detail(first)["possible_duplicate_ids"], [second["id"]])
        self.assertEqual(len(self.graph(first)["links"]), 1)
        self.assertEqual(len(self.graph(second)["links"]), 1)
        self.assertNotIn(first["id"], [node["id"] for node in self.graph(second)["nodes"]])
        with self.db.session(write=True) as connection, self.assertRaises(HTTPException):
            save_pattern_link(connection, PatternLink(
                report_id=first["id"], related_report_id=second["id"], reason="Cùng giao dịch", similarity=0.9,
            ))

        self.client.post(
            f"/api/inbox/reports/{third['id']}/request-evidence", headers=STAFF, json={"message": "Gửi biên lai."},
        )
        tracking = self.tracking(third)
        data = {key: tracking[key] for key in ("lookup_code", "evidence_request_id")}
        supplement = self.client.post("/api/customer/reports/evidence", data=data, files=evidence)
        self.assertEqual(supplement.status_code, 200, supplement.text)
        self.assertCountEqual(self.detail(first)["possible_duplicate_ids"], [second["id"], third["id"]])
        self.assertEqual(self.graph(first)["links"], [])
        self.assertEqual(self.graph(third)["links"][0]["link_type"], "evidence_backed")
        case = self.client.post(
            "/api/cases", headers=STAFF,
            json={"title": "Hồ sơ ảnh trùng", "report_ids": [first["id"], second["id"], third["id"]]},
        ).json()
        exported = self.client.get(f"/api/cases/{case['id']}/export", headers=STAFF)
        sheet = load_workbook(io.BytesIO(exported.content))["Links"]
        self.assertEqual({sheet["B2"].value, sheet["C2"].value}, {second["id"], third["id"]})
        self.assertEqual(sheet.max_row, 2)

    def test_risk_case_atomic_close_and_excel(self):
        first_text = f"Đối tượng dùng số {PHONE}."
        first = self.submit(first_text)
        candidate_text = f"Gọi tôi xin OTP từ {PHONE}."
        candidate = self.submit(candidate_text, amount=5_000_000)
        other = self.submit("Báo cáo liên quan đã xem")
        entity_id = self.entity(first, first_text).json()["items"][0]["id"]
        outside_id = self.entity(candidate, candidate_text).json()["items"][0]["id"]
        self.assertEqual(self.detail(candidate)["priority"], "02")
        self.assertEqual(self.detail(other)["priority"], "03")
        decision_case = self.client.post(
            "/api/cases", headers=STAFF, json={"title": "=1+1", "report_ids": [first["id"], other["id"]]},
        )
        self.assertEqual(decision_case.status_code, 201, decision_case.text)
        case_url = f"/api/cases/{decision_case.json()['id']}"
        self.assertEqual(self.tracking(first)["step"], 2)
        bad = self.client.post(
            f"{case_url}/close", headers=STAFF,
            json={"outcome": "confirmed_fraud", "resolution": "Đã đối chiếu", "blacklist_entity_ids": [entity_id, outside_id]},
        )
        self.assertEqual(bad.status_code, 422)
        self.assertEqual(self.client.get(case_url, headers=STAFF).json()["blacklist"], [])
        self.assertEqual(self.tracking(first)["step"], 2)
        decision = {"outcome": "confirmed_fraud", "resolution": "Đã đối chiếu", "blacklist_entity_ids": [entity_id]}
        for _ in range(2):
            closed = self.client.post(f"{case_url}/close", headers=STAFF, json=decision)
            self.assertEqual(closed.status_code, 200, closed.text)
        self.assertEqual(self.tracking(first)["step"], 3)
        self.assertEqual(self.detail(candidate)["risk_score"], 55)
        self.assertEqual(self.detail(candidate)["priority"], "01")
        self.assertEqual(self.detail(candidate)["risk_factors"], {"urgency": 0, "high_amount": 30, "prior_blacklist": 25})
        self.assertEqual([event["action"] for event in closed.json()["audit"]].count("case_closed"), 1)
        self.assertEqual(closed.json()["blacklist"][0]["entity_id"], entity_id)
        download = self.client.get(f"{case_url}/export", headers=STAFF)
        self.assertEqual(download.status_code, 200, download.text[:180])
        workbook = load_workbook(io.BytesIO(download.content))
        self.assertEqual(workbook.sheetnames, ["Case", "Reports", "Evidence", "Links", "Blacklist", "Audit"])
        self.assertEqual(workbook["Case"]["B2"].value, "=1+1")
        self.assertEqual(workbook["Case"]["B2"].data_type, "s")
        self.assertEqual(workbook["Reports"].max_row, 3)
        self.assertNotIn("lookup_code", [cell.value for cell in workbook["Reports"][1]])

    def test_direct_report_closure_is_atomic_and_retry_safe(self):
        report = self.submit("Cần chốt phản ánh riêng.")
        report_id = report["id"]
        path = f"/api/inbox/reports/{report_id}/close"
        decision = {"outcome": "no_fraud", "resolution": "Đã đối chiếu thông tin giao dịch."}
        self.assertEqual(self.client.post(path, json=decision).status_code, 401)
        invalid = {"outcome": "confirmed_fraud", "resolution": "Kiểm tra", "blacklist_entity_ids": ["a" * 32]}
        self.assertEqual(self.client.post(path, headers=STAFF, json=invalid).status_code, 422)
        self.assertEqual(self.tracking(report)["step"], 1)
        self.assertIsNone(self.detail(report)["case_id"])
        with self.db.session() as connection:
            self.assertEqual(connection.execute("SELECT count(*) FROM cases").fetchone()[0], 0)

        response = self.client.post(path, headers=STAFF, json=decision)
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(self.tracking(report)["step"], 3)
        case_id = response.json()["case_id"]
        case_path = f"/api/cases/{case_id}"
        saved = self.client.get(case_path, headers=STAFF).json()
        self.assertEqual((saved["status"], saved["outcome"], saved["resolution"]),
                         ("closed", decision["outcome"], decision["resolution"]))
        self.assertEqual([item["id"] for item in saved["reports"]], [report_id])
        self.assertEqual(self.client.get(f"{case_path}/export", headers=STAFF).status_code, 200)
        self.assertEqual(self.client.post(path, headers=STAFF, json=decision).json()["case_id"], case_id)
        self.assertEqual(self.client.post(path, headers=STAFF, json=dict(decision, resolution="Kết luận khác")).status_code, 409)
        with self.db.session() as connection:
            self.assertEqual(connection.execute("SELECT count(*) FROM cases").fetchone()[0], 1)
            self.assertEqual(connection.execute("SELECT count(*) FROM audit_logs WHERE action = 'case_closed'").fetchone()[0], 1)

    def test_direct_report_closure_leaves_existing_group_open(self):
        reports = [self.submit("Phản ánh thứ nhất"), self.submit("Phản ánh thứ hai")]
        group = self.client.post("/api/cases", headers=STAFF, json={
            "title": "Hồ sơ chung", "report_ids": [item["id"] for item in reports],
        })
        self.assertEqual(group.status_code, 201, group.text)
        response = self.client.post(f"/api/inbox/reports/{reports[0]['id']}/close", headers=STAFF, json={
            "outcome": "inconclusive", "resolution": "Rà soát từng phản ánh.",
        })
        self.assertEqual(response.status_code, 409, response.text)
        self.assertEqual([self.tracking(item)["step"] for item in reports], [2, 2])
        case_id = group.json()["id"]
        self.assertEqual(self.client.get(f"/api/cases/{case_id}", headers=STAFF).json()["status"], "open")

    def test_schema_and_openapi(self):
        self.db.initialize()
        with self.db.session() as connection:
            self.assertEqual(connection.execute("PRAGMA foreign_keys").fetchone()[0], 1)
            names = {row[0] for row in connection.execute("SELECT name FROM sqlite_master WHERE type = 'table'")}
            self.assertEqual(names, {
                "reports", "entities", "report_links", "cases", "blacklist", "audit_logs",
                "analysis_jobs", "work_queue_splits",
            })
            with self.assertRaises(sqlite3.IntegrityError):
                connection.execute("INSERT INTO audit_logs(action,actor,details,created_at) VALUES('x','x','{}','x')")
        self.assertEqual(self.client.get("/docs").status_code, 200)
        spec = self.client.get("/openapi.json").json()
        expected_models = {
            "/api/inbox/reports": "ReportPage",
            "/api/inbox/reports/{report_id}": "ReportDetail",
            "/api/inbox/reports/{report_id}/graph": "RelationshipGraph",
            "/api/inbox/work-queue": "WorkQueuePage",
            "/api/cases/{case_id}": "CaseDetail",
        }
        for path, model in expected_models.items():
            schema = spec["paths"][path]["get"]["responses"]["200"]["content"]["application/json"]["schema"]
            self.assertEqual(schema["$ref"], f"#/components/schemas/{model}")
        self.assertIn("APIKeyHeader", spec["components"]["securitySchemes"])

    def test_upgrade_preserves_existing_reports(self):
        report = self.submit("Được tạo trước khi nâng cấp", source="email")
        with self.db.session(write=True) as connection:
            connection.execute("DROP VIEW visible_report_links")
            connection.execute("DROP VIEW report_duplicate_pairs")
            connection.execute("DROP INDEX reports_transaction_idx")
            connection.execute("DROP TABLE analysis_jobs")
            connection.execute("DROP TABLE work_queue_splits")
            connection.execute("PRAGMA user_version = 1")
        self.db.initialize()
        self.assertEqual(self.tracking(report)["lookup_code"], report["lookup_code"])
        detail = self.detail(report)
        self.assertEqual(detail["description"], "Được tạo trước khi nâng cấp")
        self.assertEqual(detail["analysis_state"], "queued")
        with self.db.session() as connection:
            self.assertEqual(connection.execute("PRAGMA user_version").fetchone()[0], 5)

    def test_work_queue_review_groups_and_copies(self):
        path = "/api/inbox/work-queue"
        url = "https://xacminh-qa.invalid/kiem-tra"
        reports = [
            self.submit(f"Báo cáo xác minh {index}\nLink được gửi: {url}", source="email",
                        origin="THREAD-QA" if index == 0 else None)
            for index in range(18)
        ]
        copies = [self.submit(f"Bản chuyển tiếp {index}", source="partner", origin="THREAD-QA") for index in range(6)]
        other = [self.submit(f"Đối chiếu biên nhận {index}", source="cs") for index in range(5)]
        other.append(self.submit(f"Tôi tự kiểm tra đường dẫn {url}.", source="cs"))
        for report in [*reports, other[-1]]:
            analyze = self.client.post(f"/api/inbox/reports/{report['id']}/analysis", headers=STAFF)
            self.assertEqual(analyze.status_code, 200, analyze.text)
        with self.db.session(write=True) as connection:
            connection.execute("UPDATE reports SET urgent = 1 WHERE id = ?", (reports[-1]["id"],))
            connection.executemany("UPDATE reports SET created_at = ? WHERE id = ?", [
                ("2025-04-01T00:03:00.000+00:00", other[0]["id"]),
                ("2025-04-01T00:01:00.000+00:00", other[1]["id"]),
            ])
            save_pattern_link(connection, PatternLink(
                report_id=other[-1]["id"], related_report_id=reports[0]["id"], reason="Cần đối chiếu", similarity=.93,
            ))
        self.assertEqual(self.client.get(path).status_code, 401)
        original = self.client.get(path, headers=STAFF, params={"limit": 100}).json()
        self.assertEqual(original["total"], 7)
        group = original["items"][0]
        self.assertEqual((group["kind"], group["priority"], group["report_count"]), ("linked", "01", 24))
        self.assertEqual(group["indicator"]["value"], url)
        self.assertEqual(len(group["members"]), 18)
        all_sources = {member["report"]["id"] for member in group["members"]}
        self.assertEqual(all_sources, {report["id"] for report in reports})
        self.assertEqual(original["items"][1]["members"][0]["report"]["id"], other[1]["id"])
        self.assertEqual(original["summary"], {
            "reports": 30, "items": 7, "focus": 2, "priority": 1, "linked": 1, "duplicates": 1, "pending": 11,
        })
        for scope, expected in (("focus", 2), ("priority", 1), ("linked", 1), ("duplicates", 1)):
            scoped = self.client.get(path, headers=STAFF, params={"scope": scope, "limit": 1}).json()
            self.assertEqual(scoped["total"], expected)
            self.assertEqual(scoped["items"][0]["id"], group["id"])
            self.assertEqual(scoped["summary"], original["summary"])
        self.assertEqual(self.client.get(path, headers=STAFF, params={"scope": "unknown"}).status_code, 422)
        review = self.client.get(path, headers=STAFF, params={"review_only": True}).json()
        self.assertEqual([item["members"][0]["report"]["id"] for item in review["items"]], [other[-1]["id"]])
        filtered = self.client.get(path, headers=STAFF, params={"source": "partner", "q": "Bản chuyển tiếp 4"}).json()
        self.assertEqual([item["id"] for item in filtered["items"]], [group["id"]])

        dismissed = reports[1]["id"]
        payload = {"work_id": group["id"], "report_id": dismissed}
        self.assertEqual(self.client.post(f"{path}/split", json=payload, headers=STAFF).status_code, 204)
        after = self.client.get(path, headers=STAFF, params={"limit": 100}).json()
        self.assertEqual(after["total"], 8)
        adjusted = after["items"][0]
        chosen = [member["report"]["id"] for member in adjusted["members"]]
        self.assertNotIn(dismissed, chosen)
        approval = {"work_id": group["id"], "title": "Rà soát đường dẫn", "report_ids": chosen}
        self.assertEqual(self.client.post(f"{path}/case", json=approval, headers=STAFF).status_code, 409)
        approval["work_id"] = adjusted["id"]
        saved = self.client.post(f"{path}/case", json=approval, headers=STAFF)
        self.assertEqual(saved.status_code, 201, saved.text)
        self.assertEqual({item["id"] for item in saved.json()["reports"]}, set(chosen) | {copy["id"] for copy in copies})
        self.assertEqual(self.tracking(copies[0])["step"], 2)
        self.assertEqual(self.tracking(reports[1])["step"], 1)

    def test_analysis_queue_keeps_receipt_and_retries(self):
        first = self.submit("Cần kiểm tra giao dịch vừa gửi.")
        urgent = self.submit(f"Khách nhận cuộc gọi từ số {PHONE}.")
        urgent_url = f"/api/inbox/reports/{urgent['id']}"
        self.client.patch(f"{urgent_url}/triage", headers=STAFF, json={"urgent": True})
        self.assertEqual(self.tracking(first)["step"], 1)
        self.assertEqual(self.detail(first)["analysis_state"], "queued")
        self.assertIsNone(self.detail(first)["analysis"])

        high_amount = self.app.state.settings.high_amount_vnd
        with ThreadPoolExecutor(max_workers=3) as pool:
            jobs = [job for job in pool.map(lambda _: analysis_jobs.claim(self.db, high_amount), range(3)) if job]
        self.assertEqual([job["report_id"] for job in jobs], [urgent["id"]])
        current = jobs[0]
        analysis_jobs.finish(self.db, current, failed=True)
        self.assertEqual(self.detail(urgent)["analysis_state"], "queued")
        with self.db.session(write=True) as connection:
            connection.execute("UPDATE analysis_jobs SET available_at = '2000' WHERE report_id = ?", (urgent["id"],))
        retry = analysis_jobs.claim(self.db, high_amount)
        self.assertEqual((retry["report_id"], retry["attempts"]), (urgent["id"], 2))
        self.assertNotEqual(retry["claim_token"], current["claim_token"])
        analysis_jobs.finish(self.db, current, failed=False)
        self.assertEqual(self.detail(urgent)["analysis_state"], "running")

        self.client.post(f"{urgent_url}/request-evidence", headers=STAFF, json={"message": "Gửi ảnh gốc."})
        tracking = self.tracking(urgent)
        files = {"images": ("message.png", png("red"), "image/png")}
        supplement = self.client.post("/api/customer/reports/evidence", files=files, data={
            "lookup_code": tracking["lookup_code"], "evidence_request_id": tracking["evidence_request_id"],
        })
        self.assertEqual(supplement.status_code, 200, supplement.text)
        analysis_jobs.finish(self.db, retry, failed=False)
        self.assertEqual(self.detail(urgent)["analysis_state"], "queued")
        with patch("backend.models.local.read_image", side_effect=OSError("Image reader temporarily failed")):
            self.assertTrue(analysis_jobs.process_one(self.db, self.app.state.storage, high_amount))
        self.assertEqual(self.detail(urgent)["analysis_state"], "queued")
        with self.db.session(write=True) as connection:
            connection.execute("UPDATE analysis_jobs SET available_at = '2000' WHERE report_id = ?", (urgent["id"],))
        with patch("backend.models.local.read_image", return_value=f"Số người gọi: {PHONE}"):
            self.assertTrue(analysis_jobs.process_one(self.db, self.app.state.storage, high_amount))
        result = self.detail(urgent)
        self.assertEqual(result["analysis_state"], "done")
        self.assertEqual(result["analysis"]["images"][0]["status"], "read")
        self.assertEqual(self.detail(first)["analysis_state"], "queued")

    def test_s3_private_upload_retry_and_rollback(self):
        directory = self.enterContext(tempfile.TemporaryDirectory())
        settings = Settings(STAFF_KEY, Path(directory), s3_bucket="fraudbridge-demo", s3_prefix="proof/",
                            run_analysis_worker=False)
        sdk = boto3.client("s3", region_name="ap-southeast-1", aws_access_key_id="test", aws_secret_access_key="test")
        with patch("boto3.client", return_value=sdk):
            app = create_app(settings)
        self.assertIsInstance(app.state.storage, S3Storage)
        api = self.enterContext(TestClient(app))
        stub = self.enterContext(Stubber(sdk))
        path = "/api/customer/reports"
        form = {"description": "Ảnh bằng chứng trong S3"}
        content = png("black")
        file_id, second_id = "a" * 32, "b" * 32
        first = {"Bucket": "fraudbridge-demo", "Key": f"proof/{file_id}"}
        second = {"Bucket": "fraudbridge-demo", "Key": f"proof/{second_id}"}
        files = {"images": ("report.png", content, "image/png")}
        headers = {"Idempotency-Key": str(uuid4())}
        stub.add_response("put_object", {}, {**first, "Body": content, "ContentType": "image/png"})
        with patch("backend.core.storage.record_id", return_value=file_id):
            report = api.post(path, data=form, files=files, headers=headers)
            replayed = api.post(path, data=form, files=files, headers=headers)
        self.assertEqual((report.status_code, replayed.status_code), (201, 200))
        self.assertEqual(report.json()["lookup_code"], replayed.json()["lookup_code"])
        evidence = f"/api/inbox/reports/{report.json()['id']}/evidence/{file_id}"
        self.assertEqual(api.get(evidence).status_code, 401)
        stub.add_response("get_object", {"Body": StreamingBody(io.BytesIO(content), len(content))}, first)
        self.assertEqual(api.get(evidence, headers=STAFF).content, content)

        stub.add_client_error(
            "put_object", service_error_code="AccessDenied", http_status_code=403,
            expected_params={**second, "Body": content, "ContentType": "image/png"},
        )
        stub.add_response("delete_object", {}, second)
        with patch("backend.core.storage.record_id", return_value=second_id):
            self.assertEqual(api.post(path, data=form, files=files).status_code, 503)
        with app.state.database.session() as connection:
            self.assertEqual(connection.execute("SELECT count(*) FROM reports").fetchone()[0], 1)
            self.assertEqual(connection.execute("SELECT count(*) FROM audit_logs").fetchone()[0], 1)
        stub.assert_no_pending_responses()


if __name__ == "__main__":
    unittest.main()
