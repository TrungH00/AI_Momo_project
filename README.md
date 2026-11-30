# AI_Momo_project · FraudBridge Core Backend

FraudBridge tiếp nhận phản ánh từ nhiều kênh. Nhân viên MoMo dùng hàng chờ để xem mức ưu tiên, mở bằng chứng hai phía, gom hồ sơ và ghi quyết định xử lý.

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

## Dữ liệu

| Bảng | Dữ liệu |
| --- | --- |
| `reports` | Phản ánh, nguồn, giao dịch, mã tra cứu, trạng thái, danh mục ảnh và hồ sơ điều tra. |
| `entities` | Số điện thoại, tài khoản nhận tiền hoặc URL. Mỗi bản ghi giữ giá trị chuẩn hóa, vai trò và nguồn. |
| `report_links` | Liên kết `evidence_backed` có bằng chứng hai phía hoặc `unconfirmed_similarity` có lý do. |
| `cases` | Nhóm báo cáo do nhân viên lập, kết luận và thời điểm chốt. |
| `blacklist` | Định danh do nhân viên chọn khi chốt gian lận, kèm hồ sơ và bằng chứng. |
| `audit_logs` | Hoạt động nghiệp vụ, định danh người thực hiện, thời điểm và dữ liệu thay đổi. |

Ảnh JPEG, PNG hoặc WebP tối đa 5 MiB mỗi ảnh, tối đa 5 ảnh mỗi lần gửi. Tên tệp trong kho ảnh là ID do máy chủ cấp. Danh mục ảnh thuộc báo cáo, nên đổi từ lưu cục bộ sang S3 cần di chuyển cả ảnh và giữ nguyên ID.

## API

| Thao tác | Điểm gọi |
| --- | --- |
| Khách gửi phản ánh từ giao dịch đang xem | `POST /api/customer/reports` · form `description`, `transaction_ref?`, `amount_vnd?`, `images?` |
| Khách tra cứu ba bước | `POST /api/customer/reports/status` · JSON `lookup_code` · `received → in_review → resolved` |
| Khách gửi ảnh theo yêu cầu | `POST /api/customer/reports/evidence` · form `lookup_code`, `evidence_request_id`, `images` |
| Nhập đa nguồn | `POST /api/inbox/reports` · form như phía khách, thêm `source`, `source_ref`, `origin_ref?` |
| Lọc Unified Inbox và mở phản ánh | `GET /api/inbox/reports` · `source`, `status`, `priority`, `duplicates_only`, `q`, `limit`, `offset` · chi tiết tại `/{report_id}` |
| Phân loại và yêu cầu bổ sung | `PATCH /api/inbox/reports/{report_id}/triage` · `urgent`, `amount_vnd?` · `POST .../request-evidence` · `message` |
| Xem ảnh nguồn | `GET /api/inbox/reports/{report_id}/evidence/{attachment_id}` |
| Đồng bộ thực thể và xác nhận OCR | `PUT /api/inbox/reports/{report_id}/entities` · JSON `entities` · `POST .../entities/{entity_id}/verify-image` |
| Xem đồ thị quan hệ | `GET /api/inbox/reports/{report_id}/graph` · `nodes`, `edges`, `links` |
| Gom nhóm, chốt và xuất Excel | `GET /api/cases` · `POST /api/cases` · `GET /api/cases/{case_id}` · `PUT .../reports` · `POST .../close` · `GET .../export` |

Nguồn dùng `in_app`, `email`, `cs`, `partner`. UI có thể tạo UUID v4 và gửi tự động trong `Idempotency-Key` khi khách nhấn gửi. Gửi lại cùng nội dung và khóa, hoặc cùng `source` và `source_ref` khi nhập, sẽ nhận cùng báo cáo. Dùng `origin_ref` chung cho bản chuyển tiếp cùng gốc. Inbox đánh dấu bản có thể trùng để nhân viên kiểm tra.

Risk Score cộng 45 điểm khi nhân viên xác định cấp bách, 30 khi giá trị giao dịch đạt ngưỡng cấu hình, 25 khi thực thể có bằng chứng khớp Blacklist từ hồ sơ khác. Ưu tiên `01` từ 45 điểm, `02` từ 25 đến 44, `03` dưới 25. Điểm dùng để xếp hàng chờ.

## Ghép kết quả AI

- Khai báo `mount_core(app, Settings.from_env())` trong ứng dụng của nhóm mình. Module `backend.app:create_app` chạy phần Core độc lập.
- Kết quả trích xuất dùng `EntityInput` trong `backend/schemas/core.py`. Truyền `kind`, `role`, `raw_value`, `quote` và nguồn. Văn bản dùng `start_offset` bao gồm ký tự đầu và `end_offset` loại ký tự cuối theo chỉ số Unicode của Python trên `description`. Ảnh dùng `attachment_id` và cần xác nhận bởi nhân viên.
- Đối chiếu chính xác dùng định danh đã chuẩn hóa cùng vai trò `suspect`. Tài khoản ngân hàng cần mã ngân hàng `issuer` ở cả hai bên. Phản ánh trùng gốc hoặc trùng nội dung được loại khỏi đối chiếu chính xác. Liên kết hiển thị đoạn nguồn của mỗi bên để nhân viên tự đối chiếu.
- Dùng `save_pattern_link(connection, PatternLink(...))` trong giao dịch ghi để lưu kết quả tương đồng dưới nhãn `unconfirmed_similarity`. Khi chốt, nhân viên gửi `outcome`, `resolution` và danh sách `blacklist_entity_ids` đã kiểm tra nếu kết luận `confirmed_fraud`.
- Bản demo dùng khóa chung phía máy chủ. Khi ghép xác thực nhân viên, ánh xạ dependency `backend.core.dependencies.staff_actor` sang danh tính thực để lịch sử ghi theo người xử lý.

## Kiểm thử

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
```

Bộ thử tạo dữ liệu tạm, kiểm tra gửi lại đồng thời, tra cứu và bổ sung ảnh, đối chiếu cùng định danh khác vai trò, khớp theo ngân hàng, chốt hồ sơ và đọc tệp Excel. S3 được kiểm tra bằng phản hồi SDK mô phỏng.
