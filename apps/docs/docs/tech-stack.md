---
title: Tech stack
sidebar_position: 3
---

# Tech stack

A polyglot monorepo managed with **pnpm workspaces** (JS apps) and **uv** (the
Python API).

## Frontend — `apps/web`

| Area | Choice |
|---|---|
| Framework | **Next.js 16** (App Router) + **React 19** |
| Language | TypeScript |
| Styling | **Tailwind CSS 4** |
| UI kit | **shadcn/ui** — Base UI primitives + CVA + `lucide-react` |
| Theming | neutral palette, **indigo** brand primary; dark mode via `next-themes` (class strategy) |
| Toasts | `sonner` |
| Role | **Pure frontend / BFF** — all data comes from the API via `src/lib/api.ts` |

:::tip Base UI composition
shadcn here is built on **Base UI**, which composes with the **`render` prop**,
_not_ `asChild`. e.g. `<Button render={<a href="…" />}>`.
:::

## Backend — `apps/api`

| Area | Choice |
|---|---|
| Language | **Python 3.12** |
| Framework | **FastAPI** |
| ORM / migrations | **SQLAlchemy 2** + **Alembic** |
| Database | **PostgreSQL** (Canadian region in prod) |
| Package manager | **uv** |
| Auth | FastAPI-owned — **bcrypt** password hashing + **JWT** (PyJWT) |
| Validation | **Pydantic v2** (schemas) + `pydantic-settings` (config) |

## Async & scheduling

| Area | Choice |
|---|---|
| Task queue | **Celery** |
| Broker / backend | **Redis** |
| Scheduled jobs | **Celery beat** (sequences, reminders) |
| Later | Airflow for batch data/ML pipelines |

## External services (all optional in dev)

| Service | Used for | Fallback when unset |
|---|---|---|
| **Cloudflare R2** | document storage + signed URLs | local filesystem |
| **Resend** | transactional email | logs to console |
| **Anthropic API** (Claude vision) | document field extraction | manual entry |
| **Sanity** (planned) | per-broker CMS content | native DB content |

## Hosting (target)

- **Vercel** — `apps/web`.
- **Container host** — API + Celery worker + beat.
- **Neon** (Canadian region) — Postgres.
- **Upstash/managed Redis** — broker.
- **Cloudflare R2** — object storage.

## Docs — `apps/docs`

This site: **Docusaurus 3** (classic preset, TypeScript), docs-only mode.

## Repository layout

```
mgeneral/
├── apps/
│   ├── web/     Next.js app (marketing, dashboard, tenant sites)
│   ├── api/     FastAPI backend (DB, domain, workers)
│   ├── cms/     Sanity (planned)
│   └── docs/    This Docusaurus site
├── PLAN.md      Analysis, requirements, data model, phased roadmap
├── DEPLOY.md    Environments, deploy steps, env vars, rollback
├── CLAUDE.md    Orientation + session resume id
└── docker-compose.yml   Local Postgres + Redis
```
