"""Domain-event publishing (Kafka event backbone — see docs/kafka.md).

Publishes to Kafka when configured, else logs so nothing is silently dropped in
dev (mirrors services/email.py's "no RESEND_API_KEY" fallback). Events carry
ids/references only — NEVER raw PII (SSNs, bank/credit data, document contents).
Key = organization_id, giving per-tenant ordering.

This is Phase 1 of adoption: events are emitted *alongside* the existing Celery
fan-out, never replacing the scheduler (drip delays, reminders, periodic ticks).
"""

from __future__ import annotations

import json
import logging
import uuid
from datetime import UTC, datetime
from functools import lru_cache
from typing import Any

from app.core.config import settings

logger = logging.getLogger("mortgagepine.events")


@lru_cache(maxsize=1)
def _producer():
    # Imported lazily so importing this module stays cheap when Kafka is unused
    # (and the dependency is optional for the log-only dev path).
    from confluent_kafka import Producer

    return Producer(
        {
            "bootstrap.servers": settings.kafka_bootstrap_servers,
            "client.id": settings.kafka_client_id,
            "enable.idempotence": True,  # no duplicate writes on producer retry
            "acks": "all",  # wait for in-sync replicas
            "linger.ms": 20,  # small batching window
        }
    )


def publish(
    event_type: str,
    organization_id: str,
    data: dict[str, Any],
    *,
    event_id: str | None = None,
    occurred_at: str | None = None,
) -> bool:
    """Publish a domain event (e.g. "lead.created"). Key = organization_id.

    Returns True if published or logged (dev), False on a publish error. `data`
    must contain ids/references only — no PII. Never raises: callers emit on the
    request path and intake must not fail on a broker hiccup. `event_id` /
    `occurred_at` let the outbox relay pass stable values (the outbox row id and
    created_at) so a redelivery carries the same id for consumer idempotency.
    """
    topic = f"{settings.kafka_topic_prefix}{event_type}"
    envelope = {
        "event_id": event_id or str(uuid.uuid4()),
        "event_type": event_type,
        "organization_id": organization_id,
        "occurred_at": occurred_at or datetime.now(UTC).isoformat(),
        "data": data,
    }
    if not settings.kafka_enabled:
        logger.info(
            "[events:dev] (no KAFKA_BOOTSTRAP_SERVERS) topic=%s org=%s event_id=%s — logged, not published",
            topic, organization_id, envelope["event_id"],
        )
        return True
    try:
        p = _producer()
        p.produce(topic, key=organization_id.encode(), value=json.dumps(envelope).encode())
        p.poll(0)  # serve delivery callbacks
        p.flush(5)  # bound the wait; hot paths should flush on shutdown instead
        return True
    except Exception:
        logger.exception("event publish failed topic=%s org=%s", topic, organization_id)
        return False


def enqueue(db, event_type: str, organization_id: str, data: dict[str, Any]) -> None:
    """Record a domain event in the transactional outbox (same tx as the caller).

    This is the preferred way to emit from a request path: it never publishes
    inline (no dual-write), so the event is durably committed with the state
    change and the relay publishes it afterwards. Does NOT commit — it joins the
    caller's transaction. Payload must carry ids/references only — no PII.
    """
    from app.models import OutboxEvent

    db.add(
        OutboxEvent(
            organization_id=organization_id,
            event_type=event_type,
            key=organization_id,
            payload=data,
        )
    )


def relay_outbox(db, limit: int = 200) -> int:
    """Publish unsent outbox rows to Kafka, oldest first; stamp published_at.

    Run periodically by the `events.relay` Celery beat task. At-least-once: a row
    is marked published only after `publish` succeeds (or logs, when no broker is
    configured — matching the email adapter's "logged, not dropped" contract).
    Returns the number published.
    """
    from sqlalchemy import select

    from app.models import OutboxEvent

    rows = db.execute(
        select(OutboxEvent)
        .where(OutboxEvent.published_at.is_(None))
        .order_by(OutboxEvent.created_at)
        .limit(limit)
    ).scalars().all()

    sent = 0
    for row in rows:
        ok = publish(
            row.event_type,
            row.organization_id,
            row.payload or {},
            event_id=row.id,
            occurred_at=row.created_at.isoformat() if row.created_at else None,
        )
        if ok:
            row.published_at = datetime.now(UTC)
            sent += 1
        else:
            row.attempts += 1
            row.last_error = "publish failed"
    db.commit()
    return sent
