import io
import json
import tempfile
import unittest
from dataclasses import replace
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

from fastapi.testclient import TestClient
from PIL import Image

from backend.ai.client import Gemini
from backend.app import create_app
from backend.core.settings import Settings
from backend.models import local
from backend.services.analysis_jobs import process_one
from scripts.seed_mock_data import seed


KEY = "test-key-for-hieu-integration-1234567890"
STAFF = {"X-Staff-Key": KEY}


class FakeModels:
    def __init__(self):
        self.requests = []
        self.content_models = []
        self.embeddings = []
        self.responses = {}
        self.error = None

    def generate_content(self, *, contents, config, model):
        name = config["response_json_schema"]["title"]
        self.requests.append((name, contents))
        self.content_models.append(model)
        if self.error:
            raise self.error
        return SimpleNamespace(text=json.dumps(self.responses[name]))

    def embed_content(self, *, contents, model):
        self.embeddings.append(contents)
        return SimpleNamespace(embeddings=[SimpleNamespace(values=[6.0, 8.0])])


class HieuIntegrationTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.settings = Settings(KEY, Path(tmp.name), run_analysis_worker=False)
        self.app = create_app(self.settings)
        self.models = FakeModels()
        self.provider()
        self.client = self.enterContext(TestClient(self.app))

    def provider(self, images=False):
        self.app.state.ai = Gemini(
            replace(self.settings, gemini_send_images=images), models=self.models, image_part=lambda **parts: parts,
        )

    def submit(self, description, files=None):
        response = self.client.post("/api/customer/reports", data={"description": description}, files=files)
        self.assertEqual(response.status_code, 201, response.text)
        return response.json()["id"]

    def test_public_precheck_masks_and_constrains_suggestions(self):
        self.models.responses["PreCheckDraft"] = {"fields": ["amount", "images"]}
        response = self.client.post("/api/customer/reports/pre-check", json={
            "description": "SĐT +84 900 000 211, số tài khoản 123 456 789, https://viet.invalid/abc",
            "has_amount": True,
        })
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.headers["Cache-Control"], "no-store")
        self.assertIn("ảnh", response.json()["missing_prompts"][0])
        self.assertNotIn("số tiền", " ".join(response.json()["missing_prompts"]))
        sent = self.models.requests[-1][1][0]
        for value in ("900 000 211", "123 456 789", "viet.invalid"):
            self.assertNotIn(value, sent)
        self.assertEqual(sent.count("[FB-PII-"), 3)
        for _ in range(11):
            self.assertEqual(self.client.post("/api/customer/reports/pre-check", json={"description": "Giao dịch lạ"}).status_code, 200)
        limited = self.client.post("/api/customer/reports/pre-check", json={"description": "Giao dịch lạ"})
        self.assertEqual(limited.status_code, 429)
        self.assertEqual(limited.headers["Retry-After"], "60")
        self.submit("Có thể gửi mà chưa bổ sung các trường.")

    def test_background_analysis_rejects_invented_quote_and_preserves_source(self):
        description = "Số tài khoản ghi trên tin là 123456789012. Tôi nghi họ mạo danh."
        report_id = self.submit(description)
        self.models.responses["AIExtractionResult"] = {
            "scam_pattern": "fake_authority", "scam_summary": "Người gửi nghi mạo danh.", "missing_info": [],
            "entities": [
                {"entity_type": "bank_account", "value": "[FB-PII-1]", "issuer": "VCB",
                 "evidence_quote": "Số tài khoản ghi trên tin là [FB-PII-1]."},
                {"entity_type": "phone", "value": "0900000211", "evidence_quote": "Số 0900000211", "issuer": ""},
            ],
        }
        state = self.app.state
        self.assertTrue(process_one(state.database, state.storage, self.settings.high_amount_vnd, ai=state.ai))
        detail = self.client.get(f"/api/inbox/reports/{report_id}", headers=STAFF).json()
        self.assertEqual(detail["analysis_state"], "done")
        self.assertEqual(detail["analysis"]["ai_review"]["scam_pattern"], "fake_authority")
        entity, = detail["entities"]
        self.assertEqual((entity["kind"], entity["role"], entity["issuer"] or ""), ("bank_account", "unknown", ""))
        self.assertIn(entity["quote"], description)
        self.assertNotIn("123456789012", self.models.requests[0][1][0])

    def test_batch_analysis_tracks_reports_and_returns_only_selected_connections(self):
        first = self.submit("Lời kể thứ nhất.\nSố người gọi: 0900 000 213\nLink được gửi: https://batch-test.invalid/xac-minh")
        second = self.submit("Lời kể thứ hai.\nSố người gọi: 0900 000 213\nLink được gửi: https://batch-test.invalid/xac-minh")
        outside = self.submit("Lời kể ngoài lượt phân tích.\nSố người gọi: 0900 000 213")
        closed = self.submit("Phản ánh đã được xử lý.")
        state = self.app.state
        with state.database.session(write=True) as connection:
            connection.execute("UPDATE reports SET status = 'resolved' WHERE id = ?", (closed,))
        self.models.responses["AIExtractionResult"] = {
            "scam_pattern": "other", "scam_summary": "Hai lời kể về cuộc gọi.", "missing_info": [], "entities": [],
        }

        path = "/api/inbox/analysis-batch"
        missing = "0" * 32
        ids = [first, second, first, closed, missing]
        self.assertEqual(self.client.post(path, json={"report_ids": ids}).status_code, 401)
        self.assertEqual(self.client.get(path, headers=STAFF).status_code, 422)
        self.assertEqual(self.client.post(path, headers=STAFF, json={"report_ids": [first] * 21}).status_code, 422)
        queued = self.client.post(path, headers=STAFF, json={"report_ids": ids})
        self.assertEqual(queued.status_code, 202, queued.text)
        self.assertEqual([row["state"] for row in queued.json()["items"]], ["queued", "queued", "resolved", "missing"])
        for _ in range(3):
            self.assertTrue(process_one(state.database, state.storage, self.settings.high_amount_vnd, ai=state.ai))
        self.assertFalse(process_one(state.database, state.storage, self.settings.high_amount_vnd, ai=state.ai))
        view = self.client.get(path, headers=STAFF, params={"report_ids": ids})
        self.assertEqual(view.status_code, 200, view.text)
        self.assertEqual([row["state"] for row in view.json()["items"]], ["done", "done", "resolved", "missing"])
        self.assertEqual(view.json()["links"], [
            {"left_report_id": min(first, second), "right_report_id": max(first, second),
             "link_type": "evidence_backed", "evidence_kinds": ["phone", "url"]},
        ])
        self.assertNotIn(outside, view.text)
        self.assertEqual(self.models.content_models, [self.settings.gemini_model] * 3)

    def test_ocr_requires_opt_in_and_preserves_attachment_review(self):
        image = io.BytesIO()
        Image.new("RGB", (32, 32), "white").save(image, format="PNG")
        report_id = self.submit("Ảnh tin nhắn có số người gọi.", [("images", ("proof.png", image.getvalue(), "image/png"))])
        self.models.responses["AIExtractionResult"] = {
            "scam_pattern": "other", "scam_summary": "Kèm ảnh.", "missing_info": [], "entities": [],
        }
        self.models.responses["ImageText"] = {"text": "Số người gọi: 0900 000 213"}
        route = f"/api/inbox/reports/{report_id}/analysis"
        with patch("backend.models.local.read_image", side_effect=local.ModelUnavailable("offline")):
            before = self.client.post(route, headers=STAFF).json()
            self.assertEqual(before["analysis"]["images"][0]["status"], "unavailable")
            self.assertNotIn("ImageText", [name for name, _ in self.models.requests])
            self.provider(images=True)
            after = self.client.post(route, headers=STAFF).json()
        self.assertEqual(after["analysis"]["images"][0]["status"], "read")
        entity, = after["entities"]
        self.assertFalse(entity["verified"])
        self.assertEqual(entity["attachment_id"], after["attachments"][0]["id"])
        self.assertEqual(self.client.post(route).status_code, 401)
        self.assertEqual(self.client.post("/api/intelligence/analyze", json={"image_paths": ["C:\\other.png"]}).status_code, 404)

    def test_embedding_saves_unconfirmed_link_only(self):
        first = self.submit("Người gọi mạo danh bộ phận hỗ trợ, bảo tôi cung cấp mã để xác minh ví.")
        self.submit("Người lạ yêu cầu truy cập trang xác minh ví để lấy lại tiền.")
        result = self.client.post(f"/api/inbox/reports/{first}/similarities", headers=STAFF)
        self.assertEqual(result.status_code, 200, result.text)
        link, = result.json()["links"]
        self.assertEqual(link["link_type"], "unconfirmed_similarity")
        self.assertEqual(link["method"], "embedding")
        self.assertEqual(len(self.models.embeddings), 2)

    def test_copilot_uses_only_real_case_sources(self):
        description = "Cuộc gọi yêu cầu tôi đặt cọc để giữ chỗ. Tôi lưu lại tin nhắn."
        first = self.submit(description)
        self.submit("Phản ánh riêng có thông tin nằm ngoài hồ sơ này.")
        case = self.client.post("/api/cases", headers=STAFF, json={"title": "Cuộc gọi giữ chỗ", "report_ids": [first]})
        self.assertEqual(case.status_code, 201, case.text)
        route = f"/api/cases/{case.json()['id']}/ask"
        self.models.responses["CopilotSources"] = {"citations": [0]}
        response = self.client.post(route, headers=STAFF, json={"question": "Tóm tắt hồ sơ này."})
        citation, = response.json()["sources"]
        self.assertEqual(citation["report_id"], first)
        self.assertIn(citation["quote"], description)
        self.assertNotIn("nằm ngoài hồ sơ", self.models.requests[-1][1][0])
        self.assertEqual(self.models.content_models[-1], self.settings.gemini_smart_model)
        self.models.responses["CopilotSources"] = {"citations": [-1, 23]}
        with patch("backend.models.local.embed", side_effect=local.ModelUnavailable("offline")):
            response = self.client.post(route, headers=STAFF, json={"question": "Mô tả cuộc gọi."})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["sources"], [])

    def test_provider_failure_leaves_local_evidence_available(self):
        first = self.submit("Số người gọi: 0900 000 217. Họ đề nghị xác minh ví.")
        self.models.error = RuntimeError("private provider error")
        response = self.client.post(f"/api/inbox/reports/{first}/analysis", headers=STAFF)
        self.assertEqual(response.status_code, 200, response.text)
        self.assertIsNone(response.json()["analysis"]["ai_review"])
        self.assertEqual(response.json()["entities"][0]["role"], "suspect")
        self.assertNotIn("private provider error", response.text)

    def test_copilot_reuses_verified_sources_when_smart_model_is_unavailable(self):
        models = self.models
        models.responses["CopilotSources"] = {"citations": [0]}
        generate = models.generate_content

        class ServiceUnavailable(RuntimeError):
            code = 503

        def fail_smart(**kwargs):
            if kwargs["model"] == self.settings.gemini_smart_model:
                self.assertEqual(kwargs["config"]["thinking_config"], {"thinking_level": "low"})
                raise ServiceUnavailable("provider unavailable")
            return generate(**kwargs)

        with patch.object(models, "generate_content", side_effect=fail_smart) as call:
            ai = self.app.state.ai
            source = {"quote": "Biên nhận mẫu ghi đã thanh toán."}
            self.assertEqual(ai.ask_copilot("Biên nhận ghi gì?", [source]), [source])
            self.assertEqual(call.call_count, 2)
            self.assertEqual(models.content_models, [self.settings.gemini_model])
            with self.assertRaises(ServiceUnavailable):
                ai.ask_copilot("Biên nhận ghi gì?", [source], allow_fast_fallback=False)

    def test_docs_cors_and_seed(self):
        self.assertEqual(seed(self.settings.data_dir), 12)
        self.assertEqual(seed(self.settings.data_dir), 0)
        with self.assertRaisesRegex(ValueError, "GEMINI_API_KEY"):
            replace(self.settings, ai_provider="gemini")
        app = create_app(replace(self.settings, expose_docs=False, allowed_origins=("https://staff.invalid",)))
        with TestClient(app) as client:
            self.assertEqual(client.get("/health").json()["ai_provider"], "local")
            self.assertEqual(client.get("/docs").status_code, 404)
            self.assertEqual(client.get("/openapi.json").status_code, 404)
            headers = {"Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "X-Staff-Key"}
            allowed = client.options("/api/cases", headers=dict(headers, Origin="https://staff.invalid"))
            rejected = client.options("/api/cases", headers=dict(headers, Origin="https://other.invalid"))
            self.assertEqual(allowed.headers.get("Access-Control-Allow-Origin"), "https://staff.invalid")
            self.assertNotIn("Access-Control-Allow-Origin", rejected.headers)
