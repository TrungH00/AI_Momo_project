# FraudBridge · Core Backend & Data

## Tóm tắt

FraudBridge gom phản ánh nghi gian lận từ nhiều kênh để đội ngũ MoMo xử lý trong một hàng chờ. Khách gửi phản ánh, đính kèm ảnh nếu có, nhận mã tra cứu và bổ sung bằng chứng khi được yêu cầu.

Phần **Người 1 – Core Backend & Data** phụ trách dữ liệu và luồng xử lý từ tiếp nhận đến chốt hồ sơ. Hệ thống xếp ưu tiên và gợi ý các phản ánh đáng xem cùng. Nhân viên MoMo kiểm tra bằng chứng, gom hồ sơ, ghi kết luận và xuất Excel.

## Thực thể và thuộc tính

| Thực thể | Thuộc tính nghiệp vụ |
| --- | --- |
| **Phản ánh**<br>`reports` | Mã phản ánh, mã tra cứu, kênh tiếp nhận và tham chiếu nguồn.<br>Nội dung, mã giao dịch, số tiền, ảnh đính kèm và yêu cầu bổ sung ảnh.<br>Đánh dấu cấp bách, trạng thái, thời điểm tiếp nhận và cập nhật, hồ sơ được gắn. |
| **Định danh từ bằng chứng**<br>`entities` | Mã bản ghi, phản ánh nguồn, loại định danh (số điện thoại, số tài khoản hoặc URL), giá trị gốc và giá trị chuẩn hóa.<br>Vai trò, mã ngân hàng nếu có, đoạn trích và vị trí trong lời kể hoặc ảnh nguồn, trạng thái xác minh. |
| **Liên kết giữa phản ánh**<br>`report_links` | Mã liên kết, hai phản ánh, loại liên kết, lý do và thời điểm tạo.<br>Định danh làm căn cứ ở hai phía cho liên kết chính xác, hoặc điểm tương đồng cho gợi ý chưa xác minh. |
| **Hồ sơ xử lý**<br>`cases` | Mã hồ sơ, tên, trạng thái, kết luận, nội dung xử lý, thời điểm mở và chốt. |
| **Danh sách theo dõi**<br>`blacklist` | Loại và giá trị chuẩn hóa của định danh, mã ngân hàng nếu có.<br>Hồ sơ xác nhận gian lận, định danh làm căn cứ và thời điểm thêm. |
| **Nhật ký xử lý**<br>`audit_logs` | Mã nhật ký, thao tác, người thực hiện, thời điểm, chi tiết và phản ánh hoặc hồ sơ liên quan. |

Một hồ sơ có thể gom nhiều phản ánh. Mỗi định danh truy được về lời kể hoặc ảnh của phản ánh nguồn.

## Luồng xử lý

1. **Tiếp nhận.** Phản ánh vào hàng chờ. Khách dùng mã tra cứu để theo dõi ba bước Đã nhận → Đang xử lý → Đã xử lý.
2. **Rà soát.** Nhân viên MoMo xem mức ưu tiên 01–03, kiểm tra báo cáo có thể trùng và yêu cầu thêm ảnh khi cần.
3. **Đối chiếu và chốt.** Hai phản ánh độc lập ghi cùng số người gọi có thể được gợi ý xem cùng. Nếu một phản ánh ghi đó là số tổng đài, vai trò được giữ riêng. Nhân viên kiểm tra bằng chứng trước khi ghi kết luận. Hệ thống lưu lịch sử và xuất hồ sơ ra Excel.

[Lưu đồ PNG](docs/FraudBridge-Core-Workflow.png) · [Bản draw.io](docs/FraudBridge-Core-Workflow.drawio)

## Chạy và tích hợp

<details>
<summary>Chạy demo và kiểm thử</summary>

Dùng Python 3.12+ và SQLite 3.38+. Mở PowerShell tại thư mục repo.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
$env:FB_STAFF_KEY = .\.venv\Scripts\python.exe -c "import secrets; print(secrets.token_urlsafe(32))"
$env:FB_STAFF_KEY
.\.venv\Scripts\python.exe -m uvicorn backend.app:create_app --factory
```

Dùng khóa vừa hiện trong **Authorize** để thử API của đội ngũ MoMo. [Swagger](http://127.0.0.1:8000/docs) · [OpenAPI](http://127.0.0.1:8000/openapi.json)

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
```

</details>

<details>
<summary>API và quy tắc xử lý</summary>

