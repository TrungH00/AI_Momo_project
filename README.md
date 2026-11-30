# FraudBridge · Core Backend & Data

Phần Người 1 tiếp nhận phản ánh, đối chiếu bằng chứng và hỗ trợ đội ngũ MoMo chốt hồ sơ.

[Lưu đồ PNG](docs/FraudBridge-Core-Workflow.png) · [Bản draw.io](docs/FraudBridge-Core-Workflow.drawio)

## Chạy nhanh

Mở PowerShell tại thư mục repo. Dùng Python 3.12+ và SQLite 3.38+.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
$env:FB_STAFF_KEY = .\.venv\Scripts\python.exe -c "import secrets; print(secrets.token_urlsafe(32))"
$env:FB_STAFF_KEY
.\.venv\Scripts\python.exe -m uvicorn backend.app:create_app --factory
```

Mở Swagger. Chọn **Authorize** và dán khóa vừa hiện để gọi API của đội ngũ MoMo. [Mở Swagger](http://127.0.0.1:8000/docs)

## Luồng demo

| Bước | Thao tác | Kết quả cần thấy |
| --- | --- | --- |
| **1. Database & Storage** | Khởi động ứng dụng. | SQLite tự tạo sáu bảng. Ảnh demo lưu ở `data/images/`. |
| **2. Customer Intake** | Gửi phản ánh, tra cứu và bổ sung ảnh theo yêu cầu. | Có mã tra cứu. Trạng thái đi từ Đã nhận đến Đang xử lý rồi Đã xử lý. |
| **3. Report Hub** | Nhập phản ánh từ các kênh, lọc và phân loại. | Hàng chờ hiển thị báo cáo có thể trùng và mức ưu tiên 01–03. |
| **4. Entity Matching** | Đối chiếu số điện thoại, tài khoản hoặc URL. | Liên kết chính xác mở được bằng chứng ở cả hai báo cáo. |
| **5. Case & Export** | Gom phản ánh, ghi kết luận và xuất Excel. | Trạng thái và Audit Log được cập nhật. Có tệp `.xlsx` của hồ sơ. |

**Kiểm tra đối chiếu.** Dùng hai phản ánh về hai sự việc riêng, với lời kể khác nhau nhưng cùng số người gọi. Cặp này được gợi ý xem cùng. Một phản ánh ghi số đó là tổng đài vẫn giữ vai trò riêng.

## Tích hợp

<details>
<summary>API cho từng bước</summary>

**Khách hàng**

| API | Dữ liệu hoặc kết quả chính |
| --- | --- |
| `POST /api/customer/reports` | Gửi form `description`. Thêm `transaction_ref`, `amount_vnd`, `images` nếu có. Nhận `id` và `lookup_code`. |
| `POST /api/customer/reports/status` | Tra cứu bằng `lookup_code`. Nếu cần bổ sung ảnh, phản hồi có lời nhắn và `evidence_request_id`. |
| `POST /api/customer/reports/evidence` | Gửi `lookup_code`, `evidence_request_id` và `images`. |

**Đội ngũ MoMo**

| API | Thao tác |
| --- | --- |
| `POST /api/inbox/reports` | Đặt `source` là `in_app`, `email`, `cs` hoặc `partner`. Gắn `source_ref` và dùng cùng `origin_ref` cho bản chuyển tiếp. |
| `GET /api/inbox/reports` | Lọc hàng chờ theo nguồn, trạng thái, ưu tiên hoặc báo cáo có thể trùng. |
| `PATCH /api/inbox/reports/{report_id}/triage` | Đánh dấu cấp bách hoặc điều chỉnh số tiền. |
| `POST /api/inbox/reports/{report_id}/request-evidence` | Gửi `message` yêu cầu khách bổ sung ảnh. |
| `PUT /api/inbox/reports/{report_id}/entities` | Ghi thực thể và nguồn bằng chứng. |
| `POST /api/inbox/reports/{report_id}/entities/{entity_id}/verify-image` | Xác nhận thực thể đọc từ ảnh. |
| `GET /api/inbox/reports/{report_id}/graph` | Đọc `nodes`, `edges` và `links`. |
| `POST /api/cases` | Gom phản ánh qua `title` và `report_ids`. |
| `POST /api/cases/{case_id}/close` | Lưu `outcome`, `resolution` và danh sách `blacklist_entity_ids` nếu có. |
| `GET /api/cases/{case_id}/export` | Tải hồ sơ dạng Excel. |

Kiểu đầu vào và đầu ra đầy đủ có trong [OpenAPI](http://127.0.0.1:8000/openapi.json).

</details>

<details>
<summary>Quy tắc chống trùng, xếp ưu tiên và chốt hồ sơ</summary>

- **Gửi lại.** Giữ UUID v4 trong `Idempotency-Key` khi gửi lại từ giao diện. Khi nhập đa nguồn, giữ cặp `source`–`source_ref`. Cùng khóa và dữ liệu trả `200` với mã cũ. Dữ liệu thay đổi trả `409`.
- **Có thể trùng.** Báo cáo chung giao dịch, nguồn gốc, ảnh hoặc nội dung gửi được giữ riêng để rà soát. Cặp này được loại khỏi liên kết trong đồ thị và Excel.
- **Ưu tiên.** `risk_factors` trả 45 điểm cho cấp bách, 30 điểm nếu đạt ngưỡng tiền và 25 điểm nếu định danh có bằng chứng khớp Blacklist từ hồ sơ khác. Mức `01` từ 45 điểm, `02` từ 25 đến 44, `03` dưới 25.
- **Đối chiếu.** `evidence_backed` cần cùng định danh, vai trò `suspect` và bằng chứng ở cả hai phía. Tài khoản cần cùng mã ngân hàng `issuer`. Gợi ý tương đồng dùng `unconfirmed_similarity`.
- **Chốt.** Khách theo dõi theo thứ tự `received` → `in_review` → `resolved`. Nhân viên chỉ chọn định danh đã kiểm tra trong hồ sơ để đưa vào Blacklist khi kết luận `confirmed_fraud`.

</details>

<details>
<summary>Ghép với Người 2</summary>

1. Gắn `mount_core(app, Settings.from_env())` vào ứng dụng chung.
2. Đưa kết quả trích xuất vào `EntityInput`. Với văn bản, `quote` phải khớp nguyên văn đoạn `[start_offset, end_offset)` trong `description` theo chỉ số Unicode Python. Với ảnh, đặt `attachment_id` và chờ xác nhận của nhân viên. [Schema Python](backend/schemas/core.py)
3. Lưu gợi ý tương đồng bằng `save_pattern_link(connection, PatternLink(...))` trong giao dịch ghi. Dùng danh tính thực cho dependency `staff_actor` khi ghép xác thực.

</details>

<details>
<summary>CSDL, kho ảnh và cấu hình</summary>

SQLite lưu `reports`, `entities`, `report_links`, `cases`, `blacklist` và `audit_logs`. [Schema SQL](backend/core/schema.sql)

Ảnh hỗ trợ JPEG, PNG và WebP. Giới hạn 5 MiB và 25 MP mỗi ảnh, 5 ảnh mỗi lần gửi và 25 ảnh mỗi phản ánh.

| Biến | Công dụng |
| --- | --- |
| `FB_DATA_DIR` | Thư mục SQLite và ảnh cục bộ. Mặc định `data/`. |
| `FB_HIGH_AMOUNT_VND` | Ngưỡng xếp ưu tiên. Mặc định 5.000.000 VND. |
| `FB_STAFF_ACTOR` | Tên người thực hiện ghi vào Audit Log ở bản demo. |
| `FB_S3_BUCKET` | Bucket riêng tư để lưu ảnh. |
| `FB_S3_PREFIX`, `FB_S3_ENDPOINT_URL` | Tiền tố đối tượng, mặc định `fraudbridge`, và endpoint S3 tùy chọn. |

S3 cần quyền `GetObject`, `PutObject`, `DeleteObject` trong tiền tố cấu hình. Luồng đã thử với kho S3 mô phỏng. Bucket thật dùng thông tin xác thực của nhóm.

</details>

## Kiểm thử

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
```
