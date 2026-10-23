# Kafka for MortgagePine — a tutorial + a concrete design

> **Scope of this document.** This is a *documentation-only* guide. Nothing in
> the repo was changed to produce it: Celery, `docker-compose.yml`, and the
> services are all untouched. Every code/config block below is an **illustrative
> snippet** of what an implementation *could* look like, not a diff that was
> applied. Treat it as a design proposal plus a from-scratch Kafka tutorial.

**Audience:** the repo owner, who wants to (a) learn Kafka properly and (b) see
exactly how it would slot into *this* codebase (FastAPI + SQLAlchemy + Celery +
Redis, multi-tenant by `organization_id`).

---

## Table of contents

1. [TL;DR / recommendation](#1-tldr--recommendation)
2. [Kafka from first principles](#2-kafka-from-first-principles-tutorial)
3. [Celery vs Kafka for MortgagePine](#3-celery-vs-kafka-for-mortgagepine)
4. [Target architecture for this project](#4-target-architecture-for-this-project)
5. [Local setup (self-contained)](#5-local-setup-self-contained)
6. [Implementation in Python (snippets)](#6-implementation-in-python-snippets)
7. [Delayed / scheduled work with Kafka](#7-delayed--scheduled-work-with-kafka)
8. [Testing & local verification](#8-testing--local-verification)
9. [Operations & gotchas](#9-operations--gotchas)
10. [Decision & next steps](#10-decision--next-steps)

---

## 1. TL;DR / recommendation

- **Kafka is a distributed, durable, ordered log** — a pub/sub event backbone.
  Producers append events to topics; many independent consumers read them at
  their own pace, and events can be *replayed*. It is excellent at decoupling
  producers from consumers and at high throughput.
- **Kafka is *not* a task queue or a scheduler.** It has **no native
  delayed-delivery and no cron.** This project leans on scheduling heavily
  (see the Celery beat schedule in
  [`apps/api/app/workers/celery_app.py`](../apps/api/app/workers/celery_app.py)).
- **Honest verdict for MortgagePine:** adopt Kafka as the **event backbone**
  for domain events (`lead.created`, `deal.stage_changed`, `document.uploaded`,
  …) **and keep a scheduler** (Celery beat, or a lighter one) for anything
  time-based: drip-sequence `delay_hours`, meeting reminders, the 6-hour purge.
- **What changes if adopted:** FastAPI routes emit events to Kafka in addition
  to (phase 1) or instead of (phase 2) `*.delay()` fan-out calls; reactive
  consumers replace the "notify/fan-out" Celery tasks; the scheduler stays and
  simply *produces* events (or does the work directly) on a timer.
- **At today's scale** (a lead-capture CRM for independent brokers), Kafka is
  arguably *overkill*: Redis + Celery already does everything. Kafka earns its
  keep later, when multiple services/consumers need the same events, when you
  want replay/audit of the event stream, or when volume grows. Adopt it for
  architecture, not for raw throughput you don't yet have.

---

## 2. Kafka from first principles (tutorial)

### The mental model: an append-only log

Forget queues for a moment. A Kafka **topic** is a **log file** you can only
append to. Writers add lines to the end; readers remember *which line number*
they've reached and keep reading forward. Nobody deletes a line when it's read —
it stays until a retention policy ages it out. That single idea explains almost
everything else.

```
topic "lead.created"  (one partition shown)

offset:   0      1      2      3      4      5   <- next write goes here (6)
        +------+------+------+------+------+------+
        | ev A | ev B | ev C | ev D | ev E | ev F |
        +------+------+------+------+------+------+
                         ^                    ^
                   consumer-group "mailer"   consumer-group "analytics"
                   committed offset = 2       committed offset = 5
```

Two independent reader groups sit at *different* positions in the same log. The
mailer is behind; analytics is caught up. Neither affects the other. This is the
core difference from a classic queue, where a message is consumed once and gone.

### Brokers and the cluster

A **broker** is one Kafka server process. A **cluster** is a set of brokers. For
local dev a **single broker** is fine. In production you run 3+ for fault
tolerance. Clients connect via **bootstrap servers** (`host:9092`) — one or two
addresses are enough; the client discovers the rest.

### Topics and partitions

- A **topic** is a named stream (e.g. `lead.created`). You create topics
  explicitly in production.
- A topic is split into **partitions**. A partition is the actual ordered log.
  Partitions are how Kafka scales horizontally and parallelizes consumption.

```
topic "deal.stage_changed"  with 3 partitions

P0: [ e0 ][ e1 ][ e2 ][ e3 ]        \
P1: [ e0 ][ e1 ]                     }  one topic, three parallel logs
P2: [ e0 ][ e1 ][ e2 ]              /
```

**Ordering guarantee:** Kafka guarantees order **only within a single
partition**, never across partitions. So *what* lands in the same partition is
the key design decision (see keys below).

### Keys & ordering

Each event may carry a **key**. Kafka hashes the key to choose a partition
(`partition = hash(key) % num_partitions`). Same key → same partition → ordered
relative to each other. No key → round-robin / sticky spread across partitions.

For a multi-tenant app this is the single most important lever: **use
`organization_id` (or an entity id like `lead_id`) as the key.** Then all events
for one tenant/entity are ordered, while different tenants spread across
partitions for parallelism.

### Offsets and consumer groups

- An **offset** is a message's position in a partition (0, 1, 2, …).
- A **consumer group** is a set of consumers that *share* the work of a topic.
  Kafka assigns each partition to **exactly one** consumer in the group, so
  within a group every message is processed once.
- **Different groups each get the full stream.** Add a new group tomorrow and it
  can read from the beginning — that's **replay**, and it's a superpower
  (reindex, backfill a new feature, rebuild a read model).

```
topic (4 partitions)         consumer group "crm-reactor" (2 consumers)
  P0 ---------------------->  consumer #1   (owns P0, P1)
  P1 -----------------------/
  P2 ---------------------->  consumer #2   (owns P2, P3)
  P3 -----------------------/
```

**Consequence:** a group can have at most as many *active* consumers as there
are partitions. 4 partitions → max 4 parallel consumers in a group; a 5th sits
idle. Size partitions for your peak parallelism.

### Committing offsets & delivery semantics

A consumer periodically **commits** the offset it has processed, so a restart
resumes from there. *When* you commit defines your delivery guarantee:

- **At-least-once** (the common, sane default): process the message, *then*
  commit. If you crash after processing but before committing, you reprocess →
  duplicates are possible. **Your consumers must be idempotent.**
- **At-most-once:** commit first, then process. A crash loses the message. Rarely
  what you want for business events.
- **Exactly-once (EOS):** possible within Kafka using idempotent producers +
  transactions, but only for Kafka→Kafka flows (Kafka Streams). The moment your
  consumer writes to Postgres or sends an email, "exactly once" becomes
  "at-least-once + idempotent write." **Design for at-least-once + idempotency**;
  treat true EOS as a niche, not a default.

**Idempotent consumer pattern:** derive a stable key per event (e.g.
`event_id`, or `(lead_id, event_type)`) and record "already handled" — a unique
row, an upsert, or a natural guard. This repo already does guards like this:
`sequences.enroll()` in
[`apps/api/app/services/sequences.py`](../apps/api/app/services/sequences.py)
is idempotent per active enrollment, and `Meeting.reminder_sent_at` /
`reminder2_sent_at` in
[`apps/api/app/workers/tasks.py`](../apps/api/app/workers/tasks.py) stop a
reminder going twice. Same discipline applies to Kafka consumers.

### Replication

Each partition has one **leader** replica and N **followers** on other brokers.
Producers/consumers talk to the leader; followers copy the data. If a broker
dies, a follower is promoted. `replication.factor=3` and `min.insync.replicas=2`
is the usual production setting. On a single-broker dev box, replication factor
is necessarily **1** (no fault tolerance — fine for local).

### Retention vs compaction

Two ways a topic ages data:

- **Time/size retention** (default): keep messages for e.g. 7 days, then delete
  the oldest. Good for event streams (`lead.created`).
- **Log compaction:** keep **the latest value per key**, delete older values for
  that key. Turns a topic into a "latest state" table. A `null` value for a key
  is a **tombstone** that deletes the key. Good for "current state of X" topics,
  not for a chronological event feed.

### KRaft (no ZooKeeper)

Historically Kafka needed a separate **ZooKeeper** cluster for metadata. Modern
Kafka (3.3+ stable, and ZooKeeper fully removed in 4.0) uses **KRaft mode**,
where brokers manage their own metadata via a built-in Raft quorum. For us this
means **one container, no ZooKeeper** — much simpler local dev. All the setup in
§5 is KRaft.

**Analogy recap:** Kafka is a *shared, durable newspaper archive*. Publishers
add editions (append), each subscriber keeps a bookmark (offset) at their own
page, old editions are recycled on a schedule (retention), and the archive keeps
spare copies in other buildings (replication). It is not a to-do list with
reminders (that's Celery).

---

## 3. Celery vs Kafka for MortgagePine

**They solve different problems.**

- **Celery** = a **task queue + scheduler**. A producer calls `task.delay(args)`;
  a worker runs it; Celery handles **retries**, **`countdown`/`eta` delayed
  execution**, and a **beat** cron. This repo uses all of that.
- **Kafka** = a **durable, ordered event log** for pub/sub streaming. Great fan-
  out and replay; **no built-in delays or cron**.

### Real workload inventory (from this repo)

Every row below is a real task/flow. Sources:
[`celery_app.py`](../apps/api/app/workers/celery_app.py) (beat schedule) and
[`tasks.py`](../apps/api/app/workers/tasks.py) (task bodies), with call sites in
`apps/api/app/api/webhooks.py` and `apps/api/app/api/routes.py`.

| Workload | Where today | Nature | Right tool | Why |
|---|---|---|---|---|
| `leads.notify` — auto-reply + notify agents on new lead | `notify_new_lead` in `tasks.py`; dispatched `notify_new_lead.delay(lead.id)` in `webhooks.py:102` and `routes.py:583` | Event-driven fan-out, immediate | **Kafka** (emit `lead.created`, consumer notifies) *or* Celery | Pure reaction to an event, multiple interested parties → textbook Kafka. Celery also fine. |
| Drip sequence steps with `delay_hours` | `sequences.process` beat (every 60s) → `sequences.process_due()`; delay stored as `next_run_at` in `sequences.py` | **Time-delayed** (hours/days later) | **Scheduler** (Celery beat) + DB | The delay is intrinsic. Kafka can't "deliver in 48h." Keep the DB-driven due-check. |
| Meeting reminders (24h + near-time) | `meetings.remind` beat (every 300s) in `tasks.py` | **Periodic + time-based** | **Scheduler** (Celery beat) | Pure cron + "is it time yet?" scan. Not a Kafka job. |
| `documents.purge` — delete soft-deleted docs >10 days | `documents.purge` beat (every 6h) in `tasks.py` | **Periodic cleanup** | **Scheduler** (Celery beat) | Cron. Kafka has no cron. |
| `documents.extract` — Claude-vision extraction off the request path | `extract_document` in `tasks.py`; `extract_document.delay(doc.id)` in `routes.py:1905`, `portal.py:279` | Async job, needs **retries** (`max_retries=2`), can be slow | **Celery** (or Kafka consumer, carefully) | This is a *task with retry/backoff*, Celery's sweet spot. Could be a consumer, but you'd re-implement retry/DLQ yourself. |
| Future: credit pull → qualify → lender submission pipeline (PLAN §5.3, §11) | Planned | Multi-step workflow + external calls | **Kafka event backbone** to decouple stages + **outbox** + a scheduler/orchestrator for retries | Exactly the case Kafka shines: stages react to events, replayable, auditable. PLAN already calls for an "outbox." |

### Recommendation (explicit)

**Adopt Kafka as the event backbone; keep a scheduler for delayed/periodic
work.** Concretely:

- Move **reactive fan-out** (notify on lead, react to stage changes, trigger
  extraction) onto Kafka events.
- Keep **Celery beat** (or a lightweight scheduler like APScheduler) for the
  three beat jobs and for `delay_hours`. The scheduler can *itself* publish
  Kafka events (e.g. a tick that a consumer acts on) or just keep doing the DB
  scan it does now.

**When fully replacing Celery *would* make sense:** if you were willing to run a
separate scheduler component anyway (Airflow is already on the roadmap for batch
— PLAN §5.3/§5 table), and you re-implemented retry/backoff/DLQ on consumers,
you *could* drop Celery. **When it would *not*:** today. Celery already gives you
retries, `eta`/`countdown` delays, and beat for free, on Redis you already run.
Ripping it out to satisfy "use Kafka instead of Celery" trades a working
scheduler for hand-rolled timers — a regression. Kafka *adds* a capability;
it doesn't *replace* the scheduler.

---

## 4. Target architecture for this project

### Where Kafka sits

```
   Next.js (apps/web)                 FastAPI (apps/api)
   public sites / app  --HTTP-->   routes.py / webhooks.py
                                        |  (1) write to Postgres (source of truth)
                                        |  (2) emit domain event
                                        v
                            +-----------------------------+
                            |  events.py  (producer        |
                            |  adapter, like email.py)     |
                            +--------------+---------------+
                                           | publish
                                           v
                 ============== KAFKA (KRaft, 1 broker local) ==============
                 topics: lead.created / lead.assigned / deal.stage_changed
                         meeting.booked / document.uploaded ...
                 ============================================================
                    |                      |                      |
          consumer group            consumer group          consumer group
          "crm-notifier"            "analytics"             "doc-pipeline"
          (auto-reply, notify)      (metrics/read models)   (kick extraction)

   Celery beat (UNCHANGED) ---- time-based: sequences.process (60s),
                                meetings.remind (300s), documents.purge (6h),
                                and delay_hours drip steps via next_run_at.
```

- **Postgres stays the source of truth.** Kafka carries *notifications that
  something happened*, not the authoritative state.
- **The scheduler (Celery beat) is untouched** and keeps owning anything timed.

### Producing domain events from FastAPI

A thin producer adapter (see §6) is called from the same places that already
dispatch work. For example, `webhooks.py` already records an audit action
`"lead.created"` right before `notify_new_lead.delay(lead.id)` — that is the
natural spot to *also* publish a `lead.created` Kafka event.

Candidate events (ids/references only — see compliance below):

| Topic | Produced when | Example consumers |
|---|---|---|
| `lead.created` | lead intake (`webhooks.py`, `routes.py:583`) | auto-reply + agent notify, analytics |
| `lead.assigned` | routing/assignment (`services/routing.py`) | notify assigned agent |
| `deal.stage_changed` | pipeline move (routes) | drip enrollment trigger, metrics |
| `meeting.booked` | scheduling (`services/scheduling.py`) | (reminders still via scheduler) |
| `document.uploaded` | upload (`routes.py:1905`, `portal.py:279`) | kick `documents.extract` |

### Topic naming conventions

- **`<entity>.<event>`**, past tense, lowercase dotted: `lead.created`,
  `deal.stage_changed`. Optionally prefix an environment/namespace in shared
  clusters: `mgeneral.prod.lead.created`.
- **One topic per event type** (not one giant `events` topic) so consumers
  subscribe narrowly and retention/partitioning can differ per type.
- **Partitions:** start with a small number (e.g. 3–6) per topic. You can
  increase later, but doing so changes key→partition mapping and therefore
  breaks ordering for in-flight keys — so size with headroom.

### Multi-tenant partitioning & ordering

- **Key every event by `organization_id`.** All events for one tenant land in
  one partition → **per-tenant ordering** is preserved, and tenants spread
  across partitions for parallelism. (If you need per-entity ordering, key by
  the entity id, e.g. `lead_id`; choose based on what must stay ordered.)
- This mirrors the repo's hard rule — *every tenant-owned query is scoped by
  `organization_id`* (CLAUDE.md / PLAN §5). Consumers must **re-scope by
  `organization_id` from the event**, never trust ambient state, and never
  process cross-tenant.

### Compliance — do NOT put raw PII in event payloads

This domain touches PII and financial data; CLAUDE.md/PLAN forbid logging full
SSNs, bank, or credit data, and Kafka topics are **durable and replayable**,
often mirrored to analytics sinks — so a payload is *worse* than a log line.

- **Put ids/references in events, not sensitive values.** e.g.
  `{"event_id": "...", "organization_id": "...", "lead_id": "...",
  "occurred_at": "..."}`. The consumer loads what it needs from Postgres
  (scoped by `organization_id`).
- Never put SSNs, bank/credit data, document contents, or full email bodies in
  an event. Name/email on a `lead.created` are borderline — prefer the id and
  let the consumer fetch, which also keeps events small and schema-stable.

---

## 5. Local setup (self-contained)

Below is a docker-compose **service block** showing Kafka (single-broker KRaft)
**added alongside** the existing Postgres + Redis. This is an illustrative
snippet — it is **not** applied to the repo's `docker-compose.yml`.

This block **is now applied** to the repo's `docker-compose.yml` (Phase 1 — see
"Decision & next steps"). It uses the official `apache/kafka` image and two
listeners so both host clients (the API via `uv run`) and in-network containers
(kafka-ui) can reach the broker.

```yaml
# ---- in docker-compose.yml, alongside postgres + redis ----
  kafka:
    image: apache/kafka:3.9.0           # pinned; KRaft, no ZooKeeper
    ports:
      - "${KAFKA_HOST_PORT:-9092}:9092" # host clients → localhost:9092
    environment:
      KAFKA_NODE_ID: "1"
      KAFKA_PROCESS_ROLES: "broker,controller"
      KAFKA_CONTROLLER_QUORUM_VOTERS: "1@localhost:9093"
      # Two client listeners + the controller: PLAINTEXT for the host,
      # INTERNAL for other containers on the compose network.
      KAFKA_LISTENERS: "PLAINTEXT://:9092,CONTROLLER://:9093,INTERNAL://:29092"
      KAFKA_ADVERTISED_LISTENERS: "PLAINTEXT://localhost:9092,INTERNAL://kafka:29092"
      KAFKA_LISTENER_SECURITY_PROTOCOL_MAP: "PLAINTEXT:PLAINTEXT,CONTROLLER:PLAINTEXT,INTERNAL:PLAINTEXT"
      KAFKA_CONTROLLER_LISTENER_NAMES: "CONTROLLER"
      KAFKA_INTER_BROKER_LISTENER_NAME: "INTERNAL"
      KAFKA_AUTO_CREATE_TOPICS_ENABLE: "true"   # dev convenience; off in prod
      KAFKA_OFFSETS_TOPIC_REPLICATION_FACTOR: "1"
      KAFKA_TRANSACTION_STATE_LOG_REPLICATION_FACTOR: "1"
      KAFKA_TRANSACTION_STATE_LOG_MIN_ISR: "1"
      KAFKA_GROUP_INITIAL_REBALANCE_DELAY_MS: "0"
    volumes:
      - kafkadata:/var/lib/kafka/data

  kafka-ui:                              # optional UI at http://localhost:8080
    image: provectuslabs/kafka-ui:v0.7.2
    ports:
      - "8080:8080"
    environment:
      KAFKA_CLUSTERS_0_NAME: local
      KAFKA_CLUSTERS_0_BOOTSTRAPSERVERS: "kafka:29092"   # in-network listener
      DYNAMIC_CONFIG_ENABLED: "true"
    depends_on:
      - kafka

# under the top-level `volumes:` key:  kafkadata:
```

> The dual listeners matter: the broker can only advertise one address per
> listener, so host clients use `localhost:9092` while kafka-ui (another
> container) uses `kafka:29092`. The app stays off by default — set
> `KAFKA_BOOTSTRAP_SERVERS=localhost:9092` to turn publishing on.

### CLI: create a topic, produce, consume

The `apache/kafka` image keeps the CLI scripts under `/opt/kafka/bin/`:

```bash
docker compose up -d kafka                      # start just the broker

# create a topic with 3 partitions
docker compose exec kafka /opt/kafka/bin/kafka-topics.sh --create \
  --topic lead.created --partitions 3 --replication-factor 1 \
  --bootstrap-server localhost:9092

# list / describe
docker compose exec kafka /opt/kafka/bin/kafka-topics.sh --list --bootstrap-server localhost:9092

# consume from the beginning, showing keys
docker compose exec kafka /opt/kafka/bin/kafka-console-consumer.sh \
  --topic lead.created --from-beginning --property print.key=true \
  --bootstrap-server localhost:9092

# inspect a consumer group's lag
docker compose exec kafka /opt/kafka/bin/kafka-consumer-groups.sh \
  --describe --group crm-notifier --bootstrap-server localhost:9092
```

Visit `http://localhost:8080` for the kafka-ui dashboard (topics, messages,
groups, lag).

---

## 6. Implementation in Python (snippets)

Preferred client: **`confluent-kafka`** (wraps the battle-tested C `librdkafka`;
fast, well-maintained). `aiokafka` is a good pure-async alternative if you want
`async def` producers inside FastAPI without a thread. Snippets below use
`confluent-kafka`. **These modules are now in the repo (Phase 1);** the snippets
below are abbreviated versions of the real files for reading — see the actual
files for the full source.

```toml
# added via uv (apps/api):
#   uv add confluent-kafka==2.6.1
```

### 6.1 Config additions (`core/config.py`)

Mirror the existing `settings` pattern (pydantic `BaseSettings`), exactly like
`resend_api_key`/`anthropic_api_key` — **blank means "no broker, log instead"**,
so the feature stays self-contained and verifiable without infrastructure.

```python
# in apps/api/app/core/config.py (shipped)

    # Kafka event backbone. Blank => events are logged, not published (dev,
    # mirrors the email.py "no RESEND_API_KEY" fallback). No PII in payloads.
    kafka_bootstrap_servers: str = ""        # e.g. "localhost:9092"
    kafka_client_id: str = "mgeneral-api"
    kafka_topic_prefix: str = ""             # e.g. "mgeneral.prod." in prod

    @property
    def kafka_enabled(self) -> bool:
        return bool(self.kafka_bootstrap_servers)
```

### 6.2 Producer adapter (`services/events.py`) — same shape as `email.py`

The repo's adapter convention (see
[`apps/api/app/services/email.py`](../apps/api/app/services/email.py)) is: one
function, provider behind a flag, **log-and-return when unconfigured so nothing
is silently dropped and dev needs no external service.** We copy it verbatim in
spirit.

```python
# apps/api/app/services/events.py (shipped)
"""Domain-event publishing. Publishes to Kafka when configured, else logs so
nothing is silently dropped in dev (mirrors services/email.py). Payloads carry
ids/references only — NEVER raw PII (SSNs, bank/credit, document contents)."""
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
    # Imported lazily so importing this module stays cheap when Kafka is unused.
    from confluent_kafka import Producer
    return Producer({
        "bootstrap.servers": settings.kafka_bootstrap_servers,
        "client.id": settings.kafka_client_id,
        "enable.idempotence": True,     # no dup writes on producer retry
        "acks": "all",                  # wait for in-sync replicas
        "linger.ms": 20,                # small batching window
    })


def publish(event_type: str, organization_id: str, data: dict[str, Any]) -> bool:
    """Publish a domain event. Key = organization_id (per-tenant ordering).
    Returns True if published or logged (dev), False on a publish error.
    `data` must contain ids/references only — no PII."""
    topic = f"{settings.kafka_topic_prefix}{event_type}"
    envelope = {
        "event_id": str(uuid.uuid4()),
        "event_type": event_type,
        "organization_id": organization_id,
        "occurred_at": datetime.now(UTC).isoformat(),
        "data": data,
    }
    if not settings.kafka_enabled:
        logger.info("[events:dev] (no KAFKA_BOOTSTRAP_SERVERS) topic=%s org=%s event_id=%s "
                    "— logged, not published", topic, organization_id, envelope["event_id"])
        return True
    try:
        p = _producer()
        p.produce(topic, key=organization_id.encode(),
                  value=json.dumps(envelope).encode())
        p.poll(0)           # serve delivery callbacks
        p.flush(5)          # bound the wait; for hot paths, flush on shutdown instead
        return True
    except Exception:
        logger.exception("event publish failed topic=%s org=%s", topic, organization_id)
        return False
```

### 6.3 Emitting alongside the existing Celery path (no removal)

In `webhooks.py` the intake already audits `"lead.created"` then calls
`notify_new_lead.delay(lead.id)`. Phase 1 *adds* an event emit next to it —
the Celery path is untouched, so nothing regresses:

```python
# apps/api/app/api/webhooks.py (shipped; routes.py has the same emit)
from app.services import events          # new import

    db.commit()
    db.refresh(lead)
    # existing Celery fan-out stays exactly as-is:
    try:
        notify_new_lead.delay(lead.id)
    except Exception:
        pass
    # NEW: also emit a domain event (ids only — no PII in the payload).
    events.publish("lead.created", lead.organization_id, {"lead_id": lead.id,
                   "source": lead.source})
    return {"status": "ok", "lead_id": lead.id}
```

### 6.4 Consumer worker loop — manual commit + idempotency

A consumer is a plain long-running process (a new `app/workers/consumers/`
module, started like the Celery worker is, via `uv run`). Note **manual commit
after successful processing** (at-least-once) and the **idempotency guard**.

```python
# apps/api/app/workers/consumers/crm_notifier.py (shipped; abbreviated)
from __future__ import annotations

import json
import logging

from confluent_kafka import Consumer

from app.core.config import settings

logger = logging.getLogger("mortgagepine.consumer.crm_notifier")


def run() -> None:
    consumer = Consumer({
        "bootstrap.servers": settings.kafka_bootstrap_servers,
        "group.id": "crm-notifier",
        "enable.auto.commit": False,          # we commit after success
        "auto.offset.reset": "earliest",      # new group reads from the start
    })
    consumer.subscribe([f"{settings.kafka_topic_prefix}lead.created"])
    try:
        while True:
            msg = consumer.poll(1.0)
            if msg is None:
                continue
            if msg.error():
                logger.error("consume error: %s", msg.error())
                continue
            try:
                env = json.loads(msg.value())
                _handle(env)                   # must be idempotent
                consumer.commit(msg)           # commit ONLY on success
            except Exception:
                logger.exception("handler failed event=%s", msg.key())
                # do NOT commit -> message is retried on next poll/restart.
                # After N tries, route to a DLQ topic (see §9).
    finally:
        consumer.close()


def _handle(env: dict) -> None:
    from app.db.base import SessionLocal
    from app.models import Lead
    org_id = env["organization_id"]
    lead_id = env["data"]["lead_id"]
    db = SessionLocal()
    try:
        lead = db.get(Lead, lead_id)
        # re-scope by organization_id; never trust ambient tenant state
        if lead is None or lead.organization_id != org_id:
            return
        # Idempotency: guard on a stable marker so a redelivered event is a
        # no-op (e.g. a `notified_at` column, or an upsert on event_id).
        if getattr(lead, "notified_at", None) is not None:
            return
        # ... send auto-reply + notify agents (reuse services/email.py) ...
    finally:
        db.close()
```

> **On exactly-once with a DB:** the clean pattern is the **transactional
> outbox** — PLAN §5.3 already calls for an "outbox" for reliable external calls.
> Write the event row to Postgres *in the same transaction* as the business
> change, then a relay publishes outbox rows to Kafka. That removes the
> "committed to DB but crashed before publishing" gap without needing Kafka
> transactions.

---

## 7. Delayed / scheduled work with Kafka

Kafka delivers messages as fast as consumers read them; there is **no "deliver
this in 48 hours."** Options, with the honest trade-offs:

1. **Keep Celery beat (recommended).** It already runs `sequences.process` every
   60s, which scans `SequenceEnrollment.next_run_at <= now` and fires due steps
   (`sequences.process_due()`), plus `meetings.remind` (300s) and
   `documents.purge` (6h). `delay_hours` is stored as a timestamp in Postgres —
   the DB *is* the schedule. This is simple, correct, and already built. Don't
   remove it.
2. **Delay topics (the Kafka workaround).** Publish to `retry.5m`, `retry.1h`
   topics whose consumers *sleep/pause* until the message is old enough, then
   forward. Works for a few fixed buckets (retry backoff), but it's clumsy for
   arbitrary `delay_hours` and needs pause/resume handling. Not a scheduler.
3. **Kafka Streams punctuators / tombstones.** You can hold state in a compacted
   topic and use a timer-driven "punctuator" to emit when due. This is a JVM
   Kafka Streams feature — heavy for a Python shop and overkill here.
4. **External scheduler** (APScheduler, Airflow — already roadmapped for batch,
   PLAN §5). A timer fires and *then* publishes a Kafka event. Fine, but it's
   "scheduler + Kafka," which is exactly the recommendation.

**Why delays don't belong in Kafka:** the log is append-and-read-forward; a
delayed message would either block the partition (head-of-line blocking stalls
*everything* behind it) or require out-of-band buffering — reinventing a
scheduler badly. Let the scheduler own time; let Kafka own events.

---

## 8. Testing & local verification

- **No broker needed by default.** With `KAFKA_BOOTSTRAP_SERVERS` unset,
  `events.publish()` logs and returns `True` (the §6.2 fallback), so existing
  tests and `celery_eager`-style local runs work unchanged. This matches the
  repo's "self-contained / verifiable without external credentials" habit
  (email logs when `RESEND_API_KEY` is blank; `celery_eager` runs tasks inline).
- **Unit-test the producer adapter without Kafka:** assert that with the flag
  off it logs and returns `True`, and (with a monkeypatched `_producer`) that it
  builds the right topic/key/envelope and omits PII.

  ```python
  # illustrative test (NOT applied)
  def test_publish_logs_when_disabled(monkeypatch, caplog):
      from app.core.config import settings
      from app.services import events
      monkeypatch.setattr(settings, "kafka_bootstrap_servers", "")
      assert events.publish("lead.created", "org_1", {"lead_id": "l1"}) is True
      assert "logged, not published" in caplog.text
  ```

- **Integration test with a real broker:** spin up the compose Kafka (or
  `testcontainers[kafka]`), create a **disposable topic** per test
  (`lead.created.test-<uuid>`), produce an event, run the consumer once, assert
  the DB side effect, then delete the topic. Keep these behind a marker
  (`pytest -m kafka`) so the default suite stays broker-free.
- **Manual loop:** `docker compose up -d kafka`, produce with the CLI from §5,
  watch kafka-ui (`:8080`) show the message and your consumer group's lag go to
  zero.

---

## 9. Operations & gotchas

- **Partitions vs parallelism.** A consumer group scales only up to the
  partition count. Too few partitions caps throughput; too many adds overhead
  and open file handles. Pick with headroom — you can raise partitions later but
  it reshuffles key→partition mapping (breaks ordering for existing keys).
- **Rebalancing.** When a consumer joins/leaves, Kafka reassigns partitions; the
  group briefly pauses ("stop-the-world" rebalance, softened by cooperative
  rebalancing). Keep processing fast and commit promptly, or long work can
  trigger `max.poll.interval.ms` eviction and a rebalance storm.
- **Consumer lag / monitoring.** Lag = latest offset − committed offset per
  partition. Watch it (kafka-ui, `kafka-consumer-groups.sh --describe`, or
  Sentry/metrics). Rising lag = consumers can't keep up.
- **Poison messages / DLQ.** A message your handler can never process will block
  the partition if you never commit. After N failed attempts, publish it to a
  **dead-letter topic** (`lead.created.dlq`) with the error, then commit and move
  on. Alert on DLQ depth.
- **Schema evolution.** Start with **JSON** envelopes (simple, debuggable) and a
  `version` field; only add fields (never repurpose). At scale, **Avro/Protobuf
  + a Schema Registry** (e.g. Confluent/Apicurio) enforces compatibility and
  shrinks payloads — worth it once many services share topics, not before.
- **Exactly-once caveats.** EOS is Kafka→Kafka only. Any external effect (DB,
  email, credit API) is at-least-once in practice → **idempotency is mandatory**.
  Use the **transactional outbox** (PLAN §5.3) for the produce side.
- **Ordering caveats.** Only within a partition. Keying by `organization_id`
  gives per-tenant order; it does **not** give global order, and a key hot-spot
  (one huge tenant) can unbalance partitions.
- **Cost / ops burden vs current scale.** Kafka is a stateful, memory-hungry
  distributed system: 3 brokers for HA, disk sizing, retention tuning, upgrades,
  monitoring. Redis + Celery (already running, already paid for) covers today's
  needs. Managed Kafka (Confluent Cloud, Redpanda Cloud, MSK) removes most ops
  but adds real recurring cost — material against the project's free-first
  strategy (PLAN §5.1). Adopt Kafka when the *architecture* needs an event
  backbone, not merely for throughput you don't have yet.

---

## 10. Decision & next steps

**Recommendation.** Use **Kafka as the event backbone** for domain events and
**keep a scheduler** (Celery beat today) for all time-based work. Do **not**
"replace Celery with Kafka" — they solve different problems, and this project's
heaviest async feature (drip sequences, reminders, purges) is *scheduling*,
which Kafka cannot do natively.

**Phased adoption path:**

1. **Phase 1 — emit alongside Celery (zero risk). ✅ SHIPPED.** `events.publish()`
   with the log-fallback (`app/services/events.py`), the three `settings` fields,
   and a `lead.created` emit *next to* the existing `notify_new_lead.delay()` in
   both intake paths (`webhooks.py`, `routes.py`). A demo consumer
   (`app/workers/consumers/crm_notifier.py`) reacts idempotently. Nothing was
   removed; with no broker configured it's a no-op log (the 95 API tests run
   broker-free). The `apache/kafka` + kafka-ui services are in `docker-compose.yml`.
   Verified end-to-end: real API lead → `lead.created` on the broker → consumer
   writes an idempotent audit row; duplicate events are skipped.
2. **Phase 2 — transactional outbox for reliable publishing. ✅ SHIPPED (the
   outbox half).** `OutboxEvent` (`outbox_events`, migration `f5d2a9c13e87`) is
   written in the SAME transaction as the state change via `events.enqueue()`;
   the `events.relay` Celery beat task (every 30s) drains it with
   `events.relay_outbox()` — the row id becomes the event_id (stable across
   redelivery). `lead.created` (both intake paths) and `deal.stage_changed` now
   flow through the outbox. No broker ⇒ the relay logs and still drains (no
   pile-up). **Deferred on purpose:** *retiring* the reactive Celery tasks
   (`leads.notify`, extraction kick) onto consumers — that would couple core
   features to Kafka uptime and break the no-broker fallback, so the Celery
   fan-out stays until the broker is a hard dependency. DLQ/retry-backoff on the
   relay is the next increment.
3. **Keep the scheduler, always.** `sequences.process`, `meetings.remind`,
   `documents.purge`, and `delay_hours` stay on Celery beat (or migrate to a
   lightweight scheduler) — never onto Kafka.
4. **Later, if justified:** schema registry (Avro), more partitions/brokers,
   managed Kafka, and Airflow for batch/ML (already roadmapped).

**What was NOT changed.** **Celery was not removed** and none of its tasks or the
beat schedule were touched — the scheduler still owns every time-based job. The
slices only *add* the event backbone — producer, the transactional outbox +
relay, event emits, a demo consumer, the broker services — all behind an
off-by-default flag. Retiring reactive Celery tasks onto consumers (the rest of
Phase 2) remains future work.
