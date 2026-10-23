"""Default, modern starter templates for the visual site builder (Puck docs).

Every brokerage and agent site starts from a full, multi-page set so there's
never an empty/unstyled site: Home + About + Services + Contact for a brokerage,
Home + About + Contact for an agent. Component `type`s and prop names MUST match
the web Puck config (apps/web/src/lib/puck/config.tsx). Copy is personalized with
the owner's name; brokers then customize it in the builder.

This module is intentionally PURE (no DB / model imports) so it can be imported
from Alembic migrations and the seed as well as the API.
"""

from __future__ import annotations


def _item(kind: str, bid: str, props: dict) -> dict:
    return {"type": kind, "props": {"id": bid, **props}}


def _doc(content: list[dict]) -> dict:
    return {"root": {}, "content": content}


# --------------------------------------------------------------------------- #
# Brokerage                                                                    #
# --------------------------------------------------------------------------- #
def brokerage_template(name: str) -> dict:
    """The brokerage home page (kept as a standalone doc for back-compat)."""
    name = name or "our brokerage"
    return _doc([
        _item("Hero", "hero", {
            "eyebrow": "Licensed mortgage brokerage",
            "heading": f"{name} — mortgages made simple",
            "subheading": "Independent advice, dozens of lenders, and a team that actually picks up the phone.",
            "buttonLabel": "Get pre-approved",
            "buttonHref": "/p/contact",
        }),
        _item("Stats", "stats", {
            "eyebrow": "Track record",
            "heading": "Why work with us",
            "stats": [
                {"value": "$500M+", "label": "funded"},
                {"value": "1,200+", "label": "families helped"},
                {"value": "4.9★", "label": "average rating"},
            ],
        }),
        _item("Services", "services", {
            "eyebrow": "What we do",
            "heading": "How we can help",
            "intro": "Whatever stage you're at, we'll find the sharpest option across our lender network.",
            "cards": [
                {"title": "Purchase", "body": "First home or your next — from pre-approval to closing."},
                {"title": "Refinance", "body": "Lower your rate or access your home's equity."},
                {"title": "Renewal", "body": "Don't just sign the renewal letter — we'll shop it."},
            ],
        }),
        _item("Steps", "steps", {
            "eyebrow": "Simple process",
            "heading": "How it works",
            "steps": [
                {"title": "Apply online", "body": "A few minutes — no impact on your credit."},
                {"title": "Get matched", "body": "We compare lenders for your best rate."},
                {"title": "Close with confidence", "body": "We guide you all the way to the keys."},
            ],
        }),
        _item("Testimonials", "testimonials", {
            "eyebrow": "Testimonials",
            "heading": "What clients say",
            "quotes": [
                {"quote": "Made our first purchase painless.", "author": "Jordan & Taylor R."},
                {"quote": "Saved us thousands at renewal.", "author": "Morgan L."},
            ],
        }),
        _item("FAQ", "faq", {
            "eyebrow": "Questions",
            "heading": "Common questions",
            "faqs": [
                {"q": "How much do I need for a down payment?",
                 "a": "As little as 5% on the first $500k — try the calculators on this page."},
                {"q": "Does a pre-approval cost anything?",
                 "a": "No — and it won't affect your credit here."},
            ],
        }),
        _item("CTA", "cta", {
            "heading": "Ready to get started?",
            "body": "Book a free 15-minute call and we'll map out your options.",
            "buttonLabel": "Book a call",
            "buttonHref": "/p/contact",
        }),
    ])


