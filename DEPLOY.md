# DEPLOY.md — Deployment & Environments

How to run, configure, and ship **MortgagePine (mgeneral)**.
See `PLAN.md` for architecture and `CLAUDE.md` for orientation.

> Target stack (revised 2026-10-16): **monorepo** — Next.js frontend (Vercel),
> Python/FastAPI backend + Celery worker (container host), Sanity CMS (managed,
> SaaS), Postgres (Neon), Redis. Keep commands here in sync as things are built.

---

## 0. Monorepo layout & local dev

```
mgeneral/
  apps/web/     Next.js frontend            → http://localhost:3000
  apps/api/     Python/FastAPI + Celery      → http://localhost:8000
  apps/cms/     Sanity Studio (content)      → http://localhost:3333  (to scaffold)
  docker-compose.yml   Postgres + Redis (local infra)
```

**Run it locally** (needs Node+pnpm, uv, Docker):

```bash
# 1. infra
docker compose up -d                 # Postgres + Redis

# 2. backend (apps/api)
cd apps/api
cp .env.example .env
uv sync
uv run alembic upgrade head          # create schema (after first migration exists)
uv run python -m app.seed            # demo tenant
uv run uvicorn app.main:app --reload --port 8000
uv run celery -A app.workers.celery_app worker -l info   # (separate shell; processes document extraction)
# ...or skip the worker in dev by setting CELERY_EAGER=true (tasks run inline).

# 3. frontend (apps/web)
cd apps/web && cp .env.example .env.local && pnpm install && pnpm dev
```

> First migration: `cd apps/api && uv run alembic revision --autogenerate -m init`
> (with Postgres up), review it, then `alembic upgrade head`.

---

## 1. Environments

| Env         | Branch     | URL (example)                 | Database            |
|-------------|------------|-------------------------------|---------------------|
| Local       | any        | http://localhost:3000         | local Postgres/Neon |
| Preview     | PRs        | auto (Vercel preview URL)     | branch/preview DB   |
| Production  | `main`     | app.mortgagepine.com              | production DB       |

> **Free-first:** start with just **Local + Production** on free tiers (Vercel
> Hobby + Neon free). Add a dedicated paid **Staging** environment only when the
> project outgrows free limits — Vercel PR previews cover most staging needs for
> now. See `PLAN.md` §5.1.

Rule: `main` is always deployable. Feature branches → PR → preview → merge.

---

## 2. Prerequisites

- Node.js LTS (>= 20) and `pnpm`; **uv** (Python manager, pins Python 3.12);
  **Docker** (local Postgres + Redis).
- Hosting accounts: **Vercel** (frontend, free Hobby); a **container host** for
  the API/worker/CMS (**Render / Railway / Fly** — free tiers are thin and
  sleep); **Neon** Postgres (Canadian region — see `PLAN.md` §7.1).
- Service accounts (free to start): **Resend** (email), **Cloudflare R2**
  (storage), **Sentry** (errors), **Anthropic** (Claude vision; pay-per-use).
- **Deferred/regulated:** Twilio (SMS, §5.1); credit bureau + lender network
  (Phase 7, contracts required).

---

## 3. Environment variables

Env vars are now **split per app** — see `apps/web/.env.example` and
`apps/api/.env.example` (both committed, value-less). **Never commit secrets.**
The frontend holds no DB or provider secrets; the backend owns them.

**`apps/web` (Next.js frontend) — set in Vercel:**
```dotenv
NEXT_PUBLIC_ROOT_DOMAIN=mortgagepine.com
API_URL=https://api.mortgagepine.com          # FastAPI base (server-side)
NEXT_PUBLIC_CMS_URL=https://cms.mortgagepine.com
APP_ENV=production
```

**`apps/api` (FastAPI backend + worker) — set on the container host:**
```dotenv
APP_ENV=production
DATABASE_URL=postgresql+psycopg://user:pass@host:5432/mgeneral   # Canadian region
REDIS_URL=redis://host:6379/0
RESEND_API_KEY=
ANTHROPIC_API_KEY=                        # Claude vision (Phase 6)
# Storage (Cloudflare R2 — S3-compatible). Blank => local filesystem fallback.
R2_ACCOUNT_ID=
R2_BUCKET=
R2_ACCESS_KEY_ID=
R2_SECRET_ACCESS_KEY=
# R2_ENDPOINT=                     # optional override; else derived from account id
# R2_SIGNED_URL_TTL=900            # presigned download lifetime (seconds)
# DOCUMENTS_ENCRYPTION_KEY=        # base64 Fernet key; encrypts files at rest, API-proxied downloads
# Google connectors (Calendar + Gmail OAuth)
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
# SMS (Twilio) — DEFERRED (§5.1). Credit bureau + lender — Phase 7, blank until contracted.
# CREDIT_BUREAU_PROVIDER=  LENDER_NETWORK_PROVIDER=
```

> **Data residency (Canada):** for the credit/document path (Phases 6–7), host
> the DB, object storage, and processing in a **Canadian region**, and confirm a
> DPA/consent covers sending document images to the Anthropic API. See
> `PLAN.md` §7.1. This may rule out some free tiers — choose region first.

