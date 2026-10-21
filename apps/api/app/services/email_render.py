"""Render a plain-text email body into a clean, modern HTML email.

Email-safe markup only: a centered card, inline styles. Adds an optional logo
header, the body, and a footer with the person's photo, the brokerage name, and
the org's social links as round icon buttons.

Icons are INLINE SVG (self-contained — no external/CDN requests). They render in
the in-app preview and modern email clients; where a client strips SVG the
brand-coloured circle still shows. Brand glyph paths are vendored from Simple
Icons (LinkedIn uses the standard mark, which Simple Icons no longer ships).
"""
from __future__ import annotations

import html as html_lib
from types import SimpleNamespace


def resolve_brand(org, user, allow_agent_branding: bool):
    """Pick the effective branding for an email from `user` (the agent) and `org`
    (the brokerage). When the brokerage allows agent branding and the agent has
    set a value, the agent's wins; otherwise the brokerage's is used. The
    brokerage name + regulatory identity always come from the org.

    Returns (brand, signature_src, use_agent_photo): `brand` is passed to
    render_email_html in place of the org; `signature_src` is the signature
    template to render; `use_agent_photo` says whether to use the agent's photo.
    """
    allow = bool(allow_agent_branding and user is not None)

    def pick(attr: str):
        agent_val = getattr(user, attr, None) if allow else None
        return agent_val or getattr(org, attr, None)

    brand = SimpleNamespace(
        name=getattr(org, "name", None),
        legal_name=getattr(org, "legal_name", None),
        license_number=getattr(org, "license_number", None),
        province=getattr(org, "province", None),
        social_website=pick("social_website"),
        social_linkedin=pick("social_linkedin"),
        social_facebook=pick("social_facebook"),
        social_instagram=pick("social_instagram"),
        social_twitter=pick("social_twitter"),
    )
    signature_src = (
        user.signature if (allow and getattr(user, "signature", None))
        else getattr(org, "email_signature", None)
    )
    use_agent_photo = bool(allow and getattr(user, "photo_key", None))
    return brand, signature_src, use_agent_photo

# 24x24 single-path brand glyphs (filled). White fill is applied by the wrapper.
_PATHS = {
    "linkedin": (
        "M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 "
        "2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 "
        "4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 01-2.063-2.065 2.064 2.064 0 112.063 "
        "2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 "
        "23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0z"
    ),
    "facebook": (
        "M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 "
        ".955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036 26.805 "
        "26.805 0 0 0-.733-.009c-.707 0-1.259.096-1.675.309a1.686 1.686 0 0 0-.679.622c-.258.42"
        "-.374.995-.374 1.752v1.297h3.919l-.386 2.103-.287 1.564h-3.246v8.245C19.396 23.238 24 "
        "18.179 24 12.044c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.628 3.874 10.35 9.101 11.647Z"
    ),
    "instagram": (
        "M12 0C8.74 0 8.333.015 7.053.072 5.775.132 4.905.333 4.14.63c-.789.306-1.459.717-2.126 "
        "1.384S.935 3.35.63 4.14C.333 4.905.131 5.775.072 7.053.012 8.333 0 8.74 0 12s.015 3.667"
        ".072 4.947c.06 1.277.261 2.148.558 2.913.306.788.717 1.459 1.384 2.126.667.666 1.336 "
        "1.079 2.126 1.384.766.296 1.636.499 2.913.558C8.333 23.988 8.74 24 12 24s3.667-.015 "
        "4.947-.072c1.277-.06 2.148-.262 2.913-.558.788-.306 1.459-.718 2.126-1.384.666-.667 "
        "1.079-1.335 1.384-2.126.296-.765.499-1.636.558-2.913.06-1.28.072-1.687.072-4.947s-.015"
        "-3.667-.072-4.947c-.06-1.277-.262-2.149-.558-2.913-.306-.789-.718-1.459-1.384-2.126C21.319"
        "1.347 20.651.935 19.86.63c-.765-.297-1.636-.499-2.913-.558C15.667.012 15.26 0 12 0zm0 "
        "2.16c3.203 0 3.585.016 4.85.071 1.17.055 1.805.249 2.227.415.562.217.96.477 1.382.896.419"
        ".42.679.819.896 1.381.164.422.36 1.057.413 2.227.057 1.266.07 1.646.07 4.85s-.015 3.585"
        "-.074 4.85c-.061 1.17-.256 1.805-.421 2.227-.224.562-.479.96-.899 1.382-.419.419-.824.679"
        "-1.38.896-.42.164-1.065.36-2.235.413-1.274.057-1.649.07-4.859.07-3.211 0-3.586-.015-4.859"
        "-.074-1.171-.061-1.816-.256-2.236-.421-.569-.224-.96-.479-1.379-.899-.421-.419-.69-.824"
        "-.9-1.38-.165-.42-.359-1.065-.42-2.235-.045-1.26-.061-1.649-.061-4.844 0-3.196.016-3.586"
        ".061-4.861.061-1.17.255-1.814.42-2.234.21-.57.479-.96.9-1.381.419-.419.81-.689 1.379-.898"
        ".42-.166 1.051-.361 2.221-.421 1.275-.045 1.65-.06 4.859-.06l.045.03zm0 3.678c-3.405 0"
        "-6.162 2.76-6.162 6.162 0 3.405 2.76 6.162 6.162 6.162 3.405 0 6.162-2.76 6.162-6.162 0"
        "-3.405-2.76-6.162-6.162-6.162zM12 16c-2.21 0-4-1.79-4-4s1.79-4 4-4 4 1.79 4 4-1.79 4-4 4zm"
        "7.846-10.405c0 .795-.646 1.44-1.44 1.44-.795 0-1.44-.646-1.44-1.44 0-.794.646-1.439 "
        "1.44-1.439.793-.001 1.44.645 1.44 1.439z"
    ),
    "x": (
        "M14.234 10.162 22.977 0h-2.072l-7.591 8.824L7.251 0H.258l9.168 13.343L.258 24H2.33l8.016"
        "-9.318L16.749 24h6.993zm-2.837 3.299-.929-1.329L3.076 1.56h3.182l5.965 8.532.929 1.329 "
        "7.754 11.09h-3.182z"
    ),
}

