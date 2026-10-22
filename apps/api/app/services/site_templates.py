"""Default, modern starter templates for the visual site builder (Puck docs).

Every brokerage and agent site starts from one of these so there's never an
empty/unstyled page. Component `type`s and prop names MUST match the web Puck
config (apps/web/src/lib/puck/config.tsx). Copy is personalized with the owner's
name; brokers then customize it in the builder.
"""

from __future__ import annotations


def _item(kind: str, bid: str, props: dict) -> dict:
    return {"type": kind, "props": {"id": bid, **props}}


def brokerage_template(name: str) -> dict:
    """A full landing page for a brokerage."""
    name = name or "our brokerage"
    return {
        "root": {},
        "content": [
            _item("Hero", "hero", {
                "eyebrow": "Licensed mortgage brokerage",
                "heading": f"{name} — mortgages made simple",
                "subheading": "Independent advice, dozens of lenders, and a team that actually picks up the phone.",
                "buttonLabel": "Get pre-approved",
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
            }),
        ],
    }


def agent_template(name: str, title: str | None = None) -> dict:
    """A personal landing page for an individual agent."""
    name = name or "your agent"
    return {
        "root": {},
        "content": [
            _item("Hero", "hero", {
                "eyebrow": title or "Mortgage agent",
                "heading": f"Mortgages made simple, with {name}",
                "subheading": "Personal guidance from first conversation to closing day.",
                "buttonLabel": "Get in touch",
            }),
            _item("Services", "services", {
                "eyebrow": "How I help",
                "heading": "What I do",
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
            }),
        ],
    }
