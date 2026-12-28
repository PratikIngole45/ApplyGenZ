import hashlib
import uuid
from pathlib import Path
from typing import Tuple

from app.core.config import settings

MAX_RESUME_BYTES = 10 * 1024 * 1024  # 10 MB


def validate_resume_bytes(filename: str, content: bytes) -> Tuple[str, str]:
    """Validate file extension, magic bytes, and size. Returns (file_type, sha256)."""
    if not content or len(content) > MAX_RESUME_BYTES:
        raise ValueError("Resume file must be between 1 byte and 10 MB")

    ext = Path(filename).suffix.lower()
    if ext == ".pdf":
        if not content.startswith(b"%PDF"):
            raise ValueError("Invalid PDF file signature")
        file_type = "pdf"
    elif ext == ".docx":
        if not content.startswith(b"PK\x03\x04"):
            raise ValueError("Invalid DOCX file signature")
        file_type = "docx"
    else:
        raise ValueError("Only PDF and DOCX files are supported")

    checksum = hashlib.sha256(content).hexdigest()
    return file_type, checksum


def save_resume_object(user_id: uuid.UUID, file_type: str, content: bytes) -> str:
    """Persist resume bytes to configured storage backend and return storage_key."""
    key = f"{user_id}/{uuid.uuid4()}.{file_type}"
    target = settings.storage_dir / key
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(content)
    return key


def _safe_storage_path(storage_key: str) -> Path:
    base = settings.storage_dir.resolve()
    target = (base / storage_key).resolve()
    if not target.is_relative_to(base):
        raise ValueError("Invalid storage path")
    return target


def read_resume_object(storage_key: str) -> bytes:
    target = _safe_storage_path(storage_key)
    if not target.exists():
        raise FileNotFoundError("Resume file not found in storage")
    return target.read_bytes()


def delete_resume_object(storage_key: str) -> None:
    target = _safe_storage_path(storage_key)
    if target.exists():
        target.unlink()