def _glyph(key: str, size: int = 18) -> str:
    if key == "website":
        return (
            f'<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" '
            'viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2" '
            'stroke-linecap="round" stroke-linejoin="round" style="display:block;">'
            '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/>'
            '<path d="M12 3a15 15 0 0 1 0 18a15 15 0 0 1 0-18"/></svg>'
        )
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" '
        f'viewBox="0 0 24 24" fill="#ffffff" style="display:block;">'
        f'<path d="{_PATHS[key]}"/></svg>'
    )


# (attribute on Organization, label, glyph key, brand colour)
_SOCIALS = [
    ("social_website", "Website", "website", "#334155"),
    ("social_linkedin", "LinkedIn", "linkedin", "#0A66C2"),
    ("social_facebook", "Facebook", "facebook", "#1877F2"),
    ("social_instagram", "Instagram", "instagram", "#E4405F"),
    ("social_twitter", "X", "x", "#000000"),
]


_FONT = "-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,Helvetica,Arial,sans-serif"


def _paragraphs(body_text: str) -> str:
    blocks = [b for b in (body_text or "").split("\n\n") if b.strip()]
    return "".join(
        '<p style="margin:0 0 16px;line-height:1.65;color:#1e293b;font-size:15px;">'
        f'{html_lib.escape(b).replace(chr(10), "<br>")}</p>'
        for b in blocks
    )


def _display_url(u: str) -> str:
    return u.replace("https://", "").replace("http://", "").rstrip("/")


def _social_chips(org) -> str:
    """Left-aligned round social buttons (icons)."""
    chips = []
    for attr, label, key, color in _SOCIALS:
        url = (getattr(org, attr, None) or "").strip() if org else ""
        if not url:
            continue
        chips.append(
            f'<a href="{html_lib.escape(url)}" title="{html_lib.escape(label)}" '
            f'style="display:inline-block;padding:8px;line-height:0;margin:0 6px 0 0;'
            f'border-radius:9999px;background:{color};text-decoration:none;'
            f'vertical-align:middle;">{_glyph(key, 16)}</a>'
        )
    return "".join(chips)


