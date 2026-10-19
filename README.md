# MortgagePine (mgeneral)

A platform for mortgage brokers: lead capture, a **per-broker website**
(subdomain + custom domain), client/pipeline management, and an ML/data-pipeline
backend for document intelligence and mortgage qualification.

- **Analysis & roadmap:** [`PLAN.md`](./PLAN.md)
- **Deploy, environments, local run:** [`DEPLOY.md`](./DEPLOY.md)
- **Working in this repo (incl. session resume id):** [`CLAUDE.md`](./CLAUDE.md)
- **Full docs site (architecture, codebase, features, API):** `apps/docs` —
  `pnpm --filter @mgeneral/docs start` (Docusaurus)

## Architecture (polyglot monorepo)

```
apps/web/   Next.js 16 frontend (multi-tenant, SSR/SEO)   → :3000
apps/api/   Python/FastAPI backend + Celery (ML/pipelines) → :8000
apps/cms/   Sanity Studio (per-broker content)              → :3333  (to scaffold)
docker-compose.yml   Postgres + Redis (local infra)
```

Next.js is a pure frontend/BFF; **all data comes from the FastAPI API**. The
backend owns the database (SQLAlchemy + Alembic) and the domain logic, including
the deterministic qualification engine and the async document/credit/submission
pipelines. See `PLAN.md` §5.3 for why the backend is Python.

## Multi-tenant routing (frontend)

Resolved by hostname in `apps/web/src/proxy.ts`:

| Host                                   | Serves                         |
|----------------------------------------|--------------------------------|
| `mortgagepine.com`                         | Platform marketing             |
| `app.mortgagepine.com`                     | Agent dashboard / CRM          |
| `<slug>.mortgagepine.com` + custom domains | Each broker's public website   |

Locally: `localhost:3000`, `app.localhost:3000`, `acme.localhost:3000`.

## Quick start

See **DEPLOY.md §0** for the full recipe. In short:

```bash
docker compose up -d                               # Postgres + Redis
cd apps/api && cp .env.example .env && uv sync \
  && uv run alembic upgrade head && uv run python -m app.seed \
  && uv run uvicorn app.main:app --reload --port 8000
# new shell:
cd apps/web && cp .env.example .env.local && pnpm install && pnpm dev
```

## Checks

```bash
pnpm build:web                      # frontend build
cd apps/api && uv run pytest        # backend tests
cd apps/api && uv run ruff check .  # backend lint
```

## Status

**Phase 0 complete; Phase 1 started.** Monorepo; Next.js frontend with
multi-tenant routing (API-driven); FastAPI backend with models, Alembic, seed,
endpoints (incl. `/v1/qualify`) and Celery stubs. **Auth is in:** FastAPI
bcrypt+JWT with a login/me/register flow; the web keeps the JWT in an httpOnly
cookie and gates `/app` (login at `/app/login`; demo `owner@acme.test` /
`password123`). Next: pipeline board, contact timeline, tasks. See `PLAN.md` §8.
