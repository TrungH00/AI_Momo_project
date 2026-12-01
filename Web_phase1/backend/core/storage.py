import hashlib
import io
import logging
from collections.abc import Iterator
from dataclasses import dataclass
from pathlib import Path
from typing import BinaryIO

from botocore.config import Config
from botocore.exceptions import BotoCoreError, ClientError
from fastapi import HTTPException, UploadFile
from PIL import Image

from backend.core.settings import Settings
from backend.models.records import Attachment, record_id


MAX_IMAGE_BYTES = 5 * 1024 * 1024
MAX_IMAGES = 5
IMAGE_TYPES = {"JPEG": "image/jpeg", "PNG": "image/png", "WEBP": "image/webp"}
logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class ImageUpload:
    attachment: Attachment
    content: bytes


def read_images(files: list[UploadFile]) -> list[ImageUpload]:
    if len(files) > MAX_IMAGES:
        raise HTTPException(422, detail=f"Send up to {MAX_IMAGES} images per request.")
    uploads = {}
    for file in files:
        content = file.file.read(MAX_IMAGE_BYTES + 1)
        if len(content) > MAX_IMAGE_BYTES:
            raise HTTPException(413, detail="Image exceeds 5 MiB.")
        try:
            with Image.open(io.BytesIO(content), formats=tuple(IMAGE_TYPES)) as image:
                if image.width * image.height > 25_000_000:
                    raise HTTPException(413, detail="Image exceeds 25 megapixels.")
                media_type = IMAGE_TYPES[image.format]
                image.verify()
            with Image.open(io.BytesIO(content), formats=tuple(IMAGE_TYPES)) as image:
                image.load()
        except Image.DecompressionBombError as exc:
            raise HTTPException(413, detail="Image exceeds 25 megapixels.") from exc
        except (OSError, SyntaxError, ValueError) as exc:
            raise HTTPException(415, detail="Expected a valid JPEG, PNG, or WebP image.") from exc
        digest = hashlib.sha256(content).hexdigest()
        uploads[digest] = ImageUpload(Attachment(record_id(), media_type, len(content), digest), content)
    return list(uploads.values())


class LocalStorage:
    def __init__(self, directory: Path) -> None:
        self.directory = directory
        directory.mkdir(parents=True, exist_ok=True)

    def put(self, item: ImageUpload) -> None:
        with (self.directory / item.attachment.id).open("xb") as target:
            target.write(item.content)

    def open(self, attachment_id: str) -> BinaryIO:
        return (self.directory / attachment_id).open("rb")

    def delete(self, attachment_id: str) -> None:
        (self.directory / attachment_id).unlink(missing_ok=True)


class S3Storage:
    def __init__(self, settings: Settings, client=None) -> None:
        if client is None:
            import boto3

            client = boto3.client(
                "s3",
                endpoint_url=settings.s3_endpoint_url,
                config=Config(connect_timeout=5, read_timeout=15, retries={"max_attempts": 2}),
            )
        self.client = client
        self.bucket = settings.s3_bucket
        self.prefix = settings.s3_prefix.strip("/")

    def key(self, attachment_id: str) -> str:
        return f"{self.prefix}/{attachment_id}" if self.prefix else attachment_id

    def put(self, item: ImageUpload) -> None:
        self.client.put_object(
            Bucket=self.bucket,
            Key=self.key(item.attachment.id),
            Body=item.content,
            ContentType=item.attachment.media_type,
        )

    def open(self, attachment_id: str) -> BinaryIO:
        return self.client.get_object(Bucket=self.bucket, Key=self.key(attachment_id))["Body"]

    def delete(self, attachment_id: str) -> None:
        self.client.delete_object(Bucket=self.bucket, Key=self.key(attachment_id))


Storage = LocalStorage | S3Storage
STORAGE_ERRORS = (OSError, BotoCoreError, ClientError)


def discard(storage: Storage, items: list[ImageUpload]) -> None:
    for item in items:
        try:
            storage.delete(item.attachment.id)
        except STORAGE_ERRORS:
            logger.error("Unable to remove uncommitted evidence object %s", item.attachment.id)


def store(storage: Storage, items: list[ImageUpload]) -> None:
    attempted = []
    try:
        for item in items:
            attempted.append(item)
            storage.put(item)
    except STORAGE_ERRORS as exc:
        discard(storage, attempted)
        raise HTTPException(503, detail="Evidence storage is temporarily unavailable.") from exc


def stream_evidence(storage: Storage, attachment_id: str) -> Iterator[bytes]:
    try:
        body = storage.open(attachment_id)
    except STORAGE_ERRORS as exc:
        raise HTTPException(503, detail="Evidence storage is temporarily unavailable.") from exc

    def chunks() -> Iterator[bytes]:
        with body:
            while chunk := body.read(64 * 1024):
                yield chunk

    return chunks()
