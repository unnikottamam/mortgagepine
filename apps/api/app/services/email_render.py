"""Render a plain-text email body into a clean, modern HTML email.

Email-safe markup only: a centered card, inline styles. Adds an optional logo
header, the body, and a footer with the person's photo, the brokerage name, and
the org's social links as round icon buttons (real brand glyphs).
"""
from __future__ import annotations

import html as html_lib
from urllib.parse import quote

# A white globe for the "website" link (inline data URI — no external dependency).
_GLOBE = (
    "data:image/svg+xml,"
    + quote(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" '
        'stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'
        '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/>'
        '<path d="M12 3a15 15 0 0 1 0 18a15 15 0 0 1 0-18"/></svg>'
    )
)


def _icon(slug: str) -> str:
    """White brand glyph as an image URL (Simple Icons CDN; globe is inline)."""
    if slug == "website":
        return _GLOBE
    return f"https://cdn.simpleicons.org/{slug}/ffffff"


# (attribute on Organization, label, icon slug, brand colour)
_SOCIALS = [
    ("social_website", "Website", "website", "#334155"),
    ("social_linkedin", "LinkedIn", "linkedin", "#0A66C2"),
    ("social_facebook", "Facebook", "facebook", "#1877F2"),
    ("social_instagram", "Instagram", "instagram", "#E4405F"),
    ("social_twitter", "X", "x", "#000000"),
]


def social_links(org) -> list[tuple[str, str, str, str]]:
    """(label, url, icon_url, colour) for each social link the org has set."""
    out = []
    for attr, label, slug, color in _SOCIALS:
        url = (getattr(org, attr, None) or "").strip() if org else ""
        if url:
            out.append((label, url, _icon(slug), color))
    return out


def _paragraphs(body_text: str) -> str:
    blocks = [b for b in (body_text or "").split("\n\n") if b.strip()]
    return "".join(
        '<p style="margin:0 0 16px;line-height:1.65;color:#1e293b;font-size:15px;">'
        f'{html_lib.escape(b).replace(chr(10), "<br>")}</p>'
        for b in blocks
    )


def _social_row(org) -> str:
    links = social_links(org)
    if not links:
        return ""
    chips = "".join(
        f'<a href="{html_lib.escape(url)}" title="{html_lib.escape(label)}" '
        f'style="display:inline-block;width:36px;height:36px;margin:0 4px;border-radius:9999px;'
        f'background:{color};text-decoration:none;">'
        f'<img src="{html_lib.escape(icon)}" alt="{html_lib.escape(label)}" width="18" height="18" '
        f'style="width:18px;height:18px;margin:9px;display:inline-block;border:0;" /></a>'
        for (label, url, icon, color) in links
    )
    return f'<div style="margin-top:14px;text-align:center;">{chips}</div>'


def render_email_html(
    body_text: str, org, logo_url: str | None = None, person_url: str | None = None
) -> str:
    """Full HTML document for an email whose plain-text (merge-rendered) body is
    `body_text`. `org` supplies the brokerage name + social links; `logo_url` and
    `person_url` (absolute) show the brand logo and the person's photo."""
    name = html_lib.escape(org.name if org else "")
    header = (
        f'<img src="{html_lib.escape(logo_url)}" alt="{name}" '
        'style="max-height:46px;max-width:220px;height:auto;display:inline-block;border:0;" />'
        if logo_url
        else f'<div style="font-size:20px;font-weight:700;letter-spacing:-0.01em;'
        f'color:#0f172a;">{name}</div>'
    )
    avatar = (
        f'<img src="{html_lib.escape(person_url)}" alt="" width="64" height="64" '
        'style="width:64px;height:64px;border-radius:9999px;object-fit:cover;display:inline-block;'
        'border:0;margin-bottom:8px;" />'
        if person_url
        else ""
    )
    return (
        '<!doctype html><html><body style="margin:0;padding:0;background:#f1f5f9;">'
        '<div style="background:#f1f5f9;padding:24px 12px;">'
        '<div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:16px;'
        'overflow:hidden;border:1px solid #e2e8f0;'
        'font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,Helvetica,Arial,sans-serif;">'
        f'<div style="padding:28px 32px 10px;text-align:center;">{header}</div>'
        f'<div style="padding:8px 32px 20px;">{_paragraphs(body_text)}</div>'
        '<div style="border-top:1px solid #eef2f7;padding:22px 32px 26px;text-align:center;">'
        f'{avatar}'
        f'<div style="font-size:15px;font-weight:700;color:#0f172a;">{name}</div>'
        f'{_social_row(org)}'
        '</div></div></div></body></html>'
    )
