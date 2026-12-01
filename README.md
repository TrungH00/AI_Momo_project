# FraudBridge AI

## Tóm tắt

Nhóm mình xây FraudBridge để gom phản ánh nghi gian lận từ nhiều kênh vào một hàng chờ. Khách gửi lời kể và có thể đính kèm thông tin giao dịch, ảnh bằng chứng. Mã tra cứu giúp khách biết phản ánh đang ở bước nào và gửi thêm ảnh khi MoMo yêu cầu.

**Report Hub** có hai cách xem. **Theo vụ việc** đưa bản gửi lại cùng nguồn vào một mục và gợi ý cụm có cùng bằng chứng. Nhân viên xem nguồn, tách phản ánh hoặc duyệt gom vào hồ sơ. **Từng phản ánh** mở trực tiếp lời kể, giao dịch và ảnh gốc.

FraudBridge lưu phản ánh và cấp mã tra cứu trước khi đọc lời kể và ảnh ở nền. **Phân tích** hiển thị trạng thái hoặc kết quả trích số điện thoại, số tài khoản và đường dẫn. Định danh đọc từ ảnh chờ nhân viên mở ảnh gốc và xác nhận.

**Link Intelligence** phân biệt liên kết có bằng chứng ở hai phản ánh với gợi ý tương đồng thủ đoạn cần rà soát. Bấm mã phản ánh để đọc bản gốc ngay trong đồ thị. Trong **Case Workspace**, nhân viên đối chiếu các điểm chung và thông tin riêng, hỏi theo hồ sơ để mở lại đoạn nguồn, rồi ghi kết luận và xuất Excel. Khách tra cứu được trạng thái mới.

## Thực thể và thuộc tính

| Thực thể | Thông tin lưu |
| --- | --- |
| **Phản ánh**<br>`reports` | Mã phản ánh, mã tra cứu, kênh gửi, lời kể, thông tin giao dịch, ảnh, yêu cầu bổ sung, độ cấp bách và trạng thái. |
| **Định danh từ bằng chứng**<br>`entities` | Số điện thoại, tài khoản hoặc đường dẫn, vai trò, đoạn trích hoặc ảnh nguồn và tình trạng xác minh. |
| **Liên kết phản ánh**<br>`report_links` | Hai phản ánh được nối với nhau, lý do và bằng chứng hai phía hoặc điểm tương đồng. |
| **Hồ sơ xử lý**<br>`cases` | Mã hồ sơ, tên, trạng thái, kết luận, cách xử lý, thời điểm mở và chốt. |
| **Danh sách theo dõi**<br>`blacklist` | Số điện thoại, tài khoản hoặc đường dẫn cần theo dõi, hồ sơ và bằng chứng làm căn cứ, thời điểm thêm. |
| **Nhật ký xử lý**<br>`audit_logs` | Ai đã làm gì, khi nào, trên phản ánh hoặc hồ sơ nào. |
| **Việc phân tích**<br>`analysis_jobs` | Phản ánh cần đọc, trạng thái chạy và số lần thử lại. |
| **Tách khỏi cụm**<br>`work_queue_splits` | Phản ánh đã được tách khỏi đề xuất theo một bằng chứng cụ thể. |

Một hồ sơ có thể gom nhiều phản ánh. Mỗi định danh truy được về lời kể hoặc ảnh của phản ánh nguồn.

## Luồng xử lý

![Lưu đồ FraudBridge từ tiếp nhận phản ánh, bổ sung ảnh và đối chiếu bằng chứng đến chốt hồ sơ](docs/FraudBridge-Core-Workflow.png)

## Chạy và tích hợp

<details>
<summary>Tích hợp AI của Hieu</summary>

Bản web dùng xử lý local mặc định. Pre-check gợi ý trường có thể bổ sung trước khi gửi phản ánh. Người gửi vẫn có thể tiếp tục ngay ở lần xác nhận kế tiếp. API AI đi qua luồng tiếp nhận, phân tích nền, liên kết và hồ sơ đang có.