| API | Thao tác |
| --- | --- |
| `POST /api/customer/reports` | Gửi phản ánh và nhận mã tra cứu. |
| `POST /api/customer/reports/status` | Tra cứu trạng thái và lấy mã yêu cầu bổ sung ảnh nếu có. |
| `POST /api/customer/reports/evidence` | Gửi ảnh kèm mã tra cứu và mã yêu cầu. |
| `POST /api/inbox/reports` | Nhập phản ánh từ ứng dụng, email, bộ phận hỗ trợ hoặc đối tác. |
| `GET /api/inbox/reports` | Lọc hàng chờ. |
| `PATCH /api/inbox/reports/{report_id}/triage` | Đánh dấu cấp bách hoặc điều chỉnh số tiền. |
| `POST /api/inbox/reports/{report_id}/request-evidence` | Yêu cầu khách bổ sung ảnh. |
| `PUT /api/inbox/reports/{report_id}/entities` | Ghi định danh và nguồn bằng chứng. |
| `POST /api/inbox/reports/{report_id}/entities/{entity_id}/verify-image` | Xác nhận định danh đọc từ ảnh. |
| `GET /api/inbox/reports/{report_id}/graph` | Xem liên kết và căn cứ từ mỗi phản ánh. |
| `POST /api/cases` | Gom phản ánh vào hồ sơ. |
| `POST /api/cases/{case_id}/close` | Ghi kết luận. Có thể chọn định danh đã kiểm tra vào Blacklist khi kết luận `confirmed_fraud`. |
| `GET /api/cases/{case_id}/export` | Tải hồ sơ Excel. |

- **Chống trùng.** Giữ UUID v4 trong `Idempotency-Key` khi gửi lại, hoặc cặp `source`–`source_ref` khi nhập đa nguồn. Cùng khóa và dữ liệu trả mã cũ (`200`). Cùng khóa với dữ liệu khác trả `409`. Dùng chung `origin_ref` cho bản chuyển tiếp cùng gốc. Cặp có thể trùng được giữ riêng để rà soát và được loại khỏi liên kết trong đồ thị và Excel.
- **Ưu tiên.** Cấp bách cộng 45 điểm. Đạt ngưỡng tiền cộng 30 điểm. Định danh có bằng chứng khớp Blacklist từ hồ sơ khác cộng 25 điểm. Mức `01` từ 45 điểm, `02` từ 25 đến 44, `03` dưới 25.
- **Đối chiếu.** `evidence_backed` yêu cầu khớp định danh có vai trò `suspect` và có bằng chứng hai phía. Số tài khoản cần cùng mã ngân hàng `issuer`. Gợi ý tương đồng mang nhãn `unconfirmed_similarity`.

</details>

<details>
<summary>Kho dữ liệu, cấu hình và ghép với Người 2</summary>

- **Dữ liệu.** Mặc định SQLite ở `data/fraudbridge.sqlite3` và ảnh ở `data/images/`. Ảnh JPEG, PNG hoặc WebP, tối đa 5 MiB và 25 MP mỗi ảnh, 5 ảnh mỗi lần gửi và 25 ảnh mỗi phản ánh. [Schema SQL](backend/core/schema.sql)
- **Cấu hình.** `FB_DATA_DIR` đổi thư mục dữ liệu. `FB_HIGH_AMOUNT_VND` đổi ngưỡng tiền, mặc định 5.000.000 VND. `FB_STAFF_ACTOR` đặt tên hiển thị trong Audit Log bản demo.
- **S3.** `FB_S3_BUCKET` chọn bucket riêng tư. `FB_S3_PREFIX` mặc định là `fraudbridge`. Có thể đặt `FB_S3_ENDPOINT_URL`. Cần quyền `GetObject`, `PutObject` và `DeleteObject` trong tiền tố đã chọn. Bản demo đã thử với kho S3 mô phỏng.
- **Ghép AI.** Gắn `mount_core(app, Settings.from_env())`. Dùng `EntityInput` cho kết quả trích xuất. Văn bản cần `quote` khớp đoạn `[start_offset, end_offset)` trong `description` theo chỉ số Unicode Python. Với ảnh, dùng `attachment_id` và xác nhận nguồn. Lưu gợi ý tương đồng bằng `save_pattern_link(connection, PatternLink(...))` trong giao dịch ghi. Khi ghép xác thực, `staff_actor` nhận danh tính người xử lý. [Schema Python](backend/schemas/core.py)

</details>
