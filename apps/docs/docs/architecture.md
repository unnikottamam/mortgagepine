---
title: Architecture
sidebar_position: 2
---

# Architecture

MortgagePine is a **polyglot monorepo**: a Python/FastAPI backend that owns the
database and domain logic, and a Next.js frontend that is a pure presentation /
BFF layer. They communicate over a versioned REST API (`/v1`).

```
                         ┌──────────────────────────────────────────┐
  Browser (3 surfaces)   │  apps/web  — Next.js 16 (App Router)       │
  ───────────────────▶   │  proxy.ts routes by hostname:              │
                         │    app.<root>   → /app/*   (dashboard)      │
                         │    <root>/www   → /*       (marketing)      │
                         │    <slug>.<root>→ /sites/*  (tenant site)   │
                         │                                            │
                         │  Server Components + Server Actions call →  │
                         └───────────────┬────────────────────────────┘
                                         │  src/lib/api.ts (typed client,
                                         │  JWT from httpOnly cookie)
                                         ▼  HTTP /v1/*
                         ┌──────────────────────────────────────────┐
                         │  apps/api  — FastAPI (Python 3.12)         │
                         │  routes → services → SQLAlchemy models     │
                         │  auth (JWT), qualification engine,         │
                         │  doc extraction, scheduling, lead intake   │
                         └───────┬───────────────────────┬────────────┘
                                 │                       │
                        ┌────────▼────────┐     ┌────────▼─────────┐
                        │  PostgreSQL     │     │  Celery + Redis   │
                        │  (SQLAlchemy +  │     │  (async tasks +   │
                        │   Alembic)      │     │   beat schedule)  │
                        └─────────────────┘     └──────────────────┘
                                                         │
                               ┌─────────────────────────┼──────────────┐
                               ▼                         ▼              ▼
                         Cloudflare R2           Resend (email)   Anthropic API
                         (documents, signed      console fallback  (Claude vision
                          URLs, encryption)       in dev           doc extraction)
```

## The three web surfaces

A single Next.js app serves three distinct experiences, selected in
`apps/web/src/proxy.ts` purely from the request hostname (no DB lookup on the
edge):

| Surface | Hostname | Rewrites to | Purpose |
|---|---|---|---|
| **Marketing** | `root` / `www.root` | `/*` | Platform marketing site |
| **Dashboard** | `app.<root>` | `/app/*` | The agent/admin CRM app |
| **Tenant site** | `<slug>.<root>` or a custom domain | `/sites/<key>/*` | Per-broker public site |

The proxy preserves the query string on rewrites (so `?status=NEW` etc. survive),
and the tenant pages themselves resolve the org from the slug/domain via the API.

## Multi-tenancy

Every tenant-owned row carries an `organization_id`. **Every tenant-scoped query
is filtered by `organization_id`**, enforced in the API (the `require_org` /
`require_admin` dependencies check the caller's org against the path). Public
endpoints (tenant site, booking, webhooks) resolve the org from the URL and are
gated by per-org tokens where they mutate data.

## Request flow (dashboard)

1. The browser loads an `/app/*` route. The `(dashboard)` route-group layout
   calls `getCurrentUser()` which validates the `mg_token` httpOnly cookie
   against `GET /v1/auth/me`; unauthenticated users are sent to `/app/login`.
2. Server Components fetch data through `src/lib/api.ts`, attaching the JWT from
   the cookie as a bearer token.
3. Mutations run as **Server Actions** that wrap the same API client, then call
   `revalidatePath(...)` so the UI reflects the change.
4. The FastAPI handler authorizes the org, runs domain logic in a service, reads
   / writes via SQLAlchemy, and (where relevant) records an **audit** entry and
   enqueues a **Celery** task.

## Asynchronous work

Celery (broker + result backend on Redis) runs anything off the request path:

- `extract_document` — Claude-vision extraction after an upload.
- `notify_new_lead` — instant auto-reply + agent alert.
- `process_sequences` (beat, every 60s) — advance drip/stage sequences.
- `send_meeting_reminders` (beat, every 300s) — 24h + configurable near-time
  reminders.

In local dev without a worker, `CELERY_EAGER=true` runs tasks inline.

## Design principle: self-contained & verifiable

Features that would otherwise require a third-party account are built behind env
config with a **working local/console fallback**, so the whole stack runs and is
testable with no external credentials:

- Email → logs to console when `RESEND_API_KEY` is blank.
- Document extraction → manual entry when `ANTHROPIC_API_KEY` is blank.
- Storage → local filesystem when the `R2_*` vars are blank.
- Calendar → provider-neutral iCalendar (ICS), not locked to Google.