Để dùng Gemini trong môi trường đã được phép xử lý dữ liệu, cài `requirements-gemini.txt`, đặt `FB_AI_PROVIDER=gemini` và `GEMINI_API_KEY`. Có thể đặt `GEMINI_MODEL_FAST` và `GEMINI_EMBED_MODEL` để chọn model được cấp quyền. `/health` cho biết provider đã được cấu hình. Khi provider gặp lỗi, các thao tác dùng kết quả xử lý local. Ảnh được đọc local trước. Chỉ bật `FB_GEMINI_SEND_IMAGES=1` nếu ảnh bằng chứng được phép gửi cho Gemini. Việc che số điện thoại, số tài khoản, email và URL theo mẫu không ẩn danh toàn bộ lời kể.

Pre-check giới hạn theo IP và toàn tiến trình. Gemini có giới hạn riêng theo tiến trình. Cấu hình `ALLOWED_ORIGINS` bằng danh sách origin cụ thể nếu triển khai frontend khác origin. Đặt `FB_DOCS=0` để tắt Swagger, ReDoc và OpenAPI công khai. Các thiết lập có thể truyền qua môi trường hoặc qua `--env-file` của Uvicorn.

Để nạp 12 phản ánh tổng hợp vào một thư mục dữ liệu riêng, chạy `python -m scripts.seed_mock_data --data-dir data/ai-demo`. Chạy lại giữ nguyên các phản ánh đã có. Kiểm thử ngầm bằng `python -m unittest discover -s tests -v`. Nhóm test tích hợp dùng phản hồi Gemini mô phỏng.

</details>

<details>
<summary>Chạy web demo</summary>

