# DEPLOY.md — Deployment & Environments

How to run, configure, and ship **MortgageGeneral (mgeneral)**.
See `PLAN.md` for architecture and `CLAUDE.md` for orientation.

> This is the target deploy process for the planned stack (Next.js + Postgres on
> Vercel). It is written **first** so every phase ships against a known target.
> As the app is scaffolded, keep commands here in sync with reality.

---

## 1. Environments

| Env         | Branch     | URL (example)                 | Database            |
|-------------|------------|-------------------------------|---------------------|
| Local       | any        | http://localhost:3000         | local Postgres/Neon |
| Preview     | PRs        | auto (Vercel preview URL)     | branch/preview DB   |
| Production  | `main`     | app.mgeneral.app              | production DB       |

> **Free-first:** start with just **Local + Production** on free tiers (Vercel
> Hobby + Neon free). Add a dedicated paid **Staging** environment only when the
> project outgrows free limits — Vercel PR previews cover most staging needs for
> now. See `PLAN.md` §5.1.

Rule: `main` is always deployable. Feature branches → PR → preview → merge.

---

## 2. Prerequisites

- Node.js LTS (>= 20) and `pnpm` (or npm).
- PostgreSQL 15+ (local Docker, Neon, or Supabase).
- Accounts (all free tier to start): **Vercel** (Hobby), **Neon** (Postgres),
  **Resend** (email), **Cloudflare R2** (storage), **Google Cloud** (OAuth for
  Calendar/Gmail), **Sentry** (errors).
- **Twilio (SMS) is deferred** — skip until SMS is funded (see `PLAN.md` §5.1).

---

## 3. Environment variables

Create `.env.local` for local dev; set the same keys in Vercel project settings
for Preview/Staging/Production. **Never commit secrets.**

```dotenv
# Core
DATABASE_URL=postgresql://user:pass@host:5432/mgeneral
NEXTAUTH_URL=http://localhost:3000
NEXTAUTH_SECRET=            # openssl rand -base64 32
APP_ENV=development         # development | staging | production

# Email (Resend — free tier)
RESEND_API_KEY=

# SMS (Twilio) — DEFERRED, no free tier. Leave blank until SMS is funded.
# TWILIO_ACCOUNT_SID=
# TWILIO_AUTH_TOKEN=
# TWILIO_FROM_NUMBER=

# Storage (Cloudflare R2 — S3-compatible, free tier)
S3_ENDPOINT=                # R2 endpoint, e.g. https://<acct>.r2.cloudflarestorage.com
S3_BUCKET=
S3_ACCESS_KEY_ID=
S3_SECRET_ACCESS_KEY=

# Google connectors (Calendar + Gmail OAuth)
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=

# Background jobs (if using Inngest)
INNGEST_EVENT_KEY=
INNGEST_SIGNING_KEY=

# Document extraction (Claude vision) — Phase 6
ANTHROPIC_API_KEY=

# Credit bureau (Canada) — Phase 7, REGULATED. Blank until agreement is in place.
# CREDIT_BUREAU_PROVIDER=        # equifax-ca | transunion-ca | aggregator
# CREDIT_BUREAU_CLIENT_ID=
# CREDIT_BUREAU_SECRET=

# Lender origination network — Phase 7, REGULATED. Blank until partnered.
# LENDER_NETWORK_PROVIDER=
# LENDER_NETWORK_API_KEY=
```

Keep a committed, value-less `.env.example` mirroring these keys.

> **Data residency (Canada):** for the credit/document path (Phases 6–7), host
> the DB, object storage, and processing in a **Canadian region**, and confirm a
> DPA/consent covers sending document images to the Anthropic API. See
> `PLAN.md` §7.1. This may rule out some free tiers — choose region first.

---

## 4. Local development

```bash
pnpm install
cp .env.example .env.local        # then fill in secrets
pnpm prisma migrate dev           # apply migrations to local DB
pnpm prisma db seed               # optional: seed demo data
pnpm dev                          # http://localhost:3000
```

Useful:
```bash
pnpm prisma studio                # inspect DB
pnpm lint && pnpm typecheck       # before pushing
pnpm test                         # run tests
```

---

## 5. Database migrations

- Dev: `pnpm prisma migrate dev --name <change>` (creates + applies).
- Deploy: `pnpm prisma migrate deploy` runs **automatically** in the build/
  release step for staging and production (never `migrate dev` in prod).
- Review every generated migration in the PR. Back up production before
  destructive migrations.

---

## 6. Deploy — Vercel (recommended)

1. Import the repo into Vercel; set **root** to the app.
2. Add all env vars (§3) per environment (Preview / Production).
3. Set build & release:
   - Install: `pnpm install`
   - Build: `pnpm build`
   - Post-deploy / release: `pnpm prisma migrate deploy`
4. Map branches: `main` → Production, `staging` → its own deployment.
5. Configure custom domains and HTTPS.
6. Add cron jobs (Vercel Cron) for scheduled automations (drip steps,
   rate-review reminders).

**Flow:** push branch → open PR → Vercel preview + checks → review → merge to
`main` → auto-deploy to production (migrations run in release step).

---

## 7. Deploy — Docker (self-host alternative)

```bash
docker build -t mgeneral:latest .
docker run --env-file .env.production -p 3000:3000 mgeneral:latest
```
Run `prisma migrate deploy` as a release step before starting the container.
Front with a reverse proxy (Nginx/Caddy) terminating TLS.

---

## 8. Pre-deploy checklist

- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test` pass.
- [ ] New env vars added to Vercel **and** `.env.example`.
- [ ] Migrations reviewed; prod backup taken if destructive.
- [ ] No secrets or PII in code/logs (see Compliance in `PLAN.md`).
- [ ] Smoke test on preview: sign in, create lead, move deal stage.

---

## 9. Post-deploy verification

- App loads; auth works; a test lead submission creates a Contact.
- Emails/SMS send in staging (use test numbers/addresses).
- Scheduled jobs registered and firing.
- Error tracking (e.g. Sentry) receiving events.

---

## 10. Rollback

- **Vercel:** promote the previous good deployment (instant).
- **Database:** restore from the pre-deploy backup; forward-fix migrations
  rather than rolling them back when possible.
- Communicate downtime; keep an incident note.

---

## 11. Monitoring & ops (set up early)

- Error tracking: Sentry.
- Uptime checks on `app.mgeneral.app` and key API routes.
- Log aggregation (scrubbed of PII).
- Scheduled DB backups + periodic restore test.
