from pathlib import Path

from cryptography.fernet import Fernet

from app.core.config import settings
from app.services import storage


def test_local_roundtrip_and_no_signed_url(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "documents_dir", str(tmp_path))
    monkeypatch.setattr(settings, "documents_encryption_key", "")
    storage._fernet.cache_clear()

    key = storage.save_file("org-1", "paystub.pdf", b"hello world")
    assert key.startswith("org-1/")
    assert storage.read_file(key) == b"hello world"
    # local backend has no direct signed URL
    assert storage.signed_url(key, "paystub.pdf") is None


def test_encryption_at_rest(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "documents_dir", str(tmp_path))
    monkeypatch.setattr(settings, "documents_encryption_key", Fernet.generate_key().decode())
    storage._fernet.cache_clear()
    try:
        plaintext = b"sensitive T4 contents"
        key = storage.save_file("org-1", "t4.pdf", plaintext)

        on_disk = (Path(tmp_path) / key).read_bytes()
        assert on_disk != plaintext  # stored ciphertext, not the original
        assert storage.read_file(key) == plaintext  # decrypts on read
        # encrypted objects are never exposed via a direct URL
        assert storage.signed_url(key, "t4.pdf") is None
    finally:
        storage._fernet.cache_clear()
