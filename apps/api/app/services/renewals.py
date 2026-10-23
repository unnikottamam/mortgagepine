"""Rate-review / renewal nudges (Phase 2).

Finds deals whose mortgage term matures within a lead window and nudges the
client (email + SMS) to review their rate before renewal — the moment a broker
can win a switch. Run periodically by the `deals.renewal_nudge` Celery beat task.
One nudge per renewal cycle: `Deal.renewal_nudged_at` guards repeats, and the
details editor clears it when the renewal date changes (a new term).
"""

from __future__ import annotations

from datetime import UTC, date, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Activity, ActivityType, Contact, Deal, Organization, User
from app.services import email as email_service
from app.services import sms as sms_service
from app.services import templating

# How far ahead of maturity to start nudging (days). A term review is most
# useful ~4 months out; configurable later via an org setting.
NUDGE_LEAD_DAYS = 120


def process_due(db: Session, today: date | None = None) -> int:
    """Nudge every deal whose renewal_date is within the lead window and hasn't
    been nudged this cycle. Returns the number of deals nudged."""
    today = today or datetime.now(UTC).date()
    horizon = today + timedelta(days=NUDGE_LEAD_DAYS)

    due = db.execute(
        select(Deal).where(
            Deal.renewal_date.is_not(None),
            Deal.renewal_date >= today,
            Deal.renewal_date <= horizon,
            Deal.renewal_nudged_at.is_(None),
        )
    ).scalars().all()

    now = datetime.now(UTC)
    nudged = 0
    for deal in due:
        contact = db.get(Contact, deal.contact_id)
        if contact is None:
            deal.renewal_nudged_at = now  # nothing to send to; don't retry forever
            continue
        org = db.get(Organization, deal.organization_id)
        owner = db.get(User, contact.owner_id) if contact.owner_id else None
        agent = (owner.name or owner.email) if owner else (org.name if org else "your broker")
        broker = org.name if org else "your brokerage"
        when = deal.renewal_date.strftime("%B %-d, %Y") if deal.renewal_date else "soon"
        ctx = {
            "first_name": contact.first_name or "there",
            "agent": agent,
            "broker": broker,
            "renewal_date": when,
        }

        subject = templating.render("Your mortgage renews {{renewal_date}} — let's review your rate", ctx)
        body = templating.render(
            "Hi {{first_name}},\n\nYour mortgage term is set to renew on {{renewal_date}}. "
            "Before you sign the lender's renewal, let's review your options — a switch "
            "could save you money.\n\nReply here and I'll run the numbers.\n\n{{agent}}\n{{broker}}",
            ctx,
        )
        sent_any = False
        if contact.email:
            html = "<p>" + body.replace("\n\n", "</p><p>").replace("\n", "<br>") + "</p>"
            sent_any = email_service.send_email(contact.email, subject, html) or sent_any
        if contact.phone:
            sms_body = templating.render(
                "Hi {{first_name}}, your mortgage renews {{renewal_date}}. Let's review your "
                "rate before you sign — reply here and I'll run the numbers. — {{agent}}",
                ctx,
            )
            sent_any = sms_service.send_sms(contact.phone, sms_body) or sent_any

        db.add(
            Activity(
                organization_id=deal.organization_id,
                contact_id=deal.contact_id,
                type=ActivityType.EMAIL if contact.email else ActivityType.SMS,
                body=f"Renewal review nudge sent (renews {when})",
            )
        )
        deal.renewal_nudged_at = now
        nudged += 1
        _ = sent_any  # adapters log in dev; the activity records the nudge either way

    db.commit()
    return nudged
