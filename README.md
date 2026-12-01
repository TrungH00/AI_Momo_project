# FraudBridge AI

Frontend React của branch Linh kết nối API FraudBridge Core trong bản sao repository dùng chung tại `AI_Momo_project/Web_phase1`.

## Chạy local trên macOS

Nếu chưa có bản sao FraudBridge Core tại `AI_Momo_project/`, lấy đúng phiên bản dùng với frontend này từ repository chung. Lệnh tạo checkout riêng trong thư mục đó.

```sh
git clone --no-checkout https://github.com/hieuhoohoo-prog/AI_Momo_project.git AI_Momo_project
git -C AI_Momo_project checkout --detach b85ce41b583071ff5b841700bd26ff82aae2b831
```

1. Chuẩn bị Python 3.12+ và SQLite 3.38+ tại thư mục frontend.

   ```sh
   python3.12 -m venv .venv-backend
   source .venv-backend/bin/activate
   python -m pip install -r AI_Momo_project/Web_phase1/requirements.txt
   python -B scripts/run_local_backend.py
   ```

   Launcher ưu tiên backend trong `~/Desktop/Backend_Hieu` khi thư mục này có mặt. Có thể chỉ định vị trí khác bằng `--backend-root /absolute/path/to/backend-checkout`. Khi chưa có bản tải về, launcher dùng FraudBridge Core trong `AI_Momo_project/Web_phase1`. Các API Report Hub, Customer và Case hoạt động với Core và bộ phân tích nền. Nhóm endpoint Gemini riêng của nhánh Hiếu cần môi trường AI riêng.

2. Chạy `bun install` nếu frontend chưa có dependencies, rồi chạy `bun run dev`. Mở địa chỉ Vite. Report Hub gọi API qua cùng origin. Vite tự cấp khóa staff cho backend loopback bằng tệp server-only trong `.local/fraudbridge`. Khi cấu hình lần đầu, chạy backend trước Vite.

3. Để mở dữ liệu nghiệp vụ, chạy launcher với `--data-dir /absolute/path/to/data` trỏ tới thư mục có `fraudbridge.sqlite3` và kho ảnh tương ứng. Launcher cũng tự tìm database ở thư mục `data` của bản tải về. Để mở sáu report mẫu trên cùng URL frontend, chạy launcher với `--samples`. Hai chế độ dùng hai database riêng.

Vite chuyển tiếp `/api/*` đến `http://127.0.0.1:8000` theo mặc định. `FB_API_TARGET` cho phép thay đổi backend đích. Bản triển khai ngoài máy local cần gateway cùng origin để xác thực người dùng và chuyển tiếp đến API.

## Kiểm thử

Chạy `bun run build` ở thư mục frontend. Xem [README backend](AI_Momo_project/Web_phase1/README.md) để chạy bộ kiểm thử API và cấu hình các mô hình AI tùy chọn.

## Dữ liệu mẫu nhánh Hieu

`data/hieu/reports.json` lưu sáu report mẫu `BR-001245`–`BR-001250` từ `Web_phase1/scripts/seed_mock_data.py` ở nhánh `Hieu`, commit `c7c5746`. Repo nguồn khai báo đây là dữ liệu mẫu. Report Hub đọc các bản ghi đã nhập qua API.

Từ thư mục frontend, dùng Python đã cài dependency backend để nhập vào một database local riêng.

```sh
python scripts/import_hieu_reports.py --data-dir /absolute/path/to/hieu-sample
```

Đặt `FB_DATA_DIR` của backend trỏ tới thư mục đó. Script dùng logic tiếp nhận report hiện có, giữ mã nguồn và giờ gửi theo múi giờ Việt Nam. Có thể chạy lại với cùng thư mục dữ liệu.

## Cổng gửi báo cáo dành cho khách hàng

Từ thư mục frontend, build riêng bằng `bun run build:customer`. Kết quả nằm trong `customer-portal/dist/`. Bản build của Fraud Operations vẫn dùng `bun run build` và `dist/`.

Chạy cổng khách hàng bằng môi trường Python của backend. Dùng cùng thư mục SQLite và kho ảnh với Report Hub.

```sh
python -B scripts/run_customer_portal.py --data-dir /absolute/path/to/shared-data
```

Cổng khách hàng có service và origin riêng, mặc định chạy trên loopback cổng 5174. Khi phục vụ qua HTTPS, đặt service này sau gateway dành cho origin khách hàng và giữ Fraud Operations sau gateway nội bộ. Service khách hàng chỉ phục vụ bản build riêng và ba endpoint POST tiếp nhận, tra cứu, bổ sung ảnh. Service dùng chung database và lưu trữ bằng chứng của Core. Backend nội bộ tiếp tục xử lý hàng đợi như trước.

Danh mục, thời điểm sự việc, kênh, người nhận và đường dẫn được lưu trong mô tả. API giữ mã và số tiền giao dịch ở trường riêng, nhận tối đa năm ảnh JPEG, PNG hoặc WebP mỗi lần gửi, tối đa 5 MiB mỗi ảnh. Khách nhận mã báo cáo và mã tra cứu từ API sau khi lưu thành công.
