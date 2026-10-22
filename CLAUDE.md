# CLAUDE.md

Guidance for Claude Code when working in this repository.

## Session resume

To resume the planning/build session that created this project:

```bash
claude --resume 95946e35-5e86-4328-82e4-78bf6328475f
```

> This is the session ID for the original planning conversation. If `--resume`
> reports it cannot find the session (e.g. run from a different machine/user),
> run `claude --resume` with no ID to pick from the interactive list, or start
> fresh — `PLAN.md` holds the full context needed to continue.

## What this project is

**MortgagePine (mgeneral)** — an all-in-one platform for independent
mortgage agents / brokers to:

- Capture and manage **leads** (web forms, referrals, ad campaigns).
- Run a public **marketing website** (per-agent landing pages, rate/calculator
  widgets, lead-capture CTAs).
- Manage **clients** through the mortgage lifecycle (inquiry → pre-approval →
  application → underwriting → funded → post-close nurture).
- Automate **follow-up** (email/SMS sequences, task reminders, rate-review
  nudges) and track **pipeline / commissions**.

Full analysis, scope, data model, and phased roadmap live in **`PLAN.md`**.
Deployment, environments, and release process live in **`DEPLOY.md`**.

## Tech stack (as built — polyglot monorepo; see PLAN.md §5.3 for rationale)

- **Frontend — `apps/web`:** Next.js 16 (App Router) + React 19 + TS + Tailwind 4.
  A **pure frontend/BFF** — all data comes from the API via `src/lib/api.ts`.
  **UI: shadcn/ui** (Base UI primitives + CVA + lucide-react) in `src/components/ui`,
  neutral palette with an **indigo brand primary** (tokens in `globals.css`),
  dark mode via `next-themes` (class strategy), toasts via `sonner`. Use these
  components, not hand-rolled markup. Base UI composes with the **`render` prop**,
  not `asChild`.
- **Backend — `apps/api`:** **Python 3.12 / FastAPI**, SQLAlchemy 2 + Alembic,
  PostgreSQL. Owns the database and domain logic. Managed with **uv**.
- **Async tasks:** **Celery + Redis** (`app/workers/`). **Airflow** later for
  scheduled data/ML batch pipelines.
- **CMS — DB-backed (decided 2026-10-22):** per-broker site content lives in our
  own Postgres — editable `SiteBlock` sections (hero/about/services/testimonials/
  FAQ/CTA, JSON data) edited in-app (Settings → Public website) and served to the
  public site. Chosen over Sanity for cost at many-tenant scale, hard
  `organization_id` isolation, and one auth/backup/compliance surface. (`apps/cms`
  / Sanity is **not** used; the earlier plan is superseded — see PLAN.md §3.2.)
- **Doc extraction:** Anthropic API (Claude vision), Phase 6.
- **Auth (built, Phase 1):** FastAPI owns identity — bcrypt passwords + JWT
  (`/v1/auth/login|me|register`). The web stores the JWT in an **httpOnly cookie**
  (`mg_token`), `session.ts` validates it via `/auth/me`, and the `(dashboard)`
  layout gates `/app`. Login at `/app/login`. Demo: `owner@acme.test` / `password123`.
- **Hosting:** Vercel (web) + container host (API/worker/CMS) + Neon (Canadian
  region) + Redis + R2. See DEPLOY.md.

> **Prisma was removed** when the backend moved to Python — SQLAlchemy owns the
> schema now. `cacheComponents` is **off** in `apps/web/next.config.ts`.

## Project structure (monorepo)

- `apps/web/src/proxy.ts` — hostname → surface routing (marketing/app/tenant).
- `apps/web/src/app/{page,app/,sites/[domain]/}` — the three frontend surfaces.
- `apps/web/src/lib/{api,tenant,config,session}.ts` — API client + helpers.
- `apps/api/app/` — `main.py` (FastAPI), `models.py` (SQLAlchemy), `schemas.py`,
  `api/routes.py`, `services/qualification.py` (deterministic engine, Phase 5),
  `workers/` (Celery), `core/config.py`, `db/base.py`, `seed.py`.
- `apps/api/alembic/` — migrations. `apps/api/tests/` — pytest.
- `docker-compose.yml` — local Postgres + Redis.

Run steps are in `README.md` / `DEPLOY.md` §0. **Every tenant-owned query must
be scoped by `organization_id`** (enforce in the API service layer).

## Conventions

- Keep secrets in `.env.local` (never commit). See `DEPLOY.md` for the full
  env var list.
- Compliance matters: this domain touches PII and financial data. Do **not**
  log full SSNs, bank details, or credit data. See the Compliance section in
  `PLAN.md`.
- Prefer small, reviewable PRs aligned to the phases in `PLAN.md`.

## Key files

| File         | Purpose                                             |
|--------------|-----------------------------------------------------|
| `PLAN.md`    | Analysis, requirements, data model, phased roadmap  |
| `DEPLOY.md`  | Environments, deploy steps, env vars, rollback      |
| `CLAUDE.md`  | This file — orientation + resume ID                 |
