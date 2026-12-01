import os
from dataclasses import dataclass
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

    def __post_init__(self) -> None:
        if len(self.staff_key.encode()) < 32:
            raise ValueError("FB_STAFF_KEY must contain at least 32 bytes.")
        if self.high_amount_vnd <= 0:
            raise ValueError("FB_HIGH_AMOUNT_VND must be positive.")

    @classmethod
    def from_env(cls) -> "Settings":
        return cls(
            staff_key=os.environ.get("FB_STAFF_KEY", ""),
            data_dir=Path(os.environ.get("FB_DATA_DIR", "data")),
            high_amount_vnd=int(os.environ.get("FB_HIGH_AMOUNT_VND", "5000000")),
            s3_bucket=os.environ.get("FB_S3_BUCKET") or None,
            s3_prefix=os.environ.get("FB_S3_PREFIX", "fraudbridge"),
            s3_endpoint_url=os.environ.get("FB_S3_ENDPOINT_URL") or None,
            staff_actor=os.environ.get("FB_STAFF_ACTOR", "momo_staff"),
            run_analysis_worker=os.environ.get("FB_BACKGROUND_ANALYSIS", "1") == "1",
        )
