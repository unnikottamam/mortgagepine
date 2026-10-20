"""Render a plain-text email body into a clean, modern HTML email.

Email-safe markup only: a centered card, inline styles, table-free simple blocks
that degrade gracefully. Adds an optional logo header, the body, and a footer
with the org's social links as brand-coloured monogram chips.
"""
from __future__ import annotations

import html as html_lib

# (attribute on Organization, label, monogram, brand colour)
_SOCIALS = [
    ("social_website", "Website", "↗", "#334155"),
    ("social_linkedin", "LinkedIn", "in", "#0A66C2"),
    ("social_facebook", "Facebook", "f", "#1877F2"),
    ("social_instagram", "Instagram", "IG", "#E4405F"),
    ("social_twitter", "X", "X", "#000000"),
]


def social_links(org) -> list[tuple[str, str, str, str]]:
    """(label, url, monogram, colour) for each social link the org has set."""
    out = []
    for attr, label, mono, color in _SOCIALS:
        url = (getattr(org, attr, None) or "").strip() if org else ""
        if url:
            out.append((label, url, mono, color))
    return out


def _paragraphs(body_text: str) -> str:
    blocks = [b for b in (body_text or "").split("\n\n") if b.strip()]
    return "".join(
        f'<p style="margin:0 0 16px;line-height:1.6;color:#0f172a;font-size:15px;">'
        f'{html_lib.escape(b).replace(chr(10), "<br>")}</p>'
        for b in blocks
    )


def _social_row(org) -> str:
    links = social_links(org)
    if not links:
        return ""
    chips = "".join(
        f'<a href="{html_lib.escape(url)}" style="display:inline-block;width:34px;height:34px;'
        f'line-height:34px;margin:0 4px;border-radius:9999px;background:{color};color:#ffffff;'
        f'font-family:Arial,sans-serif;font-size:12px;font-weight:700;text-align:center;'
        f'text-decoration:none;" title="{html_lib.escape(label)}">{html_lib.escape(mono)}</a>'
        for (label, url, mono, color) in links
    )
    return (
        '<div style="margin-top:8px;text-align:center;">' + chips + "</div>"
    )


def render_email_html(body_text: str, org, logo_url: str | None = None) -> str:
    """Full HTML document for an email whose plain-text (merge-rendered) body is
    `body_text`. `org` supplies the name + social links; `logo_url` (absolute) is
    shown in the header when present."""
    name = html_lib.escape(org.name if org else "")
    header = (
        f'<img src="{html_lib.escape(logo_url)}" alt="{name}" '
        'style="max-height:44px;max-width:220px;height:auto;display:inline-block;" />'
        if logo_url
        else f'<div style="font-size:18px;font-weight:700;color:#0f172a;">{name}</div>'
    )
    return (
        '<!doctype html><html><body style="margin:0;padding:0;background:#f1f5f9;">'
        '<div style="background:#f1f5f9;padding:24px 12px;">'
        '<div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:14px;'
        'overflow:hidden;border:1px solid #e2e8f0;'
        'font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;">'
        f'<div style="padding:24px 28px 8px;text-align:center;">{header}</div>'
        f'<div style="padding:12px 28px 24px;">{_paragraphs(body_text)}</div>'
        '<div style="border-top:1px solid #eef2f7;padding:18px 28px 24px;text-align:center;">'
        f'{_social_row(org)}'
        f'<div style="margin-top:12px;color:#94a3b8;font-size:12px;'
        f'font-family:Arial,sans-serif;">Sent by {name}</div>'
        '</div></div></div></body></html>'
    )
