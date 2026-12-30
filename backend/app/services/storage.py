import shutil
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from uuid import UUID, uuid4

import boto3
from botocore.exceptions import ClientError
from fastapi import HTTPException, UploadFile, status

from app.core.config import get_settings

ALLOWED_TYPES = {
    "application/pdf": ".pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
    "text/plain": ".txt",
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "image/gif": ".gif",
    "audio/mpeg": ".mp3",
    "audio/wav": ".wav",
    "audio/webm": ".webm",
    "audio/mp4": ".m4a",
    "audio/ogg": ".ogg",
    "audio/x-wav": ".wav",
}

FILE_UPLOADS_UNAVAILABLE = (
    "File uploads are not available on this deployment. Set STORAGE_BACKEND=s3 with S3 credentials to enable uploads."
)


def _s3():
    settings = get_settings()
    return boto3.client(
        "s3",
        endpoint_url=settings.s3_endpoint_url,
        aws_access_key_id=settings.s3_access_key,
        aws_secret_access_key=settings.s3_secret_key,
        region_name=settings.s3_region,
    )


def require_file_uploads() -> None:
    if not get_settings().file_uploads_enabled:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=FILE_UPLOADS_UNAVAILABLE)


def validate_upload(file: UploadFile, size: int) -> str:
    settings = get_settings()
    content_type = (file.content_type or "").split(";")[0].strip().lower()
    if content_type not in ALLOWED_TYPES:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Unsupported file type")
    if size <= 0:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Empty file")
    if size > settings.max_upload_bytes:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="File is too large")
    return content_type


def store_bytes(user_id: UUID, filename: str, data: bytes, content_type: str) -> str:
    settings = get_settings()
    suffix = ALLOWED_TYPES[content_type]
    key = f"{user_id}/{uuid4().hex}{suffix}"
    if settings.storage_backend == "s3":
        _s3().put_object(Bucket=settings.s3_bucket, Key=key, Body=data, ContentType=content_type)
        return key
    root = Path(settings.storage_dir)
    path = root / key
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)
    return key


def read_bytes(storage_key: str) -> bytes:
    settings = get_settings()
    if settings.storage_backend == "s3":
        obj = _s3().get_object(Bucket=settings.s3_bucket, Key=storage_key)
        return obj["Body"].read()
    path = Path(settings.storage_dir) / storage_key
    if not path.exists():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="File not found")
    return path.read_bytes()


def delete_bytes(storage_key: str) -> None:
    settings = get_settings()
    if settings.storage_backend == "s3":
        _s3().delete_object(Bucket=settings.s3_bucket, Key=storage_key)
        return
    path = Path(settings.storage_dir) / storage_key
    if path.exists():
        path.unlink()


def delete_user_files(user_id: UUID, storage_keys: list[str]) -> None:
    """Remove every file stored for one user, including files no document points at."""
    settings = get_settings()
    prefix = f"{user_id}/"
    if settings.storage_backend == "s3":
        client = _s3()
        keys = set(storage_keys)
        try:
            for page in client.get_paginator("list_objects_v2").paginate(Bucket=settings.s3_bucket, Prefix=prefix):
                keys.update(item["Key"] for item in page.get("Contents", []))
        except ClientError:
            pass  # Credentials may not allow listing; known files are still removed.
        with ThreadPoolExecutor(max_workers=8) as pool:
            list(pool.map(lambda key: client.delete_object(Bucket=settings.s3_bucket, Key=key), sorted(keys)))
        return
    for key in storage_keys:
        delete_bytes(key)
    folder = Path(settings.storage_dir) / str(user_id)
    if folder.is_dir():
        shutil.rmtree(folder)
