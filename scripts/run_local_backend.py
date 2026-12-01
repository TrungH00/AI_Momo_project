"""Run the FraudBridge Core API next to the local React frontend."""
import argparse
import os
import runpy
import secrets
import sys
from dataclasses import replace
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
BUNDLED_CORE = ROOT / "AI_Momo_project" / "Web_phase1"
LOCAL_DIR = ROOT / ".local" / "fraudbridge"
DESKTOP_BACKEND = Path.home() / "Desktop" / "Backend_Hieu"


def find_core(directory: Path) -> Path:
    directory = directory.expanduser().resolve()
    if directory.name == "backend":
        directory = directory.parent
    for root in (directory, directory / "Web_phase1"):
        if (root / "backend" / "routers" / "inbox.py").is_file():
            return root
    raise ValueError(f"No FraudBridge backend/routers/inbox.py found under {directory}")


def get_staff_key() -> str:
    LOCAL_DIR.mkdir(mode=0o700, parents=True, exist_ok=True)
    path = LOCAL_DIR / ".env"
    try:
        with os.fdopen(os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600), "w") as config:
            config.write(f"FB_LOCAL_STAFF_KEY={secrets.token_urlsafe(48)}\n")
    except FileExistsError:
        pass

    path.chmod(0o600)
    name, _, key = path.read_text(encoding="utf-8").strip().partition("=")
    if name != "FB_LOCAL_STAFF_KEY" or len(key) < 32:
        raise ValueError(f"Invalid staff configuration in {path}")
    return key


def create_core(backend_root: Path, data_dir: Path, staff_key: str, sample: bool):
    sys.path.insert(0, str(backend_root))
    from backend.core.settings import Settings
    from import_hieu_reports import import_reports

    if sample:
        import_reports(data_dir)

    os.environ["FB_STAFF_KEY"] = staff_key
    os.environ["FB_DATA_DIR"] = str(data_dir)
    # Hieu's Core routers can run independently of the external Gemini entrypoint.
    create_app = runpy.run_path(str(BUNDLED_CORE / "backend" / "app.py"))["create_app"]
    settings = Settings.from_env()
    return create_app(replace(settings, s3_bucket=None) if sample else settings)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--backend-root", type=Path, help="Hiếu checkout or its Web_phase1 directory")
    data = parser.add_mutually_exclusive_group()
    data.add_argument("--data-dir", type=Path, help="Directory containing an existing fraudbridge.sqlite3")
    data.add_argument("--samples", action="store_true", help="Use the isolated Hieu sample database")
    args = parser.parse_args()

    try:
        configured_root = args.backend_root or (DESKTOP_BACKEND if DESKTOP_BACKEND.is_dir() else BUNDLED_CORE)
        backend_root = find_core(configured_root)
        env_data_dir = os.getenv("FB_DATA_DIR") if not args.samples else None
        explicit_data_dir = args.data_dir or (Path(env_data_dir) if env_data_dir else None)
        data_dir = (
            explicit_data_dir.expanduser().resolve() if explicit_data_dir
            else next(
                (directory for directory in (backend_root / "data", backend_root.parent / "data")
                 if (directory / "fraudbridge.sqlite3").is_file()),
                None,
            )
        )
        if explicit_data_dir and not (data_dir / "fraudbridge.sqlite3").is_file():
            raise ValueError(f"No fraudbridge.sqlite3 found in {data_dir}")
        sample = args.samples or data_dir is None
        data_dir = LOCAL_DIR / "sample" if sample else data_dir
        app = create_core(backend_root, data_dir, get_staff_key(), sample)
    except ValueError as error:
        parser.error(str(error))

    import uvicorn

    print(f"FraudBridge Core source: {backend_root}", flush=True)
    print(f"SQLite directory ({'sample' if sample else 'existing'}): {data_dir}", flush=True)
    uvicorn.run(app, host="127.0.0.1", port=8000, access_log=False)


if __name__ == "__main__":
    main()
