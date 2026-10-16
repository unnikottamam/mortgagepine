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

**MortgageGeneral (mgeneral)** — an all-in-one platform for independent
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

## Tech stack (as built — see PLAN.md for rationale)

- **Framework:** Next.js 16 (App Router) + React 19 + TypeScript + Tailwind 4.
- **Backend:** server actions / API routes; PostgreSQL via **Prisma 6**.
- **Package manager:** pnpm.
- **Auth:** Auth.js (NextAuth) with role-based access — **wired in Phase 1**;
  `src/lib/session.ts` is a dev placeholder until then.
- **Email:** Resend (free tier). **SMS (Twilio) is deferred** — see PLAN.md §5.1.
- **Hosting:** Vercel (Hobby) + Neon Postgres + Cloudflare R2. See DEPLOY.md.

> Prisma is pinned to **6.19.3** on purpose: Prisma 7 requires driver adapters +
> `prisma.config.ts`. Revisit upgrading once the data layer is settled.
> `cacheComponents` is **off** in `next.config.ts` so DB-backed pages render
> dynamically without extra ceremony.

## Project structure

- `src/proxy.ts` — hostname → surface routing (Next 16 renamed middleware→proxy).
- `src/app/page.tsx` — platform marketing site (root domain).
- `src/app/app/` — agent dashboard / CRM (`app.<root>`).
- `src/app/sites/[domain]/` — each broker's public website (subdomain / custom domain).
- `src/lib/` — `db.ts` (Prisma singleton), `tenant.ts` (host resolution),
  `config.ts` (ROOT_DOMAIN), `session.ts` (auth placeholder),
  `adapters/` (email, sms — swappable providers).
- `prisma/schema.prisma`, `prisma/seed.ts` — data model + demo tenant.

Run steps and scripts are in `README.md`. **Every tenant-owned query must be
scoped by `organizationId`** (multi-tenancy — see PLAN.md §5–§7).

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