---

## 4. Local development

See **§0** for the full run recipe (infra → API → frontend). Quick checks:
```bash
pnpm build:web                              # frontend build
cd apps/api && uv run pytest                # backend tests
cd apps/api && uv run ruff check .          # backend lint
```

---

## 5. Database migrations (Alembic — owned by `apps/api`)

- Create: `cd apps/api && uv run alembic revision --autogenerate -m "<change>"`
  (Postgres must be up). **Review the generated file** before applying.
- Apply (all envs): `uv run alembic upgrade head`. In prod this runs as a
  **release step** before the new API starts. Never autogenerate against prod.
- Back up production before destructive migrations.

---

## 6. Deploy — frontend on Vercel

1. Import the repo; set the Vercel project **root to `apps/web`**.
2. Add the `apps/web` env vars (§3), incl. `API_URL` pointing at the deployed API.
3. Build: `pnpm install && pnpm build` (Vercel detects Next.js).
4. Map `main` → Production; PRs get preview URLs.
5. Configure the root + wildcard (`*.mortgagepine.com`) domains and custom domains.

**Flow:** push → PR → Vercel preview → merge to `main` → auto-deploy.

### 6.1 Per-brokerage custom domains

The app already routes by host: `proxy.ts` resolves a non-root host to a tenant,
and the API matches `Organization.custom_domain` (set by an admin in
Settings → Brokerage). The remaining steps are DNS + TLS at the host:

1. Admin sets the domain in-app (e.g. `acmemortgage.ca`).
2. Broker points DNS at us — `CNAME` (or `A`/`ALIAS` for an apex) to the Vercel
   target, per Vercel's "Add Domain" instructions.
3. **Add the domain to the Vercel project** (API: `POST /v10/projects/{id}/domains`)
   so Vercel issues the TLS cert automatically. This can be automated: on save,
   call the Vercel Domains API with the entered domain.
4. Verify: `https://acmemortgage.ca` serves that brokerage's site.

### 6.2 Per-agent custom domains

Agents can point their **own** domain at their site (e.g. `danasmortgages.ca`).
An agent sets it in Settings → My profile → *Your own domain*
(`User.custom_domain`, normalized + unique). Resolution is DB-driven, not in the
Edge proxy: `GET /v1/tenants/resolve/{host}` returns `{org_key, agent_slug}`, and
the tenant surface serves the agent's site at the domain **root** — home at `/`,
extra pages at `/p/<slug>` — instead of the brokerage. DNS + TLS steps are the
same as §6.1 (point DNS at us, add the domain to the Vercel project for the cert).

---

## 7. Deploy — backend + worker + CMS (container host)

The FastAPI API and the Celery worker are **long-running services** — deploy to
Render / Railway / Fly (not Vercel). Each as its own service:

- **API:** `uv run uvicorn app.main:app --host 0.0.0.0 --port $PORT`; release
  step `uv run alembic upgrade head`.
- **Worker:** `uv run celery -A app.workers.celery_app worker -l info`
  (same image/env, no public port).
- **CMS (Sanity):** content is hosted by Sanity (SaaS, no container). Deploy the
  Studio with `sanity deploy` (or embed it in the Next app at `/studio`).
- Provision **managed Postgres (Neon, Canadian region)** and **Redis**; point
  `DATABASE_URL` / `REDIS_URL` at them.
- Front with the platform's TLS; restrict CORS to the frontend origins.

> Free tiers here sleep/cold-start — fine for dev, size up for production.
> Dockerfiles for `apps/api` are added with the first container deploy.

---

## 8. Pre-deploy checklist

- [ ] Web: `pnpm build:web` green. API: `uv run pytest` + `uv run ruff check .` pass.
- [ ] New env vars added to the right host **and** the app's `.env.example`.
- [ ] Alembic migration reviewed; prod backup taken if destructive.
- [ ] No secrets or PII in code/logs (see Compliance in `PLAN.md`).
- [ ] Smoke test: frontend loads, `/health` 200, create lead, dashboard counts.

---

## 9. Post-deploy verification

- App loads; auth works; a test lead submission creates a Contact.
- Emails/SMS send in staging (use test numbers/addresses).
- Scheduled jobs registered and firing.
- Error tracking (e.g. Sentry) receiving events.

---

## 10. Rollback

- **Frontend (Vercel):** promote the previous good deployment (instant).
- **API/worker/CMS (container host):** redeploy the previous image/release.
- **Database:** restore from the pre-deploy backup; forward-fix migrations
  rather than rolling them back when possible.
- Communicate downtime; keep an incident note.

---

## 11. Monitoring & ops (set up early)

- Error tracking: Sentry (frontend **and** FastAPI).
- Uptime checks on the frontend, the API `/health`, and the worker's liveness.
- Celery/queue monitoring (task failures, backlog).
- Log aggregation (scrubbed of PII).
- Scheduled DB backups + periodic restore test.
