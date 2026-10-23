"""Public, token-gated inbound lead webhooks from ad platforms.

Each org has a `webhook_token`. Point a platform (or a Zapier/Make bridge) at:

    POST /v1/webhooks/leads/{org_id}?platform=meta|google|generic&token=<token>

The token may instead arrive as the `X-Webhook-Token` header, or — for Google
Lead Forms — as a `google_key` field in the body. Meta's subscription handshake
(GET with hub.challenge) is supported on the same path.
"""

from __future__ import annotations

import hmac

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy.orm import Session

from app.db.base import get_db
from app.models import Lead, Organization
from app.services import audit, events, lead_intake, routing
from app.workers.tasks import notify_new_lead

router = APIRouter(prefix="/v1/webhooks", tags=["webhooks"])


def _authorized(org: Organization, request: Request, body: dict) -> bool:
    supplied = (
        request.query_params.get("token")
        or request.headers.get("x-webhook-token")
        or body.get("google_key")
        or body.get("hub.verify_token")
    )
    # constant-time comparison to avoid leaking the token via timing
    return bool(supplied) and hmac.compare_digest(str(supplied), org.webhook_token)


@router.get("/leads/{org_id}")
def verify_subscription(
    org_id: str,
    request: Request,
    db: Session = Depends(get_db),
) -> Response:
    """Meta/webhook subscription handshake — echo hub.challenge when the token matches."""
    org = db.get(Organization, org_id)
    qp = request.query_params
    if (
        org is not None
        and qp.get("hub.mode") == "subscribe"
        and qp.get("hub.verify_token")
        and hmac.compare_digest(qp.get("hub.verify_token", ""), org.webhook_token)
    ):
        return Response(content=qp.get("hub.challenge", ""), media_type="text/plain")
    raise HTTPException(status_code=403, detail="verification failed")


@router.post("/leads/{org_id}", status_code=201)
async def ingest_lead(
    org_id: str,
    request: Request,
    platform: str = "generic",
    db: Session = Depends(get_db),
) -> dict:
    org = db.get(Organization, org_id)
    if org is None:
        raise HTTPException(status_code=404, detail="organization not found")

    try:
        body = await request.json()
    except Exception as err:
        raise HTTPException(status_code=422, detail="invalid JSON body") from err
    if not isinstance(body, dict):
        raise HTTPException(status_code=422, detail="expected a JSON object")

    if not _authorized(org, request, body):
        raise HTTPException(status_code=401, detail="invalid webhook token")

    data = lead_intake.normalize(platform, body)
    if not data["email"] and not data["phone"]:
        raise HTTPException(status_code=422, detail="lead has no email or phone")

    agent_id = routing.pick_assignee(db, org_id)
    lead = Lead(
        organization_id=org_id,
        name=data["name"],
        email=data["email"],
        phone=data["phone"],
        message=data["message"],
        source=data["source"],
        assignee_id=agent_id,
    )
    db.add(lead)
    db.flush()
    audit.record(
        db, org_id=org_id, actor=None, request=request,
        action="lead.created", entity_type="lead", entity_id=lead.id,
        summary=f"Lead received via {data['source']} webhook: {data['name'] or data['email'] or lead.id}",
    )
    # Transactional outbox: the event commits with the lead (ids/source only —
    # no PII); the relay publishes it to Kafka. See docs/kafka.md.
    events.enqueue(db, "lead.created", org_id, {"lead_id": lead.id, "source": lead.source})
    db.commit()
    db.refresh(lead)
    try:
        notify_new_lead.delay(lead.id)
    except Exception:  # noqa: BLE001, S110 - never fail intake on a worker hiccup
        pass
    return {"status": "ok", "lead_id": lead.id}
