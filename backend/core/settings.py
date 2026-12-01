import os
from dataclasses import dataclass, field
from pathlib import Path


@dataclass(frozen=True)
class Settings:
    staff_key: str
    data_dir: Path = Path("data")
    high_amount_vnd: int = 5_000_000
    s3_bucket: str | None = None
    s3_prefix: str = "fraudbridge"
    s3_endpoint_url: str | None = None
    staff_actor: str = "momo_staff"
    run_analysis_worker: bool = True
    ai_provider: str = "local"
    gemini_api_key: str = field(default="", repr=False)
    gemini_model: str = "gemini-3.5-flash-lite"
    gemini_smart_model: str = "gemini-4-hydrogen"
    gemini_embed_model: str = "gemini-embedding-2"
    gemini_send_images: bool = False
    allowed_origins: tuple[str, ...] = ()
    expose_docs: bool = True

    def __post_init__(self) -> None:
        if len(self.staff_key.encode()) < 32:
            raise ValueError("FB_STAFF_KEY must contain at least 32 bytes.")
        if self.high_amount_vnd <= 0:
            raise ValueError("FB_HIGH_AMOUNT_VND must be positive.")
        if self.ai_provider not in {"local", "gemini"}:
            raise ValueError("FB_AI_PROVIDER must be local or gemini.")
        if self.ai_provider == "gemini" and not self.gemini_api_key:
            raise ValueError("Set GEMINI_API_KEY in .env or select FB_AI_PROVIDER=local.")
        if "*" in self.allowed_origins:
            raise ValueError("ALLOWED_ORIGINS must list explicit origins.")

    @classmethod
    def from_env(cls, **overrides) -> "Settings":
        key = os.environ.get("GEMINI_API_KEY", "").strip()
        if key == "?" or key.startswith("dien_api_key"):
            key = ""
        values = dict(
            staff_key=os.environ.get("FB_STAFF_KEY", ""),
            data_dir=Path(os.environ.get("FB_DATA_DIR", "data")),
            high_amount_vnd=int(os.environ.get("FB_HIGH_AMOUNT_VND", "5000000")),
            s3_bucket=os.environ.get("FB_S3_BUCKET") or None,
            s3_prefix=os.environ.get("FB_S3_PREFIX", "fraudbridge"),
            s3_endpoint_url=os.environ.get("FB_S3_ENDPOINT_URL") or None,
            staff_actor=os.environ.get("FB_STAFF_ACTOR", "momo_staff"),
            run_analysis_worker=os.environ.get("FB_BACKGROUND_ANALYSIS", "1") == "1",
            ai_provider=os.environ.get("FB_AI_PROVIDER", "").strip().lower() or ("gemini" if key else "local"),
            gemini_api_key=key,
            gemini_model=os.environ.get("GEMINI_MODEL_FAST", "").strip() or cls.gemini_model,
            gemini_smart_model=os.environ.get("GEMINI_MODEL_SMART", "").strip() or cls.gemini_smart_model,
            gemini_embed_model=os.environ.get("GEMINI_EMBED_MODEL", "").strip() or cls.gemini_embed_model,
            gemini_send_images=os.environ.get("FB_GEMINI_SEND_IMAGES") == "1",
            allowed_origins=tuple(origin.strip() for origin in os.environ.get("ALLOWED_ORIGINS", "").split(",") if origin.strip()),
            expose_docs=os.environ.get("FB_DOCS", "1") == "1",
        )
        return cls(**(values | overrides))
