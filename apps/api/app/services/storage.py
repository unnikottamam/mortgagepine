"""Document storage. Local filesystem for dev; swap for Cloudflare R2 in prod
(PLAN.md §5.1 / §7.1 — encrypt at rest, signed URLs, Canadian region)."""

from __future__ import annotations

from pathlib import Path
from uuid import uuid4

from app.core.config import settings


def _root() -> Path:
    root = Path(settings.documents_dir)
    root.mkdir(parents=True, exist_ok=True)
    return root


def save_file(organization_id: str, filename: str, data: bytes) -> str:
    """Store bytes, return an opaque storage key."""
    safe = Path(filename).name  # strip any path components
    key = f"{organization_id}/{uuid4().hex}-{safe}"
    path = _root() / key
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)
    return key


def read_file(storage_key: str) -> bytes:
    return (_root() / storage_key).read_bytes()