def _brokerage_about(name: str) -> dict:
    return _doc([
        _item("Hero", "about-hero", {
            "eyebrow": "About us",
            "heading": f"The team behind {name}",
            "subheading": "Independent, licensed, and on your side from the first conversation to funding.",
        }),
        _item("FeatureSplit", "about-story", {
            "eyebrow": "Our story",
            "heading": "Advice you can trust",
            "body": (
                "We're an independent brokerage, which means we work for you — not a single "
                "bank. We compare dozens of lenders to find the right fit for your life, your "
                "numbers and your goals, and we explain every option in plain language."
            ),
            "bullets": [
                {"text": "Access to dozens of lenders, not one bank's rate sheet"},
                {"text": "Clear, jargon-free guidance at every step"},
                {"text": "Licensed, regulated and accountable to you"},
            ],
            "buttonLabel": "Talk to us",
            "buttonHref": "/p/contact",
            "imageSide": "right",
        }),
        _item("Columns", "about-values", {
            "eyebrow": "What sets us apart",
            "heading": "Built around you",
            "tone": "accent",
            "cols": "3",
            "columns": [
                {"heading": "Independent", "body": "We answer to you, not a single lender."},
                {"heading": "Responsive", "body": "Real people who pick up the phone and follow through."},
                {"heading": "Transparent", "body": "Clear numbers and plain-language advice, always."},
            ],
        }),
        _item("Stats", "about-stats", {
            "eyebrow": "Track record",
            "heading": "By the numbers",
            "stats": [
                {"value": "$500M+", "label": "funded"},
                {"value": "1,200+", "label": "families helped"},
                {"value": "4.9★", "label": "average rating"},
            ],
        }),
        _item("Team", "about-team", {
            "eyebrow": "Our people",
            "heading": "Meet the team",
            "intro": "Real people who pick up the phone. Add your team members in the builder.",
            "members": [
                {"name": "Add your name", "role": "Principal Broker", "bio": "A short friendly bio goes here."},
            ],
        }),
        _item("CTA", "about-cta", {
            "heading": "Let's talk about your mortgage",
            "body": "Book a free 15-minute call — no pressure, just answers.",
            "buttonLabel": "Book a call",
            "buttonHref": "/p/contact",
        }),
    ])


def _brokerage_services(name: str) -> dict:
    return _doc([
        _item("Hero", "svc-hero", {
            "eyebrow": "Our services",
            "heading": "Mortgage solutions for every stage",
            "subheading": "From your first home to your next investment, we'll find the right lender and the sharpest rate.",
        }),
        _item("Services", "svc-cards", {
            "eyebrow": "What we do",
            "heading": "How we can help",
            "intro": "Pick the path that fits — or reach out and we'll point you the right way.",
            "cards": [
                {"title": "Purchase & pre-approval", "body": "Know your budget before you shop, then close with confidence."},
                {"title": "Refinance", "body": "Lower your rate or tap your home's equity for what matters."},
                {"title": "Renewal & switch", "body": "We shop your renewal across lenders so you never overpay."},
                {"title": "First-time buyers", "body": "Step-by-step guidance and every rebate and incentive you qualify for."},
                {"title": "Self-employed", "body": "Lenders who understand business income and real-world applications."},
                {"title": "Investment & rental", "body": "Financing structured for your next door or your growing portfolio."},
            ],
        }),
        _item("Steps", "svc-steps", {
            "eyebrow": "Simple process",
            "heading": "How it works",
            "steps": [
                {"title": "Apply online", "body": "A few minutes — no impact on your credit."},
                {"title": "Get matched", "body": "We compare lenders for your best rate."},
                {"title": "Close with confidence", "body": "We guide you all the way to the keys."},
            ],
        }),
        _item("FAQ", "svc-faq", {
            "eyebrow": "Questions",
            "heading": "Common questions",
            "faqs": [
                {"q": "Do you charge a fee?",
                 "a": "For most residential mortgages the lender pays us, so our advice is free to you."},
                {"q": "Which lenders do you work with?",
                 "a": "Dozens — major banks, credit unions and specialty lenders — so we can match your situation."},
            ],
        }),
        _item("Calculators", "svc-calc", {
            "eyebrow": "Free tools",
            "heading": "Crunch the numbers",
            "intro": "Estimate your payment, land transfer tax and first-time-buyer GST rebate.",
        }),
        _item("CTA", "svc-cta", {
            "heading": "Not sure where to start?",
            "body": "Tell us your goal and we'll map out the options.",
            "buttonLabel": "Get in touch",
            "buttonHref": "/p/contact",
        }),
    ])


def _brokerage_contact(name: str) -> dict:
    return _doc([
        _item("Hero", "ct-hero", {
            "eyebrow": "Contact",
            "heading": "Let's talk",
            "subheading": "Have a question or ready to get started? We'd love to hear from you.",
        }),
        _item("Contact", "ct-block", {
            "heading": "Get in touch",
            "body": "Call, email, or book a free 15-minute call — whatever's easiest.",
            "email": "", "phone": "",
        }),
        _item("FAQ", "ct-faq", {
            "eyebrow": "Before you call",
            "heading": "Quick answers",
            "faqs": [
                {"q": "What should I have ready?",
                 "a": "Nothing formal to start — just a sense of your goals. We'll tell you what's needed next."},
                {"q": "How fast can I get pre-approved?",
                 "a": "Often the same day once we have your details."},
            ],
        }),
        _item("CTA", "ct-cta", {
            "heading": "Ready when you are",
            "body": "Book a free call and we'll take it from there.",
            "buttonLabel": "Book a call",
        }),
    ])


