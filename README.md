# FraudBridge AI

## Tóm tắt

Nhóm mình xây FraudBridge để gom phản ánh nghi gian lận từ nhiều kênh vào một hàng chờ. Khách gửi lời kể và có thể đính kèm thông tin giao dịch, ảnh bằng chứng. Mã tra cứu giúp khách biết phản ánh đang ở bước nào và gửi thêm ảnh khi MoMo yêu cầu.

Trong hàng chờ, hệ thống đánh dấu các báo cáo có thể trùng và xếp ưu tiên theo độ cấp bách, số tiền và dấu hiệu khớp danh sách theo dõi. FraudBridge đối chiếu số điện thoại, số tài khoản và đường dẫn giữa các phản ánh. Chẳng hạn, hai lời kể độc lập cùng ghi lại số của một người gọi đáng ngờ có thể được gợi ý xem cùng, kèm đoạn trích hoặc ảnh từ cả hai phía.

Nhân viên MoMo mở lại bằng chứng, gom các phản ánh liên quan thành hồ sơ và ghi kết luận. Khách có thể tra cứu trạng thái mới. Đội ngũ xem lại được ai đã xử lý và xuất hồ sơ ra Excel để bàn giao.

## Thực thể và thuộc tính

| Thực thể | Thông tin lưu |
| --- | --- |
| **Phản ánh**<br>`reports` | Mã phản ánh, mã tra cứu, kênh gửi, lời kể, thông tin giao dịch, ảnh, yêu cầu bổ sung, độ cấp bách và trạng thái. |
| **Định danh từ bằng chứng**<br>`entities` | Số điện thoại, tài khoản hoặc đường dẫn, vai trò, đoạn trích hoặc ảnh nguồn và tình trạng xác minh. |
| **Liên kết phản ánh**<br>`report_links` | Hai phản ánh được nối với nhau, lý do và bằng chứng hai phía hoặc điểm tương đồng. |
| **Hồ sơ xử lý**<br>`cases` | Mã hồ sơ, tên, trạng thái, kết luận, cách xử lý, thời điểm mở và chốt. |
| **Danh sách theo dõi**<br>`blacklist` | Số điện thoại, tài khoản hoặc đường dẫn cần theo dõi, hồ sơ và bằng chứng làm căn cứ, thời điểm thêm. |
| **Nhật ký xử lý**<br>`audit_logs` | Ai đã làm gì, khi nào, trên phản ánh hoặc hồ sơ nào. |

Một hồ sơ có thể gom nhiều phản ánh. Mỗi định danh truy được về lời kể hoặc ảnh của phản ánh nguồn.

## Luồng xử lý

![Lưu đồ FraudBridge từ tiếp nhận phản ánh, bổ sung ảnh và đối chiếu bằng chứng đến chốt hồ sơ](docs/FraudBridge-Core-Workflow.png)

## Chạy và tích hợp

<details>
<summary>Chạy web demo</summary>

Tại thư mục repo, dùng môi trường Python đã cài các thư viện trong `requirements.txt`.

```powershell
.\.venv\Scripts\python.exe -m uvicorn backend.demo:create_demo --factory --host 127.0.0.1 --port 8000
```

Mở Report Hub và chọn **Phân tích** ở phản ánh `FB-1048`. Chọn **Xem liên kết** để mở đồ thị hoặc **Case Workspace** để duyệt danh sách hồ sơ. [Mở web](http://127.0.0.1:8000)

Dữ liệu mẫu được lưu riêng tại `data/web-demo/`. Bản thử trích xuất định danh từ lời kể theo quy tắc.

</details>

<details>
<summary>Chạy API và kiểm thử</summary>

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
<summary>Kho dữ liệu, cấu hình và ghép với ah HIẾU</summary>

- **Dữ liệu.** Mặc định SQLite ở `data/fraudbridge.sqlite3` và ảnh ở `data/images/`. Ảnh JPEG, PNG hoặc WebP, tối đa 5 MiB và 25 MP mỗi ảnh, 5 ảnh mỗi lần gửi và 25 ảnh mỗi phản ánh. [Schema SQL](backend/core/schema.sql)
- **Cấu hình.** `FB_DATA_DIR` đổi thư mục dữ liệu. `FB_HIGH_AMOUNT_VND` đổi ngưỡng tiền, mặc định 5.000.000 VND. `FB_STAFF_ACTOR` đặt tên hiển thị trong Audit Log bản demo.
- **S3.** `FB_S3_BUCKET` chọn bucket riêng tư. `FB_S3_PREFIX` mặc định là `fraudbridge`. Có thể đặt `FB_S3_ENDPOINT_URL`. Cần quyền `GetObject`, `PutObject` và `DeleteObject` trong tiền tố đã chọn. Bản demo đã thử với kho S3 mô phỏng.
- **Ghép AI.** Gắn `mount_core(app, Settings.from_env())`. Dùng `EntityInput` cho kết quả trích xuất. Văn bản cần `quote` khớp đoạn `[start_offset, end_offset)` trong `description` theo chỉ số Unicode Python. Với ảnh, dùng `attachment_id` và xác nhận nguồn. Lưu gợi ý tương đồng bằng `save_pattern_link(connection, PatternLink(...))` trong giao dịch ghi. Khi ghép xác thực, `staff_actor` nhận danh tính người xử lý. [Schema Python](backend/schemas/core.py)

</details>
