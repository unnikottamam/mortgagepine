# apps/cms — Strapi (headless CMS)

Manages per-broker **website content** (landing pages, hero/testimonial blocks,
SEO fields), kept separate from transactional app data (which lives in the
FastAPI backend / Postgres). Scaffolded in Phase 3.

## Scaffold it

From the repo root, with Postgres running (`docker compose up -d`):

```bash
cd apps
npx create-strapi-app@latest cms --quickstart=false \
  --dbclient=postgres --dbhost=localhost --dbport=5432 \
  --dbname=mgeneral_cms --dbusername=mgeneral --dbpassword=mgeneral
```

Then:
- Create a `mgeneral_cms` database (Strapi keeps its own schema — do **not**
  mix it with the API's tables).
- Model content types per tenant (scope by an `organization` field/relation).
- The Next.js frontend reads published content via `NEXT_PUBLIC_CMS_URL`
  (see `apps/web/.env.example`).

> Why Strapi: most widely adopted open-source headless CMS — large community,
> plugins, and talent pool. See `PLAN.md` §5.3.
