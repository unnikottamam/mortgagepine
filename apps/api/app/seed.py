"""Reset the demo tenant and seed fresh data.

Run: `uv run python -m app.seed`  (DB must be migrated: `alembic upgrade head`).

This WIPES all records and rebuilds a single demo org ("Acme Mortgage") with the
owner account owner@acme.test / password123. Every seeded row is stamped with
created_by / updated_by = the owner, via the audit contextvar + before_flush
listener (same path requests use).
"""
from __future__ import annotations

from datetime import UTC, date, datetime, timedelta

from app.db.base import SessionLocal, set_session_actor
from app.models import (
    Activity,
    ActivityType,
    ApplicantRole,
    AuditLog,
    AvailabilityBlock,
    BlogPost,
    ChecklistItem,
    Contact,
    Deal,
    DealApplicant,
    DealStage,
    Document,
    EmailTemplate,
    LandingPage,
    Lead,
    LeadApplicant,
    LeadStatus,
    Lender,
    Meeting,
    MeetingAttendee,
    Organization,
    OrgOption,
    OutboxEvent,
    Role,
    Sequence,
    SequenceEnrollment,
    SequenceStep,
    SequenceTrigger,
    SiteAsset,
    SiteBlock,
    SitePage,
    Task,
    User,
)
from app.services import lenders as lenders_service
from app.services import org_options, site_provision, site_templates

# Delete order: children before parents (FK-safe).
_WIPE_ORDER = [
    SequenceEnrollment, SequenceStep, Sequence, EmailTemplate,
    ChecklistItem, Document, MeetingAttendee, Meeting, Activity,
    DealApplicant, Deal, LeadApplicant, Lead, Task, AvailabilityBlock,
    SitePage, SiteAsset, SiteBlock, BlogPost, OutboxEvent, Lender, OrgOption, AuditLog, Contact, LandingPage, User, Organization,
]


def _next_weekday(base: date, weekday: int, weeks: int = 0) -> date:
    """The next date on `weekday` (0=Mon) at least `weeks` weeks out."""
    d = base + timedelta(days=(weekday - base.weekday()) % 7 + 7 * weeks)
    return d


