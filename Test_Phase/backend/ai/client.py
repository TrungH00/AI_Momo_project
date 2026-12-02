import json
import logging
from collections import deque
from collections.abc import Callable
from math import isfinite, sqrt
from pathlib import Path
from threading import Lock
from time import monotonic

from pydantic import BaseModel

from backend.ai.pii_masker import PIIMasker
from backend.schemas.ai_extraction import AIExtractionResult, CopilotSources, ImageText, PreCheckDraft


logger = logging.getLogger(__name__)
PROMPTS = Path(__file__).with_name("prompts")


def fallback[T](operation: Callable[[], T], default: T) -> T:
    try:
        return operation()
    except Exception as error:
        # Provider errors can include request data and credentials in their messages.
        logger.warning("Optional AI operation failed (%s)", type(error).__name__)
        return default


class Gemini:
    def __init__(self, settings, *, models=None, image_part=None):
        self.settings = settings
        if models is None:
            from google import genai
            from google.genai import types

            self.client = genai.Client(
                api_key=settings.gemini_api_key,
                http_options=types.HttpOptions(timeout=30_000),
            )
            models = self.client.models
            image_part = types.Part.from_bytes
        self.models = models
        self.image_part = image_part
        self.calls: deque[float] = deque()
        self.lock = Lock()

    def reserve(self) -> None:
        with self.lock:
            now = monotonic()
            while self.calls and self.calls[0] <= now - 60:
                self.calls.popleft()
            if len(self.calls) >= 60:
                raise RuntimeError("Gemini request budget exhausted")
            self.calls.append(now)

    def structured[T: BaseModel](self, prompt: str, schema: type[T], data, image=None, *, model: str | None = None) -> T:
        contents = [json.dumps(data, ensure_ascii=False)]
        if image is not None:
            contents.append(image)
        model = model or self.settings.gemini_model
        config = {
            "system_instruction": (PROMPTS / f"{prompt}.txt").read_text(encoding="utf-8"),
            "response_mime_type": "application/json",
            "response_json_schema": schema.model_json_schema(),
        }
        if prompt == "copilot" and model.removeprefix("models/") == "gemini-4-hydrogen":
            config["thinking_config"] = {"thinking_level": "low"}
        self.reserve()
        reply = self.models.generate_content(model=model, contents=contents, config=config)
        return schema.model_validate_json(reply.text)

    def extract_report(self, description: str) -> AIExtractionResult:
        masker = PIIMasker()
        item = self.structured("extraction", AIExtractionResult, {"description": masker.mask(description)})
        for entity in item.entities:
            entity.value = masker.unmask(entity.value)
            entity.evidence_quote = masker.unmask(entity.evidence_quote)
        # Keep PII masked in generated prose. Exact entity evidence is validated locally.
        return item

    def precheck_report(self, description: str, missing: list[str]) -> PreCheckDraft:
        return self.structured("precheck", PreCheckDraft, {
            "description": PIIMasker().mask(description), "missing": missing,
        })

    def read_image(self, data: bytes, mime_type: str) -> str:
        image = self.image_part(data=data, mime_type=mime_type)
        return self.structured("ocr", ImageText, {}, image).text

    def find_similar_patterns(self, texts: list[str]) -> list[float]:
        masker = PIIMasker()
        vectors = []
        for text in texts:
            self.reserve()
            result = self.models.embed_content(model=self.settings.gemini_embed_model, contents=masker.mask(text))
            values = result.embeddings[0].values
            if not values or not all(isfinite(value) for value in values):
                raise ValueError("Invalid embedding")
            norm = sqrt(sum(value * value for value in values))
            if not norm or not isfinite(norm):
                raise ValueError("Invalid embedding norm")
            vectors.append([value / norm for value in values])
        # Use strict dimension checks instead of silently truncating via zip.
        return [sum(a * b for a, b in zip(vectors[0], vector, strict=True)) for vector in vectors[1:]]

    def ask_copilot(self, question: str, candidates: list[dict], *, allow_fast_fallback: bool = True) -> list[dict]:
        masker = PIIMasker()
        data = {
            "question": masker.mask(question),
            "sources": [{"id": i, "quote": masker.mask(item["quote"])} for i, item in enumerate(candidates)],
        }
        try:
            reply = self.structured("copilot", CopilotSources, data, model=self.settings.gemini_smart_model)
        except Exception as error:
            code = getattr(error, "code", None)
            if (not allow_fast_fallback or self.settings.gemini_smart_model == self.settings.gemini_model
                    or code not in {429, 500, 502, 503, 504}):
                raise
            logger.warning("Copilot smart model unavailable (HTTP %s), using the fast model", code)
            reply = self.structured("copilot", CopilotSources, data)
        if any(not 0 <= index < len(candidates) for index in reply.citations):
            raise ValueError("Unknown source returned")
        return [candidates[index] for index in dict.fromkeys(reply.citations)]
