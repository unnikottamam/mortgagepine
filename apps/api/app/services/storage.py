"""Document storage with two backends and optional encryption at rest.

- **local** (dev default): files under `settings.documents_dir`.
- **r2** (prod): Cloudflare R2 via its S3-compatible API (boto3), Canadian data
  stays in the chosen R2 jurisdiction — see PLAN.md §7.1.

`save_file` / `read_file` work the same regardless of backend. `signed_url`
returns a short-lived direct-download URL when the backend supports it and
app-layer encryption is OFF; otherwise it returns None and the caller should
stream the bytes through the API (which decrypts on the way out).

Encryption: when `DOCUMENTS_ENCRYPTION_KEY` (a base64 Fernet key) is set, bytes
are encrypted before they are written and decrypted on read — defense in depth
on top of R2's own at-rest encryption. Encrypted objects can't be handed out via
a direct signed URL (the client would get ciphertext), so downloads are proxied.
"""

from __future__ import annotations

import functools
from pathlib import Path
from uuid import uuid4

from app.core.config import settings

# --- encryption ------------------------------------------------------------

@functools.lru_cache(maxsize=1)
def _fernet():
    if not settings.documents_encrypted:
        return None
    from cryptography.fernet import Fernet

    return Fernet(settings.documents_encryption_key.encode())


def _encrypt(data: bytes) -> bytes:
    f = _fernet()
    return f.encrypt(data) if f else data


def _decrypt(data: bytes) -> bytes:
    f = _fernet()
    return f.decrypt(data) if f else data


# --- R2 (S3-compatible) client ---------------------------------------------

@functools.lru_cache(maxsize=1)
def _s3():
    import boto3
    from botocore.config import Config

    endpoint = settings.r2_endpoint or f"https://{settings.r2_account_id}.r2.cloudflarestorage.com"
    return boto3.client(
        "s3",
        endpoint_url=endpoint,
        aws_access_key_id=settings.r2_access_key_id,
        aws_secret_access_key=settings.r2_secret_access_key,
        region_name="auto",
        config=Config(signature_version="s3v4"),
    )


# --- local backend ---------------------------------------------------------

def _root() -> Path:
    root = Path(settings.documents_dir)
    root.mkdir(parents=True, exist_ok=True)
    return root


def _make_key(organization_id: str, filename: str) -> str:
    safe = Path(filename).name  # strip any path components
    return f"{organization_id}/{uuid4().hex}-{safe}"


# --- public API ------------------------------------------------------------

def save_file(organization_id: str, filename: str, data: bytes) -> str:
    """Store bytes (encrypting first if configured); return an opaque storage key."""
    key = _make_key(organization_id, filename)
    blob = _encrypt(data)
    if settings.storage_backend == "r2":
        _s3().put_object(Bucket=settings.r2_bucket, Key=key, Body=blob)
    else:
        path = _root() / key
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(blob)
    return key


def read_file(storage_key: str) -> bytes:
    """Fetch and decrypt the stored bytes."""
    if settings.storage_backend == "r2":
        obj = _s3().get_object(Bucket=settings.r2_bucket, Key=storage_key)
        blob = obj["Body"].read()
    else:
        blob = (_root() / storage_key).read_bytes()
    return _decrypt(blob)


def signed_url(storage_key: str, filename: str | None = None) -> str | None:
    """A short-lived direct-download URL, or None if the caller must stream.

    Only available for the R2 backend with app-layer encryption OFF (otherwise a
    direct download would return ciphertext)."""
    if settings.storage_backend != "r2" or settings.documents_encrypted:
        return None
    params = {"Bucket": settings.r2_bucket, "Key": storage_key}
    if filename:
        params["ResponseContentDisposition"] = f'attachment; filename="{Path(filename).name}"'
    return _s3().generate_presigned_url(
        "get_object", Params=params, ExpiresIn=settings.r2_signed_url_ttl
    )


def delete_file(storage_key: str) -> None:
    """Best-effort removal (used when a document is deleted)."""
    try:
        if settings.storage_backend == "r2":
            _s3().delete_object(Bucket=settings.r2_bucket, Key=storage_key)
        else:
            (_root() / storage_key).unlink(missing_ok=True)
    except Exception:  # noqa: BLE001, S110 - deletion is best-effort
        pass
