"""Server-side image optimization for uploads.

Raster uploads (PNG/JPEG/WebP/etc.) are auto-oriented, resized to fit a bounding
box, and re-encoded as WebP at a reduced quality — typically cutting a phone
photo from several MB to tens/hundreds of KB. Vector (SVG) and animated GIF pass
through untouched (can't meaningfully raster-optimize them here).

Tunable in one place: MAX_W / MAX_H / QUALITY.
"""

from __future__ import annotations

import io

from PIL import Image, ImageOps

MAX_W = 1440
MAX_H = 960
QUALITY = 82
_PASS_THROUGH = {"image/svg+xml", "image/gif"}


def optimize(data: bytes, content_type: str | None) -> tuple[bytes, str | None]:
    """Return (optimized_bytes, content_type). Falls back to the original on any
    error or for pass-through types, so an upload never fails on optimization."""
    if not data or (content_type or "") in _PASS_THROUGH:
        return data, content_type
    try:
        img = Image.open(io.BytesIO(data))
        img = ImageOps.exif_transpose(img)  # respect phone-photo rotation
        # Flatten alpha onto white only for formats without alpha; WebP keeps alpha.
        if img.mode not in ("RGB", "RGBA"):
            img = img.convert("RGBA" if "A" in img.mode else "RGB")
        img.thumbnail((MAX_W, MAX_H))  # fit within box, preserve aspect, no upscale
        out = io.BytesIO()
        img.save(out, format="WEBP", quality=QUALITY, method=6)
        return out.getvalue(), "image/webp"
    except Exception:  # noqa: BLE001 — never fail an upload on optimization
        return data, content_type
