---
title: Deployment
sidebar_position: 12
---

# Deployment

The authoritative, always-current guide is **`DEPLOY.md`** at the repo root. This
page summarizes it.

## Target topology

| Component | Host |
|---|---|
| `apps/web` (Next.js) | **Vercel** (Hobby/free to start) |
| `apps/api` + Celery worker + beat | **container host** (Render / Railway / Fly) |
| PostgreSQL | **Neon** (Canadian region — PLAN.md §7.1) |
| Redis | managed (broker + result backend) |
| Object storage | **Cloudflare R2** |

**Free-first:** start with just **Local + Production** on free tiers; Vercel PR
previews cover most staging needs. `main` is always deployable; feature branch →
PR → preview → merge.

## Environments

| Env | Branch | URL (example) | Database |
|---|---|---|---|
| Local | any | `localhost:3000` | local Postgres / Neon |
| Preview | PRs | auto (Vercel) | branch/preview DB |
| Production | `main` | `app.mortgagepine.com` | production DB |

## Backend environment variables

Set in the API/worker host (see `apps/api/.env.example` for the full list):

| Var | Purpose |
|---|---|
| `DATABASE_URL` | Postgres (Canadian region in prod) |
| `REDIS_URL` | Celery broker/result backend |
| `CELERY_EAGER` | `true` runs tasks inline (dev only) |
| `JWT_SECRET` | **set a strong 32+ byte secret in every non-dev env** |
| `RESEND_API_KEY` / `EMAIL_FROM` | email (blank → console) |
| `ANTHROPIC_API_KEY` | Claude-vision extraction (blank → manual entry) |
| `R2_ACCOUNT_ID` / `R2_BUCKET` / `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` | document storage (blank → local filesystem) |
| `R2_ENDPOINT` / `R2_SIGNED_URL_TTL` | optional R2 overrides |
| `DOCUMENTS_ENCRYPTION_KEY` | optional Fernet key — encrypts docs at rest |

## Deploy steps (outline)

1. **Migrate**: run `alembic upgrade head` against the target database as part of
   the release.
2. **API/worker**: deploy the container(s); run a web process (uvicorn) and
   separate Celery **worker** + **beat** processes.
3. **Web**: Vercel builds `apps/web`; set `NEXT_PUBLIC`/API base env to the
   deployed API origin and the cookie/CORS origins accordingly.
4. **Rollback**: redeploy the previous image/commit; migrations are written to be
   reversible where practical (see `DEPLOY.md`).

:::info Switching to R2 in prod
No code change is needed — set the four `R2_*` vars (and optionally
`DOCUMENTS_ENCRYPTION_KEY`) and `services/storage.py` uses R2 with signed URLs.
Blank vars keep the local filesystem fallback.
:::
