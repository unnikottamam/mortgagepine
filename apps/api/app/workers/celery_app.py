from __future__ import annotations

from celery import Celery

from app.core.config import settings

# Celery is the async task layer for app-triggered flows: document extraction,
# credit pulls, lender submissions (see PLAN.md §11). Scheduled data/ML batch
# pipelines use Airflow later; this handles event-driven work now.
celery_app = Celery(
    "mgeneral",
    broker=settings.redis_url,
    backend=settings.redis_url,
    include=["app.workers.tasks"],
)

celery_app.conf.update(
    task_acks_late=True,
    task_reject_on_worker_lost=True,
    task_track_started=True,
    task_always_eager=settings.celery_eager,  # dev: run inline without a worker
    task_eager_propagates=False,
    beat_schedule={
        "process-sequences": {
            "task": "sequences.process",
            "schedule": 60.0,  # every minute (requires `celery ... beat`)
        },
        "relay-events": {
            "task": "events.relay",
            "schedule": 30.0,  # drain the Kafka outbox (no-op when no broker)
        },
        "meeting-reminders": {
            "task": "meetings.remind",
            "schedule": 300.0,  # every 5 minutes
        },
        "purge-deleted-documents": {
            "task": "documents.purge",
            "schedule": 6 * 60 * 60.0,  # every 6 hours
        },
        "renewal-nudges": {
            "task": "deals.renewal_nudge",
            "schedule": 12 * 60 * 60.0,  # twice a day — renewals move on a daily cadence
        },
    },
)