Tại thư mục repo, dùng môi trường Python đã cài các thư viện trong `requirements.txt`. Chuẩn bị bộ đọc ảnh tiếng Việt và mô hình tìm tương đồng một lần trước khi chạy.

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements-ai.txt
.\.venv\Scripts\python.exe -m backend.models.local
```

```powershell
.\.venv\Scripts\python.exe -m uvicorn backend.demo:create_demo --factory --host 127.0.0.1 --port 8000
```

**Report Hub** mở **Từng phản ánh** mặc định. Chọn **FB-1048 → Phân tích → Xem liên kết**, rồi bấm vào hai mã trong đồ thị để xem bản gốc tại chỗ. Chuyển sang **Theo vụ việc** và mở cụm **Cùng đường dẫn nghi vấn** để xem đoạn nguồn và duyệt gom. [Mở web](http://127.0.0.1:8000)

Dữ liệu mẫu nằm ở `data/web-demo/`. Bộ đọc ảnh Tesseract và mô hình ngữ nghĩa multilingual E5 chạy trên máy, với tệp mô hình ở `data/models/`. Copilot truy xuất các đoạn trong hồ sơ để trả lời kèm nguồn.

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
| `GET /api/inbox/work-queue` | Xem cụm đề xuất, bản gửi lại và phản ánh riêng chờ xử lý. |
| `POST /api/inbox/work-queue/case` | Duyệt các phản ánh đã chọn vào hồ sơ. |
| `POST /api/inbox/work-queue/split` | Tách phản ánh khỏi đề xuất theo bằng chứng đang xem. |
| `PATCH /api/inbox/reports/{report_id}/triage` | Đánh dấu cấp bách hoặc điều chỉnh số tiền. |
| `POST /api/inbox/reports/{report_id}/request-evidence` | Yêu cầu khách bổ sung ảnh. |
| `POST /api/inbox/reports/{report_id}/analysis` | Đọc lời kể và ảnh, lưu định danh và đoạn nguồn. |
| `GET`, `POST /api/inbox/reports/{report_id}/analysis-job` | Xem trạng thái hoặc yêu cầu phân tích nền. |
| `PUT /api/inbox/reports/{report_id}/entities` | Ghi định danh và nguồn bằng chứng. |
| `POST /api/inbox/reports/{report_id}/entities/{entity_id}/verify-image` | Xác nhận định danh đọc từ ảnh. |
| `GET /api/inbox/reports/{report_id}/graph` | Xem liên kết và căn cứ từ mỗi phản ánh. |
| `POST /api/inbox/reports/{report_id}/similarities` | Tìm phản ánh có thủ đoạn tương đồng để rà soát. |
| `GET /api/inbox/reports/{report_id}/export` | Tải phản ánh và kết quả phân tích ra Excel. |
| `POST /api/cases` | Gom phản ánh vào hồ sơ. |
| `GET /api/cases/{case_id}/comparison` | Đối chiếu định danh và nguồn trong hồ sơ. |
| `POST /api/cases/{case_id}/ask` | Hỏi theo dữ liệu hồ sơ và lấy đoạn nguồn. |
| `POST /api/cases/{case_id}/close` | Ghi kết luận. Có thể chọn định danh đã kiểm tra vào Blacklist khi kết luận `confirmed_fraud`. |
| `GET /api/cases/{case_id}/export` | Tải hồ sơ Excel. |

- **Chống trùng.** Giữ UUID v4 trong `Idempotency-Key` khi gửi lại, hoặc cặp `source`–`source_ref` khi nhập đa nguồn. Cùng khóa và dữ liệu trả mã cũ (`200`). Cùng khóa với dữ liệu khác trả `409`. Dùng chung `origin_ref` cho bản chuyển tiếp cùng gốc. Cặp có thể trùng được giữ riêng để rà soát và được loại khỏi liên kết trong đồ thị và Excel.
- **Ưu tiên.** Cấp bách cộng 45 điểm. Đạt ngưỡng tiền cộng 30 điểm. Định danh có bằng chứng khớp Blacklist từ hồ sơ khác cộng 25 điểm. Mức `01` từ 45 điểm, `02` từ 25 đến 44, `03` dưới 25.
- **Hàng chờ theo vụ việc.** Cụm lấy mức ưu tiên cao nhất và thời điểm tiếp nhận sớm nhất. Nhân viên duyệt mới tạo hồ sơ. Mỗi cụm dựa trên cùng một bằng chứng có nguồn ở từng phản ánh.
- **Đối chiếu.** `evidence_backed` yêu cầu khớp định danh có vai trò `suspect` và có bằng chứng hai phía. Số tài khoản cần cùng mã ngân hàng `issuer`. Gợi ý tương đồng mang nhãn `unconfirmed_similarity`.

</details>

<details>
<summary>Kho dữ liệu, cấu hình và ghép với ah HIẾU</summary>

- **Dữ liệu.** Mặc định SQLite ở `data/fraudbridge.sqlite3` và ảnh ở `data/images/`. Ảnh JPEG, PNG hoặc WebP, tối đa 5 MiB và 25 MP mỗi ảnh, 5 ảnh mỗi lần gửi và 25 ảnh mỗi phản ánh. [Schema SQL](backend/core/schema.sql)
- **Cấu hình.** `FB_DATA_DIR` đổi thư mục dữ liệu. `FB_HIGH_AMOUNT_VND` đổi ngưỡng tiền, mặc định 5.000.000 VND. `FB_STAFF_ACTOR` đặt tên hiển thị trong Audit Log bản demo.
- **Phân tích nền.** `create_app` chạy một việc phân tích tại một thời điểm trên mỗi cơ sở dữ liệu. Đặt `FB_BACKGROUND_ANALYSIS=0` khi chạy API trong môi trường cần điều khiển từng việc phân tích.
- **S3.** `FB_S3_BUCKET` chọn bucket riêng tư. `FB_S3_PREFIX` mặc định là `fraudbridge`. Có thể đặt `FB_S3_ENDPOINT_URL`. Cần quyền `GetObject`, `PutObject` và `DeleteObject` trong tiền tố đã chọn. Bản demo đã thử với kho S3 mô phỏng.
- **Ghép AI.** Gắn `mount_core(app, Settings.from_env())`. Dùng `EntityInput` cho kết quả trích xuất. Văn bản cần `quote` khớp đoạn `[start_offset, end_offset)` trong `description` theo chỉ số Unicode Python. Với ảnh, dùng `attachment_id` và xác nhận nguồn. Lưu gợi ý tương đồng bằng `save_pattern_link(connection, PatternLink(...))` trong giao dịch ghi. Khi ghép xác thực, `staff_actor` nhận danh tính người xử lý. [Schema Python](backend/schemas/core.py)

</details>
