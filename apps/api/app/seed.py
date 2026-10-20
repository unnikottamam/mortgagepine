"""Seed a demo tenant. Run: `uv run python -m app.seed` (DB must be migrated)."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

from app.core.security import hash_password
from app.db.base import SessionLocal
from app.models import (
    Contact,
    Deal,
    DealStage,
    EmailTemplate,
    Lead,
    Organization,
    Role,
    Sequence,
    SequenceStep,
    SequenceTrigger,
    Task,
    User,
)


def main() -> None:
    db = SessionLocal()
    try:
        if db.get(Organization, "dev-org"):
            print("Demo tenant already seeded.")
            return

        # Flush in dependency order (no ORM relationships declared, so the
        # unit-of-work can't infer parent-before-child ordering on its own).
        org = Organization(id="dev-org", name="Acme Mortgage", slug="acme")
        db.add(org)
        db.flush()
        db.add(
            User(
                id="dev-user",
                email="owner@acme.test",
                name="Demo Owner",
                password_hash=hash_password("password123"),  # demo only
                role=Role.OWNER,
                organization_id="dev-org",
            )
        )
        db.flush()
        db.add(
            Contact(
                id="dev-contact",
                first_name="Jordan",
                last_name="Rivera",
                email="jordan@example.com",
                organization_id="dev-org",
                owner_id="dev-user",
            )
        )
        db.flush()
        db.add(
            Deal(
                id="dev-deal",
                organization_id="dev-org",
                contact_id="dev-contact",
                stage=DealStage.PRE_APPROVAL,
                loan_amount=420000,
                product="5yr Fixed · 25yr amortization",
            )
        )

        # A spread of contacts + deals so the pipeline board shows populated columns.
        extra = [
            ("Morgan Lee", DealStage.INQUIRY, 540000, "5yr Variable · 30yr amortization"),
            ("Priya Shah", DealStage.APPLICATION, 375000, "3yr Fixed · 25yr amortization"),
            ("Chen Wu", DealStage.UNDERWRITING, 610000, "5yr Fixed · 30yr amortization"),
            ("Alex Kim", DealStage.CLEAR_TO_CLOSE, 285000, "5yr Fixed · high-ratio insured"),
            ("Dana Flores", DealStage.FUNDED, 499000, "5yr Fixed · 25yr amortization"),
        ]
        for i, (full, stage, amount, product) in enumerate(extra):
            first, _, last = full.partition(" ")
            cid = f"dev-contact-{i}"
            db.add(
                Contact(
                    id=cid,
                    first_name=first,
                    last_name=last or None,
                    organization_id="dev-org",
                    owner_id="dev-user",
                )
            )
            db.flush()
            db.add(
                Deal(
                    id=f"dev-deal-{i}",
                    organization_id="dev-org",
                    contact_id=cid,
                    stage=stage,
                    loan_amount=amount,
                    product=product,
                )
            )

        db.add(
            Lead(id="dev-lead", organization_id="dev-org", name="Sam Taylor", source="website")
        )
        db.add(
            Task(
                id="dev-task",
                organization_id="dev-org",
                contact_id="dev-contact",
                title="Follow up with Jordan about rate lock",
                due_at=datetime.now(UTC) + timedelta(days=1),
                assignee_id="dev-user",
            )
        )
        db.add(
            Task(
                id="dev-task-2",
                organization_id="dev-org",
                contact_id="dev-contact",
                title="Collect pay stubs and T4",
                due_at=datetime.now(UTC) - timedelta(days=1),  # overdue demo
                assignee_id="dev-user",
            )
        )
        db.add(
            EmailTemplate(
                id="tpl-welcome",
                organization_id="dev-org",
                name="Welcome / intro",
                subject="Welcome from {{broker}}",
                body="Hi {{first_name}},\n\nThanks for reaching out to {{broker}}. "
                "I'm {{agent}} and I'll be helping with your mortgage. "
                "When's a good time for a quick call?\n\n{{agent}}",
            )
        )
        db.add(
            EmailTemplate(
                id="tpl-docs",
                organization_id="dev-org",
                name="Missing documents reminder",
                subject="A few documents to move forward",
                body="Hi {{first_name}},\n\nTo keep your application moving, could you send "
                "your two most recent pay stubs and last year's T4? "
                "You can reply to this email.\n\nThanks,\n{{agent}}",
            )
        )
        db.flush()  # templates must exist before sequence steps reference them

        seq = Sequence(
            id="seq-application",
            organization_id="dev-org",
            name="New application follow-up",
            trigger=SequenceTrigger.DEAL_STAGE,
            trigger_stage=DealStage.APPLICATION,
        )
        db.add(seq)
        db.flush()
        db.add(SequenceStep(sequence_id="seq-application", step_order=0, delay_hours=0,
                            template_id="tpl-welcome"))
        db.add(SequenceStep(sequence_id="seq-application", step_order=1, delay_hours=48,
                            template_id="tpl-docs"))

        db.commit()
        print("Seeded demo tenant 'Acme Mortgage' (acme.localhost:3000).")
    finally:
        db.close()


if __name__ == "__main__":
    main()
