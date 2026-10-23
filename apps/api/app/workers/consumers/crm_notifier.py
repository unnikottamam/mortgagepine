"""Kafka consumer: react to `lead.created` domain events (see docs/kafka.md).

Phase 1 demonstrator for the event backbone. It runs as its own long-lived
process (like the Celery worker), reads `lead.created`, and records an
org-scoped audit entry so the reaction is observable and idempotent. It does
NOT replace the existing Celery `leads.notify` fan-out — it runs alongside it.

Run it with:

    uv run python -m app.workers.consumers.crm_notifier

Requires KAFKA_BOOTSTRAP_SERVERS to be set (else there is nothing to consume).
At-least-once delivery: offsets are committed only after the handler succeeds,
and the handler is idempotent, so a redelivery is a no-op.
"""

from __future__ import annotations

import json
import logging

from app.core.config import settings

logger = logging.getLogger("mortgagepine.consumer.crm_notifier")

GROUP_ID = "crm-notifier"
CONSUMED_ACTION = "lead.event_consumed"


def _handle(envelope: dict) -> None:
    """Idempotently react to one event. Writes a system audit row the first time
    a given lead's event is seen; a redelivery finds it and does nothing."""
    from sqlalchemy import select

    from app.db.base import SessionLocal
    from app.models import AuditLog

    org_id = envelope.get("organization_id")
    data = envelope.get("data") or {}
    lead_id = data.get("lead_id")
    if not org_id or not lead_id:
        logger.warning("skipping malformed event: %s", envelope.get("event_id"))
        return

    db = SessionLocal()
    try:
        already = db.execute(
            select(AuditLog).where(
                AuditLog.organization_id == org_id,
                AuditLog.action == CONSUMED_ACTION,
                AuditLog.entity_id == lead_id,
            )
        ).first()
        if already is not None:
            logger.info("lead.created already consumed lead=%s — skipping", lead_id)
            return
        db.add(
            AuditLog(
                organization_id=org_id,
                action=CONSUMED_ACTION,
                entity_type="lead",
                entity_id=lead_id,
                actor_email="system:kafka",
                summary=f"Processed lead.created event via Kafka (source: {data.get('source') or 'unknown'})",
            )
        )
        db.commit()
        logger.info("consumed lead.created org=%s lead=%s", org_id, lead_id)
    finally:
        db.close()


def run() -> None:
    if not settings.kafka_enabled:
        raise SystemExit("KAFKA_BOOTSTRAP_SERVERS is not set — nothing to consume.")
    from confluent_kafka import Consumer

    consumer = Consumer(
        {
            "bootstrap.servers": settings.kafka_bootstrap_servers,
            "group.id": GROUP_ID,
            "enable.auto.commit": False,  # commit after successful processing
            "auto.offset.reset": "earliest",  # a new group reads from the start
        }
    )
    topic = f"{settings.kafka_topic_prefix}lead.created"
    consumer.subscribe([topic])
    logger.info("crm_notifier consuming %s (group=%s)", topic, GROUP_ID)
    try:
        while True:
            msg = consumer.poll(1.0)
            if msg is None:
                continue
            if msg.error():
                logger.error("consume error: %s", msg.error())
                continue
            try:
                _handle(json.loads(msg.value()))
                consumer.commit(msg)  # commit ONLY on success (at-least-once)
            except Exception:
                logger.exception("handler failed event key=%s — will retry", msg.key())
                # Not committing leaves the offset so the message is retried.
    finally:
        consumer.close()


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    run()
