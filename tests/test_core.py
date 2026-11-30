import io
import sqlite3
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from uuid import uuid4

import boto3
from botocore.response import StreamingBody
from botocore.stub import Stubber
from fastapi.testclient import TestClient
from openpyxl import load_workbook
from PIL import Image

from backend.app import create_app
from backend.core.settings import Settings
from backend.core.storage import ImageUpload, S3Storage, stream_evidence
from backend.models.records import Attachment
from backend.schemas.core import PatternLink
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
        self.app = create_app(Settings(STAFF_KEY, Path(directory)))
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

    def test_schema_and_openapi(self):
        self.db.initialize()
        with self.db.session() as connection:
            self.assertEqual(connection.execute("PRAGMA foreign_keys").fetchone()[0], 1)
            names = {row[0] for row in connection.execute("SELECT name FROM sqlite_master WHERE type = 'table'")}
            self.assertEqual(names, {"reports", "entities", "report_links", "cases", "blacklist", "audit_logs"})
            with self.assertRaises(sqlite3.IntegrityError):
                connection.execute("INSERT INTO audit_logs(action,actor,details,created_at) VALUES('x','x','{}','x')")
        self.assertEqual(self.client.get("/docs").status_code, 200)
        spec = self.client.get("/openapi.json").json()
        self.assertIn("/api/inbox/reports/{report_id}/graph", spec["paths"])
        self.assertIn("APIKeyHeader", spec["components"]["securitySchemes"])

    def test_s3_adapter_private_roundtrip(self):
        settings = Settings(STAFF_KEY, s3_bucket="fraudbridge-demo", s3_prefix="proof/")
        client = boto3.client("s3", region_name="ap-southeast-1", aws_access_key_id="test", aws_secret_access_key="test")
        storage = S3Storage(settings, client)
        content = png("black")
        image = ImageUpload(Attachment("image-id", "image/png", len(content), "placeholder"), content)
        params = {"Bucket": "fraudbridge-demo", "Key": "proof/image-id"}
        with Stubber(client) as stub:
            stub.add_response("put_object", {}, {**params, "Body": content, "ContentType": "image/png"})
            stub.add_response("get_object", {"Body": StreamingBody(io.BytesIO(content), len(content))}, params)
            stub.add_response("delete_object", {}, params)
            storage.put(image)
            self.assertEqual(b"".join(stream_evidence(storage, "image-id")), content)
            storage.delete("image-id")
            stub.assert_no_pending_responses()


if __name__ == "__main__":
    unittest.main()
