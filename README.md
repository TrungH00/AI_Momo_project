# AI_Momo_project · FraudBridge Core Backend

Phần **Người 1 – Core Backend & Data** xử lý phản ánh từ lúc tiếp nhận đến khi nhân viên MoMo chốt hồ sơ. [Lưu đồ PNG](docs/FraudBridge-Core-Workflow.png) · [Bản chỉnh sửa draw.io](docs/FraudBridge-Core-Workflow.drawio)

## Chạy tại máy

Yêu cầu Python 3.12+ với SQLite 3.38+.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
$env:FB_STAFF_KEY = .\.venv\Scripts\python.exe -c "import secrets; print(secrets.token_urlsafe(32))"
.\.venv\Scripts\python.exe -m uvicorn backend.app:create_app --factory
```

Mở Swagger tại [localhost:8000/docs](http://127.0.0.1:8000/docs). Dùng giá trị `FB_STAFF_KEY` trong **Authorize** để gọi API của đội ngũ MoMo. Các API khách hàng dùng mã tra cứu.

| Biến | Giá trị |
| --- | --- |
| `FB_STAFF_KEY` | Khóa demo từ 32 byte. Giữ ở máy chủ. |
| `FB_STAFF_ACTOR` | Định danh ghi vào audit. Mặc định `momo_staff`. |
| `FB_DATA_DIR` | Thư mục dữ liệu bền vững. Mặc định `data/`. |
| `FB_HIGH_AMOUNT_VND` | Ngưỡng tiền demo. Mặc định 5.000.000 VND. |
| `FB_S3_BUCKET` | Bucket riêng tư. Khi để trống, ảnh lưu ở `data/images/`. |
| `FB_S3_PREFIX`, `FB_S3_ENDPOINT_URL` | Tiền tố đối tượng, mặc định `fraudbridge`, và endpoint tùy chọn cho dịch vụ tương thích S3. |

Để dùng S3, cấp thông tin xác thực qua IAM hoặc chuỗi cấu hình chuẩn của AWS. Vai trò cần quyền `GetObject`, `PutObject`, `DeleteObject` trong tiền tố cấu hình. Ảnh được đọc qua API có phân quyền. [Boto3 S3](https://docs.aws.amazon.com/boto3/latest/reference/services/s3.html)

## 1. Database & Storage

| Bảng | Khóa chính | Dữ liệu và quan hệ |
| --- | --- | --- |
| `reports` | `id` | Báo cáo, nguồn, giao dịch, mã tra cứu, trạng thái và danh mục ảnh. `case_id` nối với hồ sơ điều tra nếu đã gom nhóm. |
| `entities` | `id` | Thực thể đã chuẩn hóa, vai trò, đoạn trích và vị trí. `report_id` nối về báo cáo. |
| `report_links` | `id` | Nối hai báo cáo. Liên kết chính xác giữ ID thực thể hai bên. Gợi ý tương đồng giữ lý do và điểm. |
| `cases` | `id` | Tên, trạng thái, kết luận và thời điểm chốt hồ sơ. |
| `blacklist` | `kind`, `normalized_value`, `issuer` | Định danh đã được chọn khi chốt gian lận, truy về hồ sơ và thực thể nguồn. |
| `audit_logs` | `id` | Thao tác, người thực hiện, thời điểm và chi tiết thay đổi của phản ánh hoặc hồ sơ. |

`backend/core/database.py` khởi tạo và nâng phiên bản từ `schema.sql`. Phiên bản 2 thêm chỉ mục giao dịch và hai view SQL dùng chung cho khâu nhận diện trùng và hiển thị liên kết. Các báo cáo và mã tra cứu đã có được giữ lại khi nâng phiên bản.

Khi có ảnh, API kiểm tra định dạng JPEG, PNG hoặc WebP và giải mã trước khi lưu. Mỗi lần gửi tối đa 5 ảnh, mỗi ảnh tối đa 5 MiB. Kho ảnh lưu theo ID. SQLite giữ danh mục ảnh gồm ID, loại, kích thước và SHA-256. Khi ghi báo cáo lỗi, máy chủ thu hồi các ảnh vừa lưu. Khi chuyển từ lưu cục bộ sang S3, di chuyển ảnh theo đúng ID.

## 2. Customer Intake & Tracking

1. Gọi `POST /api/customer/reports` với form `description`. Có thể đính kèm `transaction_ref`, `amount_vnd` và `images`. Lưu `id` và `lookup_code` từ phản hồi `201`. UI tạo và giữ UUID v4 trong `Idempotency-Key` qua các lần gửi lại của cùng yêu cầu.
2. Gọi `POST /api/customer/reports/status` với `{"lookup_code":"<mã tra cứu>"}`. Kiểm tra ba bước `received` (Đã nhận), `in_review` (Đang xử lý), `resolved` (Đã xử lý).
3. Nhân viên gọi `POST /api/inbox/reports/{report_id}/request-evidence` với `{"message":"Vui lòng gửi ảnh biên lai."}`. Lần tra cứu tiếp theo trả lời nhắn và `evidence_request_id`.
4. Khách gọi `POST /api/customer/reports/evidence` với `lookup_code`, `evidence_request_id` và ảnh theo yêu cầu. Sau khi gửi thành công, lời nhắn được xóa và hồ sơ vẫn ở `in_review`. Nhân viên mở ảnh nguồn qua `GET /api/inbox/reports/{report_id}/evidence/{attachment_id}`.

## 3. Report Hub

1. Nhập qua `POST /api/inbox/reports` với nội dung và trường nguồn. Dùng `source` nhận `in_app`, `email`, `cs` hoặc `partner`. Gửi `source_ref` theo ID báo cáo tại kênh. Dùng `origin_ref` chung cho bản chuyển tiếp có cùng nguồn gốc.
2. Gửi lại nguyên dữ liệu với cùng `Idempotency-Key` hoặc cùng cặp `source` và `source_ref` trả báo cáo cũ (`200`). Nếu đổi dữ liệu trên cùng khóa, API trả `409`. Hai báo cáo riêng trùng mã giao dịch, cùng nguồn gốc, cùng ảnh hoặc cùng dấu vết lần gửi được đánh dấu **có thể trùng** để nhân viên rà soát.
3. Dùng `GET /api/inbox/reports` để lọc `source`, `status`, `priority`, `duplicates_only` và tìm theo `q`. Phân trang bằng `limit`, `offset`. Mở `GET /api/inbox/reports/{report_id}` để xem `possible_duplicate_ids`, bằng chứng và audit.
4. Gọi `PATCH /api/inbox/reports/{report_id}/triage` với `urgent` và `amount_vnd` nếu cần điều chỉnh. JSON trả từng khoản điểm trong `risk_factors`.

| Dấu hiệu | Điểm |
| --- | --- |
| Nhân viên xác định cấp bách | 45 |
| Số tiền đạt ngưỡng cấu hình | 30 |
| Thực thể có bằng chứng khớp Blacklist từ hồ sơ khác | 25 |

Ưu tiên `01` từ 45 điểm, `02` từ 25 đến 44, `03` dưới 25. Ví dụ, chỉ đạt ngưỡng tiền thì được 30 điểm và đứng ở mức `02`. Có thêm định danh khớp Blacklist thì được 55 điểm và lên mức `01`.

## 4. Entity Matching

1. Gọi `PUT /api/inbox/reports/{report_id}/entities` với mảng `entities`. Mỗi phần tử dùng `kind`, `role`, `raw_value`, `quote` và nguồn. Văn bản dùng `start_offset` bao gồm ký tự đầu và `end_offset` loại ký tự cuối, tính theo chỉ số Unicode của Python trên `description`. Ảnh dùng `attachment_id`. Sau khi đối chiếu ảnh, nhân viên xác nhận qua `POST /api/inbox/reports/{report_id}/entities/{entity_id}/verify-image`.
2. SQL khớp giá trị chuẩn hóa khi hai thực thể có vai trò `suspect` và có nguồn kiểm tra được. Tài khoản ngân hàng cần cùng mã `issuer`. Cặp báo cáo có thể trùng được loại khỏi đồ thị và danh sách liên kết trong Excel, kể cả khi phát hiện trùng sau lúc khách bổ sung ảnh.
3. Gọi `GET /api/inbox/reports/{report_id}/graph`. `nodes` chứa báo cáo và thực thể. `edges` nối chúng. `links` chứa lý do và hai thực thể mang nguồn khi nhãn là `evidence_backed`. Gợi ý AI dùng nhãn `unconfirmed_similarity`.

**Ca đối chiếu mẫu** gồm một báo cáo ghi số người gọi `0900000123`, một báo cáo độc lập ghi `+84 900 000 123` cùng vai trò và một báo cáo ghi số đó là tổng đài. Cặp đầu có liên kết kèm hai đoạn nguồn. Báo cáo tổng đài vẫn giữ thực thể với vai trò riêng.

## 5. Case & Export

1. Tạo hồ sơ qua `POST /api/cases` với `title` và `report_ids`. Xem hàng chờ hoặc chi tiết tại `GET /api/cases` và `GET /api/cases/{case_id}`. Bổ sung thành viên qua `PUT /api/cases/{case_id}/reports`.
2. Chốt qua `POST /api/cases/{case_id}/close`. Gửi `outcome` nhận `confirmed_fraud`, `no_fraud` hoặc `inconclusive`, cùng `resolution`. Khi xác nhận gian lận, nhân viên chọn các `blacklist_entity_ids` đã đối chiếu nguồn trong chính hồ sơ.
3. Chốt hồ sơ, cập nhật trạng thái báo cáo, thêm Blacklist và ghi Audit Log diễn ra trong một giao dịch SQLite. Tra cứu của khách chuyển sang bước 3 sau khi lưu thành công. Gửi lại cùng quyết định sẽ nhận lại hồ sơ đã chốt.
4. Tải tệp `.xlsx` qua `GET /api/cases/{case_id}/export`. Kiểm tra sáu sheet `Case`, `Reports`, `Evidence`, `Links`, `Blacklist` và `Audit`.

## Ghép với Người 2

1. Dùng `mount_core(app, Settings.from_env())` trong ứng dụng chung và tải `/openapi.json` để đọc kiểu đầu vào, đầu ra trong Swagger. Hợp đồng Python ở `backend/schemas/`.
2. Kết quả trích xuất đi vào `EntityInput`. Dùng `save_pattern_link(connection, PatternLink(...))` trong giao dịch ghi để lưu gợi ý tương đồng. Khi ghép xác thực nhân viên, ánh xạ dependency `backend.core.dependencies.staff_actor` sang danh tính thực để ghi đúng người xử lý.
3. Khi Người 2 đưa bộ dữ liệu mẫu vào CSDL, chạy lại luồng Report Hub → AI Intelligence → Relationship Graph → Case & Export trên Swagger trước khi bàn giao giao diện.

## Kiểm thử

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
```

Bộ thử tạo dữ liệu tạm và kiểm tra nâng phiên bản CSDL, gửi đồng thời, ảnh lỗi, bổ sung bằng chứng, nhận diện trùng, đối chiếu định danh, chốt hồ sơ và đọc Excel. Luồng lưu ảnh còn được chạy với dịch vụ S3 mô phỏng qua HTTP, gồm kiểm tra quyền đọc và thu hồi ảnh khi lưu thất bại. Bucket AWS thật cần cấu hình của nhóm mình.
