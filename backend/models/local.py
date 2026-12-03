import hashlib
import io
import os
from functools import lru_cache
from pathlib import Path
from tempfile import NamedTemporaryFile
from urllib.request import urlopen

from PIL import Image, ImageOps


E5 = "https://huggingface.co/Xenova/multilingual-e5-small/resolve/main"
TESSDATA = "https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/4.1.0"
MODEL_FILES = {
    "e5.onnx": (
        f"{E5}/onnx/model_quantized.onnx?download=true",
        "f80102d3f2a1229f387d3c81909990d8945513e347b0eab049f7de3c6f98c193",
    ),
    "tokenizer.json": (
        f"{E5}/tokenizer.json?download=true",
        "0b44a9d7b51c3c62626640cda0e2c2f70fdacdc25bbbd68038369d14ebdf4c39",
    ),
    "tessdata/vie.traineddata": (
        f"{TESSDATA}/vie.traineddata",
        "79df64caf7bcfb2a27df5042ecb6121e196eada34da774956995747636d5bfa1",
    ),
    "tessdata/eng.traineddata": (
        f"{TESSDATA}/eng.traineddata",
        "7d4322bd2a7749724879683fc3912cb542f19906c83bcc1a52132556427170b2",
    ),
}


class ModelUnavailable(Exception):
    pass


def model_dir() -> Path:
    return Path(os.environ.get("FB_MODEL_DIR", "data/models")).resolve()


def read_image(content: bytes) -> str:
    folder = model_dir() / "tessdata"
    if not all((folder / f"{language}.traineddata").is_file() for language in ("vie", "eng")):
        raise ModelUnavailable("Cần chuẩn bị bộ đọc ảnh tiếng Việt.")
    try:
        from tesserocr import PSM, PyTessBaseAPI
    except ImportError as exc:
        raise ModelUnavailable("Cần cài thư viện đọc ảnh.") from exc

    with Image.open(io.BytesIO(content)) as original:
        image = ImageOps.exif_transpose(original).convert("RGB")
    image.thumbnail((1800, 1800), Image.Resampling.LANCZOS)
    with PyTessBaseAPI(path=str(folder), lang="vie+eng", psm=PSM.SPARSE_TEXT) as engine:
        engine.SetImage(image)
        return engine.GetUTF8Text().strip()[:12_000]


@lru_cache(maxsize=2)
def encoder(folder: Path):
    if not all((folder / name).is_file() for name in ("e5.onnx", "tokenizer.json")):
        raise ModelUnavailable("Cần chuẩn bị mô hình tìm thủ đoạn tương đồng.")
    try:
        from onnxruntime import InferenceSession, SessionOptions
        from tokenizers import Tokenizer
    except ImportError as exc:
        raise ModelUnavailable("Cần cài thư viện tìm tương đồng.") from exc

    tokenizer = Tokenizer.from_file(str(folder / "tokenizer.json"))
    tokenizer.enable_truncation(max_length=256)
    tokenizer.enable_padding(pad_id=1, pad_token="<pad>")
    options = SessionOptions()
    options.intra_op_num_threads = 2
    options.inter_op_num_threads = 1
    session = InferenceSession(str(folder / "e5.onnx"), sess_options=options, providers=["CPUExecutionProvider"])
    return tokenizer, session


def embed(texts: list[str]):
    tokenizer, session = encoder(model_dir())
    import numpy as np

    result = []
    for start in range(0, len(texts), 12):
        batch = tokenizer.encode_batch(texts[start:start + 12])
        mask = np.asarray([item.attention_mask for item in batch], dtype=np.int64)
        inputs = {
            "input_ids": np.asarray([item.ids for item in batch], dtype=np.int64),
            "attention_mask": mask,
            "token_type_ids": np.asarray([item.type_ids for item in batch], dtype=np.int64),
        }
        output = session.run(None, {item.name: inputs[item.name] for item in session.get_inputs()})[0]
        pooled = (output * mask[:, :, None]).sum(axis=1) / mask.sum(axis=1)[:, None]
        result.extend(pooled / np.maximum(np.linalg.norm(pooled, axis=1, keepdims=True), 1e-12))
    return result


def prepare_models() -> None:
    for name, (url, expected) in MODEL_FILES.items():
        target = model_dir() / name
        if target.is_file():
            with target.open("rb") as content:
                if hashlib.file_digest(content, "sha256").hexdigest() == expected:
                    continue
        target.parent.mkdir(parents=True, exist_ok=True)
        temporary = None
        try:
            with urlopen(url, timeout=45) as response, NamedTemporaryFile(dir=target.parent, delete=False) as output:
                temporary = Path(output.name)
                digest = hashlib.sha256()
                while chunk := response.read(1024 * 1024):
                    digest.update(chunk)
                    output.write(chunk)
            if digest.hexdigest() != expected:
                raise ValueError(f"Checksum mismatch for {name}")
            temporary.replace(target)
            print(f"Ready: {name}")
        finally:
            if temporary is not None:
                temporary.unlink(missing_ok=True)


if __name__ == "__main__":
    prepare_models()