def brokerage_pages(name: str) -> list[dict]:
    """Full starter site for a brokerage: home + about + services + contact."""
    name = name or "our brokerage"
    return [
        {"slug": "home", "title": None, "published": True, "data": brokerage_template(name)},
        {"slug": "about", "title": "About", "published": True, "data": _brokerage_about(name)},
        {"slug": "services", "title": "Services", "published": True, "data": _brokerage_services(name)},
        {"slug": "contact", "title": "Contact", "published": True, "data": _brokerage_contact(name)},
    ]


# --------------------------------------------------------------------------- #
# Individual agent                                                             #
# --------------------------------------------------------------------------- #
def agent_template(name: str, title: str | None = None) -> dict:
    """The agent home page (kept as a standalone doc for back-compat)."""
    name = name or "your agent"
    return _doc([
        _item("Hero", "hero", {
            "eyebrow": title or "Mortgage agent",
            "heading": f"Mortgages made simple, with {name}",
            "subheading": "Personal guidance from first conversation to closing day.",
            "buttonLabel": "Get in touch",
            "buttonHref": "contact",
        }),
        _item("Services", "services", {
            "eyebrow": "How I help",
            "heading": "What I do",
            "intro": "Personal, patient guidance — whatever stage you're at.",
            "cards": [
                {"title": "First-time buyers", "body": "Step-by-step from pre-approval to keys."},
                {"title": "Refinance", "body": "Put your home's equity to work."},
                {"title": "Renewals & switches", "body": "I shop your renewal so you don't overpay."},
            ],
        }),
        _item("Steps", "steps", {
            "eyebrow": "Easy process",
            "heading": "How it works",
            "steps": [
                {"title": "Say hello", "body": "Tell me what you're looking for."},
                {"title": "Get options", "body": "I compare lenders and explain the numbers."},
                {"title": "Close", "body": "I'm with you through to funding."},
            ],
        }),
        _item("CTA", "cta", {
            "heading": "Let's talk",
            "body": "Book a free 15-minute call — no pressure, just answers.",
            "buttonLabel": "Get in touch",
            "buttonHref": "contact",
        }),
    ])


def _agent_about(name: str, title: str | None) -> dict:
    return _doc([
        _item("Hero", "a-about-hero", {
            "eyebrow": "About me",
            "heading": f"Hi, I'm {name}",
            "subheading": title or "Your mortgage agent",
        }),
        _item("FeatureSplit", "a-about-story", {
            "eyebrow": "My approach",
            "heading": "Here to make it simple",
            "body": (
                "I believe a mortgage should feel clear, not stressful. I take the time to "
                "understand your goals, compare your options across lenders, and stay with you "
                "from the first conversation through to closing day."
            ),
            "bullets": [
                {"text": "Patient, plain-language guidance"},
                {"text": "Options compared across many lenders"},
                {"text": "One point of contact, start to finish"},
            ],
            "buttonLabel": "Get in touch",
            "buttonHref": "contact",
            "imageSide": "right",
        }),
        _item("Stats", "a-about-stats", {
            "eyebrow": "Why clients stay",
            "heading": "What you can expect",
            "stats": [
                {"value": "Fast", "label": "pre-approvals"},
                {"value": "Many", "label": "lenders compared"},
                {"value": "5★", "label": "client service"},
            ],
        }),
        _item("CTA", "a-about-cta", {
            "heading": "Let's talk",
            "body": "Book a free 15-minute call — no pressure, just answers.",
            "buttonLabel": "Get in touch",
            "buttonHref": "contact",
        }),
    ])


def _agent_contact(name: str) -> dict:
    return _doc([
        _item("Hero", "a-ct-hero", {
            "eyebrow": "Contact",
            "heading": "Let's connect",
            "subheading": f"Have a question? Reach out to {name} directly.",
        }),
        _item("Contact", "a-ct-block", {
            "heading": "Get in touch",
            "body": "Call, email, or book a quick call — whatever's easiest for you.",
            "email": "", "phone": "",
        }),
        _item("CTA", "a-ct-cta", {
            "heading": "Ready when you are",
            "body": "Book a free call and we'll take it from there.",
            "buttonLabel": "Get in touch",
        }),
    ])


def agent_pages(name: str, title: str | None = None) -> list[dict]:
    """Full starter site for an agent: home + about + contact."""
    name = name or "your agent"
    return [
        {"slug": "home", "title": None, "published": True, "data": agent_template(name, title)},
        {"slug": "about", "title": "About", "published": True, "data": _agent_about(name, title)},
        {"slug": "contact", "title": "Contact", "published": True, "data": _agent_contact(name)},
    ]
