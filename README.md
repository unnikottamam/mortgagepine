# MortgageGeneral (mgeneral)

An all-in-one platform for mortgage brokers: lead capture, a **per-broker
website** (subdomain + custom domain), and client/pipeline management.

- **Analysis & roadmap:** [`PLAN.md`](./PLAN.md)
- **Deploy & environments:** [`DEPLOY.md`](./DEPLOY.md)
- **Working in this repo (incl. session resume id):** [`CLAUDE.md`](./CLAUDE.md)

## Stack

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS 4 ·
Prisma 6 + PostgreSQL · pnpm. Everything targets **free tiers** to start
(see `PLAN.md` §5.1).

## Multi-tenant routing

One deployment serves three surfaces, resolved by hostname in `src/proxy.ts`:

| Host                    | Serves                         | Route folder          |
|-------------------------|--------------------------------|-----------------------|
| `mgeneral.app`          | Platform marketing site        | `src/app/page.tsx`    |
| `app.mgeneral.app`      | Agent dashboard / CRM          | `src/app/app/`        |
| `<slug>.mgeneral.app` + custom domains | Each broker's public website | `src/app/sites/[domain]/` |

Locally, use `localhost:3000`, `app.localhost:3000`, and
`acme.localhost:3000` (subdomains of `localhost` resolve in modern browsers).

## Getting started

```bash
pnpm install
cp .env.example .env.local          # set DATABASE_URL (local Postgres or Neon)
pnpm db:migrate                     # create the schema
pnpm db:seed                        # demo tenant "Acme Mortgage" (acme.localhost)
pnpm dev                            # http://localhost:3000
```

The app boots even before the database is connected (pages degrade gracefully);
connect Postgres to see real data and resolve tenant sites.

## Scripts

| Script             | Purpose                              |
|--------------------|--------------------------------------|
| `pnpm dev`         | Dev server                           |
| `pnpm build`       | Production build                     |
| `pnpm typecheck`   | `tsc --noEmit`                       |
| `pnpm lint`        | ESLint                               |
| `pnpm db:migrate`  | Create/apply a dev migration         |
| `pnpm db:seed`     | Seed the demo tenant                 |
| `pnpm db:studio`   | Prisma Studio (inspect the DB)       |

## Status

**Phase 0 (foundation) complete:** scaffold, data model, multi-tenant routing,
dashboard + tenant-site shells, lead-capture server action, provider adapters,
seed. Auth (Auth.js) is wired in Phase 1 — see `PLAN.md` §8.
