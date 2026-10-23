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


def publish(event_type: str, organization_id: str, data: dict[str, Any]) -> bool:
    """Publish a domain event (e.g. "lead.created"). Key = organization_id.

    Returns True if published or logged (dev), False on a publish error. `data`
    must contain ids/references only — no PII. Never raises: callers emit on the
    request path and intake must not fail on a broker hiccup.
    """
    topic = f"{settings.kafka_topic_prefix}{event_type}"
    envelope = {
        "event_id": str(uuid.uuid4()),
        "event_type": event_type,
        "organization_id": organization_id,
        "occurred_at": datetime.now(UTC).isoformat(),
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
