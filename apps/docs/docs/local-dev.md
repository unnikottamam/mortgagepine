---
title: Local development
sidebar_position: 11
---

# Local development

## Prerequisites

- **Node.js** LTS (≥ 20) and **pnpm**
- **uv** (Python manager; pins Python 3.12)
- **Docker** (local Postgres + Redis)

## One-time setup & run

```bash
# 1. infra — Postgres + Redis
docker compose up -d

# 2. backend (apps/api)
cd apps/api
cp .env.example .env
uv sync
uv run alembic upgrade head          # create / migrate schema
uv run python -m app.seed            # demo tenant + data
uv run uvicorn app.main:app --reload --port 8000
# optional worker (or set CELERY_EAGER=true to run tasks inline):
uv run celery -A app.workers.celery_app worker -l info

# 3. frontend (apps/web) — in a new shell
cd apps/web
cp .env.example .env.local
pnpm install
pnpm dev
```

- Web: `http://localhost:3000` (marketing), `http://app.localhost:3000`
  (dashboard), `http://acme.localhost:3000` (a tenant site).
- API: `http://localhost:8000` — Swagger at `/docs`.
- **Demo login:** `owner@acme.test` / `password123` (org `dev-org`).

## Docs site (`apps/docs`)

```bash
cd apps/docs
pnpm install          # or: pnpm --filter @mgeneral/docs install
pnpm start            # dev server with hot reload
pnpm build            # static production build → build/
pnpm typecheck        # tsc
```

## Checks before committing

```bash
# backend
cd apps/api && uv run ruff check app/ tests/ && uv run pytest -q

# frontend
cd apps/web && pnpm typecheck && pnpm lint
pnpm build            # only when the dev server is stopped
```

:::tip Dev-server hygiene
- While `pnpm dev` is running, prefer `pnpm typecheck` / `pnpm lint`. Running a
  prod `pnpm build` concurrently can corrupt `.next` (404/500 on routes) — stop
  dev first, and `rm -rf .next` afterward.
- Smoke-test the API by starting uvicorn on a free port and stopping it when
  done; don't leave background servers running.
- A prod `pnpm build` also regenerates Next's global `PageProps`/`LayoutProps`
  types, so a bare `pnpm typecheck` after `rm -rf .next` may report those as
  missing until the next build.
:::

## Migrations

```bash
cd apps/api
uv run alembic revision --autogenerate -m "describe change"   # with Postgres up
# review the generated file (enum reuse, NOT NULL backfills), then:
uv run alembic upgrade head
```