def main() -> None:
    db = SessionLocal()
    try:
        # 1) Wipe everything.
        for model in _WIPE_ORDER:
            db.query(model).delete()
        db.commit()

        # 2) Org + owner (the account we keep). created_by left NULL = system/signup.
        org = Organization(
            id="dev-org", name="Acme Mortgage", slug="acme",
            email_signature="Warm regards,\n{{agent}}\n{{broker}}",
            social_website="https://acmemortgage.ca",
            social_linkedin="https://linkedin.com/company/acme-mortgage",
            social_facebook="https://facebook.com/acmemortgage",
            social_instagram="https://instagram.com/acmemortgage",
            legal_name="Acme Mortgage Inc.",
            license_number="M12345678",
            province="ON",
            allow_agent_branding=True,
        )
        db.add(org)
        db.flush()
        owner = User(
            id="dev-user", email="owner@acme.test", name="Demo Owner",
            password_hash=_pw(), role=Role.OWNER, organization_id="dev-org",
        )
        agent = User(
            id="dev-agent", email="agent@acme.test", name="Dana Agent",
            password_hash=_pw(), role=Role.AGENT, organization_id="dev-org",
        )
        db.add_all([owner, agent])
        db.flush()

        # 2b) Platform operator (MortgagePine staff) — its own org so it never
        # appears in a brokerage's team list. Cross-tenant powers come from the
        # is_platform_admin flag, not from org membership.
        platform_org = Organization(
            id="platform-org", name="MortgagePine", slug="platform",
            legal_name="MortgagePine Technologies Inc.",
        )
        db.add(platform_org)
        db.flush()
        db.add(User(
            id="platform-user", email="super@mortgagepine.test", name="Platform Operator",
            password_hash=_pw(), role=Role.OWNER, organization_id="platform-org",
            is_platform_admin=True,
        ))
        db.flush()

        # 3) From here on, stamp created_by / updated_by = owner (as a real request would).
        set_session_actor(db, owner.id)

        now = datetime.now(UTC)
        today = now.date()

        # --- Contacts ---
        jordan = Contact(id="dev-contact", first_name="Jordan", last_name="Rivera",
                         email="jordan@example.com", phone="4165550101",
                         address="120 King St W, Toronto, ON", organization_id="dev-org",
                         owner_id=owner.id)
        taylor = Contact(id="dev-contact-co", first_name="Taylor", last_name="Rivera",
                         email="taylor@example.com", phone="4165550102",
                         address="120 King St W, Toronto, ON", organization_id="dev-org",
                         owner_id=owner.id)
        db.add_all([jordan, taylor])
        db.flush()

        # Primary deal with TWO applicants (multi-applicant demo), full financials.
        dev_deal = Deal(
            id="dev-deal", organization_id="dev-org", contact_id=jordan.id,
            owner_id=jordan.owner_id, segment="residential_purchase_insured",
            stage=DealStage.PRE_APPROVAL, loan_amount=620_000, interest_rate=0.0479,
            product="5yr Fixed · 25yr amortization", lender="RBC",
            closing_date=now + timedelta(days=45),
            # Renews within the nudge window so the demo fires.
            renewal_date=(now + timedelta(days=90)).date(),
        )
        db.add(dev_deal)
        db.flush()
        db.add_all([
            DealApplicant(organization_id="dev-org", deal_id=dev_deal.id,
                          contact_id=jordan.id, role=ApplicantRole.PRIMARY, order=0),
            DealApplicant(organization_id="dev-org", deal_id=dev_deal.id,
                          contact_id=taylor.id, role=ApplicantRole.CO_BORROWER, order=1),
        ])

        # A spread of single-applicant deals so the pipeline board is populated.
        spread = [
            ("Morgan Lee", DealStage.INQUIRY, 540_000, "5yr Variable · 30yr amortization", "Scotiabank", None, "residential_purchase_conventional"),
            ("Priya Shah", DealStage.APPLICATION, 375_000, "3yr Fixed · 25yr amortization", "TD", 0.015, "residential_refinance"),
            ("Chen Wu", DealStage.UNDERWRITING, 610_000, "5yr Fixed · 30yr amortization", "BMO", None, "residential_rental"),
            ("Alex Kim", DealStage.CLEAR_TO_CLOSE, 285_000, "5yr Fixed · high-ratio insured", "CIBC", None, "residential_purchase_insured"),
            ("Dana Flores", DealStage.FUNDED, 499_000, "Commercial · multi-residential", "RBC", None, "commercial_multi_residential"),
        ]
        for i, (full, stage, amount, product, lender, comm, segment) in enumerate(spread):
            first, _, last = full.partition(" ")
            c = Contact(id=f"dev-contact-{i}", first_name=first, last_name=last or None,
                        email=f"{first.lower()}@example.com", phone=f"41655510{i}0",
                        organization_id="dev-org", owner_id=(owner.id if i % 2 == 0 else agent.id))
            db.add(c)
            db.flush()
            d = Deal(id=f"dev-deal-{i}", organization_id="dev-org", contact_id=c.id,
                     owner_id=c.owner_id, segment=segment,
                     stage=stage, loan_amount=amount, product=product, lender=lender,
                     interest_rate=0.0499, commission_rate=comm,
                     closing_date=(now + timedelta(days=20 + i * 5) if stage == DealStage.FUNDED else None))
            db.add(d)
            db.flush()
            db.add(DealApplicant(organization_id="dev-org", deal_id=d.id, contact_id=c.id,
                                 role=ApplicantRole.PRIMARY, order=0))

        # --- Leads: owned (owner + agent), multi-applicant, and one unassigned ---
        db.add(Lead(organization_id="dev-org", name="Sam Taylor", email="sam@example.com",
                    phone="4165550199", source="website", status=LeadStatus.NEW,
                    assignee_id=owner.id))
        db.add(Lead(organization_id="dev-org", name="Robin Patel", email="robin@example.com",
                    source="estimator", status=LeadStatus.CONTACTED, assignee_id=agent.id))
        # Unowned lead → only super admins see it until assigned.
        db.add(Lead(organization_id="dev-org", name="Unassigned Walk-in", source="referral",
                    status=LeadStatus.NEW, assignee_id=None))
        # A lead applying with co-applicants.
        group_lead = Lead(organization_id="dev-org", name="Jamie Fortin", email="jamie@example.com",
                          phone="5145550123", source="website", status=LeadStatus.NEW,
                          assignee_id=owner.id)
        db.add(group_lead)
        db.flush()
        db.add_all([
            LeadApplicant(organization_id="dev-org", lead_id=group_lead.id, name="Camille Fortin",
                          email="camille@example.com", phone="5145550124", order=1),
            LeadApplicant(organization_id="dev-org", lead_id=group_lead.id, name="René Fortin",
                          phone="5145550125", order=2),
        ])

        # --- Availability: a whole day off + a blocked timeslot, next month ---
        db.add(AvailabilityBlock(organization_id="dev-org", day=_next_weekday(today, 0, 1),
                                 note="Conference"))  # whole Monday next week
        db.add(AvailabilityBlock(organization_id="dev-org", day=_next_weekday(today, 2),
                                 start_minute=9 * 60, end_minute=10 * 60, note="Team standup"))

        # --- Tasks (one due soon, one overdue) ---
        db.add(Task(organization_id="dev-org", contact_id=jordan.id, assignee_id=owner.id,
                    title="Follow up with Jordan about rate lock",
                    due_at=now + timedelta(days=1)))
        db.add(Task(organization_id="dev-org", contact_id=jordan.id, assignee_id=owner.id,
                    title="Collect pay stubs and T4", due_at=now - timedelta(days=1)))

        # --- Activity timeline ---
        db.add_all([
            Activity(organization_id="dev-org", contact_id=jordan.id, type=ActivityType.CALL,
                     body="Intro call — looking to pre-approve for a $775k purchase in Toronto."),
            Activity(organization_id="dev-org", contact_id=jordan.id, type=ActivityType.NOTE,
                     body="Applying jointly with Taylor; combined household income."),
        ])

        # --- Public-site content blocks (reorderable sections) ---
        db.add_all([
            SiteBlock(organization_id="dev-org", kind="stats", position=0, data={
                "eyebrow": "Track record",
                "heading": "By the numbers",
                "items": [
                    {"value": "$500M+", "label": "funded"},
                    {"value": "1,200+", "label": "families helped"},
                    {"value": "4.9★", "label": "average rating"},
                ],
            }),
            SiteBlock(organization_id="dev-org", kind="services", position=1, data={
                "eyebrow": "What we do",
                "heading": "How I can help",
                "items": [
                    {"title": "Purchase", "body": "First home or your next — pre-approval to close."},
                    {"title": "Refinance", "body": "Lower your rate or access your home's equity."},
                    {"title": "Renewal", "body": "Don't just sign the renewal letter — let's shop it."},
                ],
            }),
            SiteBlock(organization_id="dev-org", kind="steps", position=1, data={
                "eyebrow": "Simple process",
                "heading": "How it works",
                "items": [
                    {"title": "Apply online", "body": "A few minutes — no impact on your credit."},
                    {"title": "Get matched", "body": "We shop multiple lenders for your best rate."},
                    {"title": "Close with confidence", "body": "We guide you to the keys."},
                ],
            }),
            SiteBlock(organization_id="dev-org", kind="testimonials", position=2, data={
                "heading": "What clients say",
                "items": [
                    {"quote": "Made our first purchase painless.", "author": "Jordan & Taylor R."},
                    {"quote": "Saved us thousands at renewal.", "author": "Morgan L."},
                ],
            }),
            SiteBlock(organization_id="dev-org", kind="faq", position=3, data={
                "heading": "Common questions",
                "items": [
                    {"q": "How much do I need for a down payment?",
                     "a": "As little as 5% on the first $500k — try the calculators above."},
                    {"q": "Does a pre-approval cost anything?", "a": "No — and it won't affect your credit here."},
                ],
            }),
        ])

        # --- An individual agent site (Dana) ---
        agent.site_slug = "dana-agent"
        agent.custom_domain = "danamortgage.test"  # demo agent own-domain
        agent.title = agent.title or "Mortgage Agent"
        agent.site_headline = "Mortgages made simple, with Dana"
        agent.site_about = "I help first-time buyers and busy families find the right mortgage — and actually enjoy the process."
        db.add_all([
            SiteBlock(organization_id="dev-org", user_id=agent.id, kind="services", position=1, data={
                "heading": "What I do",
                "items": [
                    {"title": "First-time buyers", "body": "Step-by-step from pre-approval to keys."},
                    {"title": "Renewals & switches", "body": "I shop your renewal so you don't overpay."},
                ],
            }),
            SiteBlock(organization_id="dev-org", user_id=agent.id, kind="cta", position=2, data={
                "heading": "Let's talk", "body": "Book a free 15-minute call.", "button_label": "Get in touch",
            }),
        ])

        # --- Visual-builder pages (full modern multi-page starter sites) ---
        site_provision.ensure_pages(
            db, "dev-org", None, site_templates.brokerage_pages("Acme Mortgage"))
        site_provision.ensure_pages(
            db, "dev-org", agent.id, site_templates.agent_pages("Dana Agent", "Mortgage Agent"))
        lenders_service.ensure_defaults(db, "dev-org")
        org_options.ensure_defaults(db, "dev-org")

        # --- A published blog post ---
        db.add(BlogPost(
            organization_id="dev-org", title="5 things to know before your first mortgage",
            slug="first-mortgage-tips",
            excerpt="A quick primer on down payments, the stress test, and getting pre-approved.",
            body=(
                "Buying your first home is exciting — and a little overwhelming. Here are five "
                "things worth knowing before you start.\n\n"
                "1. Your down payment can be as little as 5% on the first $500,000.\n"
                "2. Lenders qualify you at a stress-tested rate, not your contract rate.\n"
                "3. A pre-approval is free and doesn't affect your credit here.\n"
                "4. Budget for closing costs — land transfer tax, legal, and more.\n"
                "5. Talk to a broker early; we shop multiple lenders for you."
            ),
            published=True, published_at=now,
        ))

        # --- A second post designed with the visual builder (blocks) ---
        db.add(BlogPost(
            organization_id="dev-org", title="How the mortgage stress test works",
            slug="stress-test-explained",
            excerpt="What the stress test is, why it exists, and how to plan for it.",
            body="",
            data={
                "root": {},
                "content": [
                    {"type": "Text", "props": {"id": "b1", "eyebrow": "Mortgage basics",
                        "heading": "The stress test, explained",
                        "body": "Lenders qualify you at a higher 'stress-tested' rate so you can "
                                "still afford your home if rates rise. Here's what that means for you."}},
                    {"type": "Columns", "props": {"id": "b2", "heading": "The essentials", "cols": "3",
                        "tone": "muted",
                        "columns": [
                            {"heading": "The rate", "body": "You qualify at the greater of 5.25% or your rate + 2%."},
                            {"heading": "The impact", "body": "It lowers the maximum you can borrow — plan early."},
                            {"heading": "The fix", "body": "A larger down payment or co-applicant can help."},
                        ]}},
                    {"type": "CTA", "props": {"id": "b3", "heading": "Want your real numbers?",
                        "body": "We'll run your stress-tested budget in minutes.",
                        "buttonLabel": "Get pre-approved", "buttonHref": "/p/contact"}},
                ],
            },
            published=True, published_at=now,
        ))

        # --- An upcoming appointment ---
        start = now + timedelta(days=2)
        db.add(Meeting(organization_id="dev-org", contact_id=jordan.id, owner_id=owner.id,
                       title="Pre-approval review", start_at=start,
                       end_at=start + timedelta(minutes=30), location="Phone"))

        # --- Email templates + a stage-triggered sequence ---
        db.add_all([
            EmailTemplate(
                id="tpl-welcome", organization_id="dev-org", name="Welcome / intro",
                subject="Welcome to {{broker}}, {{first_name}} 👋",
                body=(
                    "Hi {{first_name}},\n\n"
                    "Thanks for reaching out to {{broker}} — I'm {{agent}}, and I'll personally "
                    "guide you through your mortgage, from first questions to funding day.\n\n"
                    "Here's what happens next:\n"
                    "• A quick 15-minute call to understand your goals\n"
                    "• A clear picture of what you can afford and today's best rates\n"
                    "• A simple checklist of documents — no surprises\n\n"
                    "Just reply to this email or book a time that suits you, and we'll get "
                    "started.\n\n{{signature}}"
                ),
            ),
            EmailTemplate(id="tpl-docs", organization_id="dev-org",
                          name="Missing documents reminder",
                          subject="A few documents to move forward, {{first_name}}",
                          body="Hi {{first_name}},\n\nTo keep your application moving, could you "
                               "send your two most recent pay stubs and last year's T4?\n\n"
                               "You can simply reply with them attached.\n\n{{signature}}"),
        ])
        db.flush()
        seq = Sequence(id="seq-application", organization_id="dev-org",
                       name="New application follow-up", trigger=SequenceTrigger.DEAL_STAGE,
                       trigger_stage=DealStage.APPLICATION)
        db.add(seq)
        db.flush()
        db.add(EmailTemplate(id="tpl-sms-nudge", organization_id="dev-org",
                             name="SMS nudge",
                             subject="(SMS)",  # subject unused for SMS steps
                             body="Hi {{first_name}}, it's {{agent}} at {{broker}} — just checking "
                                  "in on your application. Reply here any time with questions!"))
        db.flush()
        db.add_all([
            SequenceStep(sequence_id=seq.id, step_order=0, delay_hours=0, template_id="tpl-welcome"),
            SequenceStep(sequence_id=seq.id, step_order=1, delay_hours=24,
                         channel="SMS", template_id="tpl-sms-nudge"),
            SequenceStep(sequence_id=seq.id, step_order=2, delay_hours=48, template_id="tpl-docs"),
        ])

        db.commit()
        print("Reset + seeded 'Acme Mortgage' — login owner@acme.test / password123 "
              "(plus agent@acme.test, and platform super@mortgagepine.test). "
              "All rows stamped created_by/updated_by = owner.")
    finally:
        db.close()


def _pw() -> str:
    from app.core.security import hash_password
    return hash_password("password123")  # demo only


if __name__ == "__main__":
    main()
