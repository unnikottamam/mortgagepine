---
title: Backend (apps/api)
sidebar_position: 1
---

# Backend — `apps/api`

FastAPI + SQLAlchemy 2 + PostgreSQL, managed with **uv**. It owns the database
and all domain logic; the web app is just a client.

## Layout

```
apps/api/app/
├── main.py              FastAPI app; mounts auth, routes, webhooks routers; /health
├── models.py            SQLAlchemy models (the data model)
├── schemas.py           Pydantic request/response models (+ phone/email validators)
├── seed.py              Dev seed data (demo org, owner, sample leads/deals)
├── api/
│   ├── auth.py          /v1/auth/login | me | register  (bcrypt + JWT)
│   ├── deps.py          get_current_user, require_org, require_admin
│   ├── routes.py        the bulk of /v1 endpoints
│   └── webhooks.py      /v1/webhooks/leads/{org}  (public lead intake)
├── core/
│   ├── config.py        pydantic-settings (env/.env) — Settings singleton
│   └── security.py      password hashing + JWT encode/decode
├── db/base.py           engine, SessionLocal, get_db dependency, Base
├── services/            domain logic (see below)
├── workers/
│   ├── celery_app.py    Celery app + beat schedule
│   └── tasks.py         async tasks
└── alembic/             migrations
```

## Layering

**routes → services → models.** Handlers stay thin: they authorize (`require_org`
/ `require_admin`), validate via Pydantic schemas, delegate to a service, and
shape the response. Business rules live in `services/`.

## Services

| Module | Responsibility |
|---|---|
| `qualification.py` | Deterministic affordability engine — GDS/TDS, stress test (MQR), LTV, down-payment tiers, CMHC premium → max mortgage. Versioned rules (`RULES_VERSION`). |
| `extraction.py` | Claude-vision document field extraction (guarded by `ANTHROPIC_API_KEY`; manual-entry fallback). |
| `income.py` | Derive annual income from **confirmed** documents (T4 > NOA > paystub). |
| `scheduling.py` | Timezone helpers, availability-slot generation, recurrence (DST-correct). |
| `ics.py` | RFC 5545 iCalendar generation (calendar feed + invites). |
| `email.py` | Email send via Resend; console fallback; supports attachments (.ics). |
| `templating.py` | `{{merge_field}}` rendering for templates/sequences. |
| `sequences.py` | Enroll contacts and advance drip/stage sequences. |
| `routing.py` | Lead auto-assignment (`pick_assignee`, least-loaded). |
| `lead_intake.py` | Normalize generic / Meta / Google webhook payloads into a Lead. |
| `storage.py` | Document storage — local or R2, signed URLs, encryption at rest. |
| `audit.py` | `record(...)` — append an audit-trail entry. |

## Auth

FastAPI owns identity. `POST /v1/auth/login` verifies a bcrypt hash and returns a
JWT (`sub`=user id, `org`=organization id). `get_current_user` decodes the bearer
token; `require_org(user, org_id)` enforces tenant isolation; `require_admin`
additionally requires `OWNER`/`ADMIN` (used by the audit log, webhook info).

The web stores the JWT in an **httpOnly cookie** (`mg_token`) and sends it as a
bearer token on server-side calls.

## Workers

`celery_app.py` wires Celery to Redis and defines the **beat** schedule;
`task_always_eager` follows `CELERY_EAGER` (inline execution in dev). Tasks
(`tasks.py`):

- `extract_document(doc_id)` — run extraction after upload.
- `notify_new_lead(lead_id)` — auto-reply + agent alert.
- `process_sequences()` — beat every 60s; send due sequence steps.
- `send_meeting_reminders()` — beat every 300s; 24h + near-time reminders.

## Migrations

Alembic. Conventions learned the hard way:

- Reused Postgres enum types: `postgresql.ENUM(..., create_type=False)`.
- New **NOT NULL** columns on existing rows: add nullable → backfill with
  `op.execute("UPDATE …")` → `alter_column(nullable=False)` (or an
  `add_column(..., server_default=…)`).

## Tests

`pytest` under `apps/api/tests/` — unit tests for the qualification engine,
scheduling, ICS, income, templating, lead intake, storage, and security. Run with
`uv run pytest -q`. Lint with `uv run ruff check app/ tests/`.