def _signature_text_html(signature_text: str) -> str:
    """Typeset the signature: a muted sign-off line, a bold name, then brokerage/
    details in a lighter weight."""
    lines = [ln for ln in (signature_text or "").split("\n")]
    # drop leading/trailing blanks
    while lines and not lines[0].strip():
        lines.pop(0)
    while lines and not lines[-1].strip():
        lines.pop()
    out = []
    for i, ln in enumerate(lines):
        text = html_lib.escape(ln) if ln.strip() else "&nbsp;"
        if i == 0:
            out.append(
                f'<div style="font-size:13px;color:#64748b;margin-bottom:6px;">{text}</div>'
            )
        elif i == 1:
            out.append(
                f'<div style="font-size:16px;font-weight:700;color:#0f172a;'
                f'letter-spacing:-0.01em;">{text}</div>'
            )
        else:
            out.append(
                f'<div style="font-size:13.5px;color:#475569;line-height:1.5;">{text}</div>'
            )
    return "".join(out)


def _signature_block(org, signature_text: str, person_url: str | None) -> str:
    chips = _social_chips(org)
    website = (getattr(org, "social_website", None) or "").strip() if org else ""
    website_html = (
        f'<a href="{html_lib.escape(website)}" '
        f'style="color:#2563eb;font-size:13px;text-decoration:none;">'
        f'{html_lib.escape(_display_url(website))}</a>'
        if website
        else ""
    )
    social = ""
    if chips or website_html:
        parts = []
        if chips:
            parts.append(f'<div style="margin-bottom:6px;">{chips}</div>')
        if website_html:
            parts.append(f'<div>{website_html}</div>')
        social = f'<div style="margin-top:12px;">{"".join(parts)}</div>'

    text_col = f'<div>{_signature_text_html(signature_text)}{social}</div>'
    if person_url:
        avatar = (
            f'<img src="{html_lib.escape(person_url)}" alt="" width="60" height="60" '
            'style="width:60px;height:60px;border-radius:9999px;object-fit:cover;display:block;'
            'border:0;" />'
        )
        inner = (
            '<table cellpadding="0" cellspacing="0" border="0"><tr>'
            f'<td valign="top" style="padding-right:16px;">{avatar}</td>'
            f'<td valign="top">{text_col}</td>'
            '</tr></table>'
        )
    else:
        inner = text_col
    return (
        '<div style="border-top:1px solid #eef2f7;padding:22px 32px 26px;'
        f'font-family:{_FONT};">{inner}</div>'
    )


def _compliance(org) -> str:
    """A small regulatory footer: the authorized brokerage name + licence number
    (+ province). Canadian mortgage advertising must disclose these."""
    if org is None:
        return ""
    license_number = (getattr(org, "license_number", None) or "").strip()
    if not license_number:
        return ""
    name = (getattr(org, "legal_name", None) or getattr(org, "name", "") or "").strip()
    province = (getattr(org, "province", None) or "").strip()
    bits = [b for b in [name, f"Licence #{license_number}", province] if b]
    return (
        '<div style="padding:14px 32px 20px;text-align:center;color:#94a3b8;font-size:11px;'
        f'line-height:1.5;">{html_lib.escape(" · ".join(bits))}</div>'
    )


def render_email_html(
    body_text: str,
    org,
    logo_url: str | None = None,
    person_url: str | None = None,
    signature_text: str | None = None,
) -> str:
    """Full HTML document for an email. `body_text` is the merge-rendered message
    body. `signature_text` (merge-rendered) becomes a styled signature block with
    the person's photo and social links; omit it for no signature."""
    name = html_lib.escape(org.name if org else "")
    header = (
        f'<img src="{html_lib.escape(logo_url)}" alt="{name}" '
        'style="max-height:46px;max-width:220px;height:auto;display:inline-block;border:0;" />'
        if logo_url
        else f'<div style="font-size:20px;font-weight:700;letter-spacing:-0.01em;'
        f'color:#0f172a;">{name}</div>'
    )
    signature = (
        _signature_block(org, signature_text, person_url) if (signature_text or "").strip() else ""
    )
    return (
        '<!doctype html><html><body style="margin:0;padding:0;background:#f1f5f9;">'
        '<div style="background:#f1f5f9;padding:24px 12px;">'
        '<div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:16px;'
        f'overflow:hidden;border:1px solid #e2e8f0;font-family:{_FONT};">'
        f'<div style="padding:28px 32px 10px;text-align:center;">{header}</div>'
        f'<div style="padding:8px 32px 20px;">{_paragraphs(body_text)}</div>'
        f'{signature}'
        f'{_compliance(org)}'
        '</div></div></body></html>'
    )
