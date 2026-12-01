import os
from dotenv import load_dotenv
from google import genai

load_dotenv()

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
GEMINI_MODEL_FAST = os.getenv("GEMINI_MODEL_FAST", "gemini-3.5-flash-lite")
GEMINI_MODEL_SMART = os.getenv("GEMINI_MODEL_SMART", "gemini-4-hydrogen")
GEMINI_EMBED_MODEL = os.getenv("GEMINI_EMBED_MODEL", "gemini-embedding-2")

if not GEMINI_API_KEY or GEMINI_API_KEY == "dien_api_key_cua_ban_vao_day":
    raise ValueError(
        "Chưa cấu hình GEMINI_API_KEY hợp lệ trong file backend/.env. "
        "Vui lòng lấy key miễn phí tại https://aistudio.google.com/"
    )

ai_client = genai.Client(api_key=GEMINI_API_KEY)
