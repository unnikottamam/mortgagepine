# apps/cms — Sanity Studio (headless CMS)

Manages per-broker **website content** (landing pages, hero/testimonial blocks,
SEO fields), kept separate from transactional app data (which lives in the
FastAPI backend / Postgres). Scaffolded in Phase 3.

Why Sanity: flexible structured content, strong Next.js DX, embeddable Studio,
and multi-tenant-friendly economics — all brokers live in **one dataset**,
scoped by an `organization` field (no per-site billing). See `PLAN.md` §5.3.

## Scaffold it

From `apps/cms`:

```bash
npm create sanity@latest -- --project-plan free --template clean \
  --create-project "MortgagePine" --dataset production
```

Then model content types, each carrying an `organization` string/reference so a
broker only sees and edits their own content:

- `page` — slug, title, SEO, ordered `blocks[]`
- blocks: `hero`, `calculator`, `testimonial`, `contactForm`, `richText`
- `organization` — the tenant key (matches `organizations.slug` in Postgres)

**Field validation:** any email field uses Sanity's `Rule.email()`; any phone
field validates the Canadian format with
`Rule.regex(/^\+1 \(\d{3}\) \d{3}-\d{4}$/, { name: "phone" })` to match the rest
of the app (`+1 (XXX) XXX-XXXX`). Keep these consistent with `apps/web/src/lib/format.ts`
and the API validators in `apps/api/app/schemas.py`.

## How the frontend consumes it

The Next.js app reads **published** content via the Sanity client using the
public env vars in `apps/web/.env.example`:

```
NEXT_PUBLIC_SANITY_PROJECT_ID
NEXT_PUBLIC_SANITY_DATASET
SANITY_API_READ_TOKEN            # only if querying drafts/private content
```

Query pattern (GROQ), always tenant-scoped:

```groq
*[_type == "page" && organization == $org && slug.current == $slug][0]
```

The Studio can run standalone (`sanity dev` on :3333) or be embedded in the Next
app at `/studio`. Deploy with `sanity deploy`.
