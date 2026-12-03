# FraudBridge AI

Cổng người dùng tiếp nhận phản ánh và ảnh bằng chứng. Report Hub giúp đội ngũ vận hành lọc phản ánh, xem kết quả phân tích, đối chiếu bằng chứng và xử lý hồ sơ. Hai giao diện dùng chung API và SQLite.

## Mã nguồn

[Tải toàn bộ mã nguồn (.zip)](https://github.com/hieuhoohoo-prog/AI_Momo_project/archive/refs/heads/main.zip). Ứng dụng nằm trong thư mục `Test_Phase`.

## Cách chạy

Cài Python 3.12 64-bit và Node.js 22.12 trở lên. Mở PowerShell tại `Test_Phase`.

```powershell
1. Cài thư viện Python cho lõi hệ thống và Gemini
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt -r requirements-ai.txt
.\.venv\Scripts\python.exe -m backend.models.local

2. Cài thư viện Node.js và build sẵn giao diện Cổng người dùng
npm.cmd ci
npm.cmd run build:customer

$env:FB_DEMO_DATA_DIR = 'data/live-intake'
$env:FB_DEMO_SEED = '0'
$env:FB_AI_PROVIDER = 'local'
.\.venv\Scripts\python.exe -m backend.demo --port 8013
```

- [Cổng người dùng](http://127.0.0.1:8013/customer/) để gửi và tra cứu phản ánh.
- [Report Hub](http://127.0.0.1:8013/#reports) để nhận và xử lý phản ánh.

Để chạy với dữ liệu mẫu, dừng máy chủ, nạp bộ mẫu bằng `.\.venv\Scripts\python.exe -m scripts.seed_operator_demo`, đặt `FB_DEMO_DATA_DIR` thành `data/operator-demo-50` rồi chạy lại lệnh khởi động.

## Công nghệ và thư viện mã nguồn mở

| Thành phần | Công nghệ và thư viện |
| --- | --- |
| Cổng người dùng | React, TypeScript, Vite, Lucide |
| Giao diện vận hành | HTML, CSS, JavaScript |
| API và cơ sở dữ liệu | Python, FastAPI, Pydantic, Uvicorn, SQLite, python-multipart, idna |
| Ảnh bằng chứng và xuất Excel | Pillow, boto3 cho kho ảnh S3, openpyxl |
| Xử lý cục bộ và cấu hình | Tesseract qua tesserocr, NumPy, ONNX Runtime, Tokenizers, python-dotenv |
| Kiểm thử API | unittest, HTTPX |

Danh sách phụ thuộc được khai báo trong `package.json`, `package-lock.json` và các tệp `requirements*.txt`.

## Tài sản có sẵn

| Tài sản | Vị trí trong mã nguồn |
| --- | --- |
| Logo và biểu tượng FraudBridge | `assets/` và `web/favicon.svg` |
| Phông chữ Be Vietnam Pro | `web/fonts/` kèm giấy phép SIL Open Font License |
| Phông chữ DM Sans VN | `customer-portal/public/fonts/` kèm ghi công và giấy phép SIL Open Font License |
| Lưu đồ xử lý | `docs/FraudBridge-Core-Workflow.png` |
| Dữ liệu kiểm thử giả lập | `backend/demo_data.py`, `backend/review_data.py` và `scripts/` |

## Công cụ và mô hình AI

| Công cụ | Vai trò |
| --- | --- |
| Tesseract OCR với `vie` và `eng` | Đọc chữ từ ảnh bằng chứng |
| Multilingual E5 Small (`Xenova/multilingual-e5-small`, ONNX) | Gợi ý phản ánh có thủ đoạn tương đồng khi chạy cục bộ |
| Google Gemini qua `google-genai` | Trích thông tin, gợi ý tương đồng và chọn đoạn nguồn khi hỏi theo hồ sơ. Tên model nằm trong `.env.example` |

Để dùng Gemini, cài `requirements-gemini.txt`, chép `.env.example` thành `.env`, điền `GEMINI_API_KEY` rồi đặt `FB_AI_PROVIDER=gemini` trước khi khởi động lại.
