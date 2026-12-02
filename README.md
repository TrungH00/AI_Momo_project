# FraudBridge AI

## Tóm tắt

Nhóm mình xây FraudBridge để gom phản ánh nghi gian lận từ nhiều kênh vào một hàng chờ. Khách gửi lời kể và có thể đính kèm thông tin giao dịch, ảnh bằng chứng. Mã tra cứu giúp khách biết phản ánh đang ở bước nào và gửi thêm ảnh khi MoMo yêu cầu.

**Report Hub** mở **Hộp thư**, mỗi phản ánh một dòng và phản ánh mới nhất ở đầu. Trong **Rà soát**, hệ thống đưa mục ưu tiên 01–02, cụm có bằng chứng, bản gửi lại và mục cần xác minh lên trước. Mở cụm để xem các đoạn nguồn trước khi gom vào hồ sơ. Ở **Hộp thư → Dạng bảng**, chọn tối đa 20 phản ánh chưa chốt rồi bấm **Phân tích**. Lối tắt **AI Analysis** mở danh sách kết quả đã lưu. Dưới mỗi kết quả, **Lịch sử đối chiếu** hiển thị phản ánh trùng và kết luận từ hồ sơ trước. Mục **Intake Analytics** hiển thị xu hướng tiếp nhận và nguồn phản ánh.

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

1. **Tiếp nhận.** Khách dùng cổng của Linh để gửi phản ánh và lấy mã tra cứu. API lưu lời kể, thông tin giao dịch và ảnh. **Hộp thư** cập nhật danh sách để phản ánh mới xuất hiện trực tiếp.
2. **Phân tích.** Hàng đợi SQLite điều phối từng phản ánh. Gemini Flash-Lite đọc lời kể, OCR đọc ảnh, backend kiểm tra đoạn trích và lưu về phản ánh gốc.
3. **Đối chiếu.** SQLite v5 dò bản gửi trùng và định danh có nguồn. Embedding của Hiếu gợi ý thủ đoạn tương đồng để nhân viên xác minh. Nhân viên duyệt hồ sơ, ghi kết luận và xuất Excel.
4. **Hỏi theo hồ sơ.** Copilot dùng Gemini Hydrogen để chọn đoạn nguồn đã lưu trong hồ sơ, rồi hiển thị bằng chứng để nhân viên mở lại.

**Chốt phản ánh.** Trong AI Analysis, dùng **Chốt phản ánh** cho phản ánh riêng, hoặc mở **Case Workspace** để chốt cả hồ sơ. Mục **Gửi phản hồi cho khách** cho phép soạn riêng lời nhắn xuất hiện trên trang tra cứu. Nội dung xử lý nội bộ nằm trong hồ sơ của đội ngũ.

## Chạy web demo

Mở PowerShell ở thư mục repo. Lần đầu dùng Node.js 22.12+ và Python 3.12 64-bit để chuẩn bị cổng người dùng.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt -r requirements-ai.txt -r requirements-gemini.txt
.\.venv\Scripts\python.exe -m backend.models.local
npm.cmd ci
npm.cmd run build:customer
```

Chạy cổng người dùng của Linh và Report Hub của Đức bằng cùng máy chủ local.

```powershell
$env:FB_DEMO_DATA_DIR = 'data/live-intake'
$env:FB_DEMO_SEED = '0'
$env:FB_AI_PROVIDER = 'local'
.\.venv\Scripts\python.exe -m backend.demo --port 8013
```

Để bật Gemini, sao chép `.env.example` thành `.env` nếu chưa có, rồi điền khóa riêng vào `GEMINI_API_KEY`. File `.env` được Git bỏ qua. Mỗi máy dùng khóa riêng khi thử local. Khi chạy trên máy chủ, đặt khóa trong biến môi trường của host. [Tạo khóa ở Google AI Studio](https://aistudio.google.com/apikey)

```powershell
if (!(Test-Path .env)) { Copy-Item .env.example .env }
notepad .env
Remove-Item Env:FB_AI_PROVIDER -ErrorAction SilentlyContinue
.\.venv\Scripts\python.exe -m backend.demo --check-gemini
.\.venv\Scripts\python.exe -m backend.demo --port 8013
```

Sau khi chạy backend, mở hai tab để thử:

| Giao diện | Địa chỉ local |
| --- | --- |
| Người dùng của Linh | [Gửi và tra cứu phản ánh](http://127.0.0.1:8013/customer/) |
| Vận hành của Đức | [Report Hub](http://127.0.0.1:8013/) |

Gửi phản ánh từ cổng người dùng rồi mở dòng mới trong **Hộp thư**. Dùng mã tra cứu để xem yêu cầu ảnh, tiến độ và lời nhắn mà đội ngũ gửi khi chốt. Hai giao diện dùng cùng một FastAPI và một SQLite.

Nếu để trống khóa, bỏ qua `--check-gemini` để chạy local với OCR Tesseract và E5. `/health` cho biết provider đã cấu hình. Lệnh `--check-gemini` gửi dữ liệu giả lập để kiểm tra quyền sử dụng cả ba model.

Gemini nhận văn bản đã che các định danh nhận dạng được theo mẫu. Dùng dữ liệu giả lập khi kiểm thử cloud. Ảnh được đọc trên máy. Chỉ bật `FB_GEMINI_SEND_IMAGES=1` khi được phép gửi ảnh đến provider. Khi Hydrogen hết thời gian hoặc gặp lỗi dịch vụ, Copilot thử Flash-Lite. Backend dùng xử lý local khi Gemini không trả được kết quả.

Demo dùng dữ liệu ở `data/web-demo/`. SQLite tự nâng lên v5 khi khởi động. Có thể nạp thêm 12 phản ánh mẫu vào database riêng bằng `python -m scripts.seed_mock_data --data-dir data/ai-demo`.

### Thử vận hành với 50 phản ánh

Chạy từ thư mục repo sau khi cài phụ thuộc.

```powershell
.\.venv\Scripts\python.exe -m scripts.seed_operator_demo
$env:FB_DEMO_DATA_DIR = 'data/operator-demo-50'
$env:FB_DEMO_SEED = '0'
$env:FB_AI_PROVIDER = 'local'
.\.venv\Scripts\python.exe -m backend.demo --port 8012
```

Bộ mẫu gồm phản ánh độc lập, cụm số gọi, đường dẫn và tài khoản có bằng chứng, bản gửi lại và phản ánh có cùng số nhưng được ghi là tổng đài. Tên, số điện thoại và thời điểm sự việc nằm trong nội dung khai báo mẫu. Các thao tác được lưu trong cơ sở dữ liệu demo riêng. Chạy lại lệnh nạp giữ nguyên các phản ánh đã có và kết quả đã chốt. [Mở Report Hub mẫu](http://127.0.0.1:8012/)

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
| `POST /api/inbox/analysis-batch` | Đưa các phản ánh đã chọn vào hàng đợi dùng chung. |
| `GET /api/inbox/analysis-batch` | Theo dõi tiến độ và liên kết giữa các phản ánh được chọn. |
| `POST /api/inbox/reports/{report_id}/close` | Chốt một phản ánh riêng và lưu hồ sơ trong cùng giao dịch. |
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
