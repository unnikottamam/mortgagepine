# MortgagePine — Analysis & Project Plan

_Last updated: 2026-10-16_

A platform for independent mortgage agents and small brokerages to generate
leads, run their web presence, and manage clients from first touch to funded
loan and beyond.

---

## 1. Problem & goals

Mortgage agents today juggle a patchwork of tools: a generic website builder, a
spreadsheet of leads, a separate email tool, sticky-note reminders, and a CRM
that isn't built for the mortgage lifecycle. Deals and follow-ups slip through
the cracks, and compliance is handled ad hoc.

**Goals**

1. **Never lose a lead** — every inquiry is captured, routed, and followed up.
2. **One system of record** — contacts, deals, documents, and communication in
   one place, structured around the mortgage lifecycle.
3. **Professional web presence** — fast per-agent sites with calculators and
   lead-capture that feed directly into the CRM.
4. **Automate the busywork** — follow-up sequences, task reminders, rate-review
   nudges, status updates to clients.
5. **Visibility** — pipeline, conversion, and commission reporting.
6. **Compliant by default** — PII handled safely; audit trail on sensitive data.

**Non-goals (for now)**

- Not a loan origination system (LOS) or underwriting engine — we **integrate**
  with those, we don't replace them.
- Not a credit-pull or direct lender-submission tool in v1.

---

## 2. Users & roles

**Tenant roles** (within one brokerage; `Role` enum = OWNER | ADMIN | AGENT):

| Role            | Needs                                                            |
|-----------------|-----------------------------------------------------------------|
| **Owner / principal** | Full brokerage admin + the supervision/compliance oversight the regulator requires: always sees **all** agents' leads/clients/deals. |
| **Admin**       | Manage agents, assign/route leads, view team reports, billing, brokerage settings. Same full visibility as Owner. |
| **Agent**       | Own leads/clients, pipeline, calendar, send comms, their site.  |
| **Client**      | (Light portal) upload docs, see status, book calls, e-sign.     |
| **System**      | Automations, webhooks, scheduled jobs.                          |

**Platform operator (separate plane).** MortgagePine staff — a cross-tenant
role (`User.is_platform_admin`), deliberately **not** a brokerage role and never
assignable from a tenant's UI. Gated by `require_platform`; powers the `/platform`
console (list/provision brokerages, audited "enter brokerage" impersonation). A
brokerage Owner can never reach it (403). Rationale: see the research in the
`access-model` note — never model platform staff as a high-tier tenant user.

**Agent data-visibility policy.** `Organization.agent_data_scope` ∈ `own` | `org`
(default `own`). In `own`, a non-admin agent sees only the leads/clients/deals/
meetings/tasks they own (and their own dashboard, reports, activity feed); `org`
runs a shared book. Owners/admins always see everything — Canadian brokerages
(FSRA O. Reg. 188/08, BCFSA/RECA/AMF) must supervise all agents' files, so this
is **not** a toggle for them. Central rule: `deps.agent_sees_all(user, org)`.

---

## 3. Core features (by area)

### 3.1 Leads
- Multi-source capture: website forms, landing pages, referral links, CSV
  import, and ad-platform webhooks (Facebook/Google Lead Ads).
- Lead routing & assignment (round-robin, by territory, or manual).
- Lead scoring (loan amount, timeline, pre-qual answers).
- Deduplication & merge.
- Instant-response automation (auto-reply email/SMS + agent alert).
- Source attribution for ROI reporting.

### 3.2 Website / marketing
- Marketing site + per-agent landing pages (branding, photo, license #, NMLS).
- Embeddable widgets: **mortgage calculator**, **affordability estimator**,
  **rate-quote request**, contact/apply form.
- ✅ **Public broker site** (`sites/[domain]`): branded header (logo + headshot),
  affordability estimator, a **mortgage-calculators section** (payment / land
  transfer / first-time-buyer GST rebate — the public `/v1/calc/*` engines), a
  booking widget and a callback form — **every tool captures a lead** (tagged by
  source). Compliance footer discloses the brokerage name + licence #.
- ✅ **Editable content blocks (DB-backed CMS)**: reorderable sections (hero,
  about, services, testimonials, FAQ, CTA) stored in our own Postgres
  (`SiteBlock`, JSON data), edited in-app (Settings → Public website), served to
  the public site. **Decision:** keep content in our DB rather than Sanity —
  cheaper at many-tenant scale, hard `organization_id` isolation, one
  auth/backup/compliance surface (supersedes CLAUDE.md's "Sanity" note).
- ✅ **SEO:** per-broker JSON-LD (schema.org FinancialService — name, licence,
  areaServed, social `sameAs`), and host-aware `robots.txt` + `sitemap.xml`
  (public sites indexable; `/app` + `/login` disallowed).
- ✅ **Per-broker blog** (`BlogPost`, DB-backed): in-app editor (Settings → Blog,
  publish toggle), public `sites/[domain]/blog` + `/blog/[slug]` with SEO
  metadata, posts added to the per-host sitemap.
- ✅ **"View public site" links in the dashboard** — Public website tab shows the
  brokerage's public URL + clickable links to each individual page (home, blog,
  every published post), via `config.publicSiteUrl(slug)` (`OrgSettings.slug`).
- ✅ **Individual agent sites** — each agent gets their own page at
  `<brokerage>/team/<slug>` with the same editable blocks + a profile header,
  gated by `allow_agent_branding`; `/team` index; edited in Settings → My profile.
- ✅ **Per-site theme** — a `theme` JSON on org + agent (accent colour applied via
  a `--primary` override) so brokerage and each agent site can look different.
  (Per-block style variants are a clean future extension.)
- ✅ **Custom domains (brokerage + agent)** — a brokerage admin sets
  `Organization.custom_domain`; an agent sets their own `User.custom_domain`
  (Settings → My profile). `GET /v1/tenants/resolve/{host}` maps a host to a
  brokerage or an agent; an agent domain serves that agent's site at the root
  (home `/`, pages `/p/<slug>`). DNS/TLS in DEPLOY.md §6.1–6.2.
- ✅ **Block library + modern design** — 10 section kinds (hero, about, services,
  stats, steps, testimonials, faq, logos, contact, cta) with an "eyebrow", cards,
  gradient hero and per-site accent; the same editor serves brokerage + agent sites.
- ✅ **Visual website builder** — a real drag-and-drop builder (Puck,
  `@puckeditor/core`, MIT; DB-backed, no CMS) at `/app/site-builder`. Page stored
  as JSON in `SitePage`; public home renders it server-side (falls back to blocks).
  Every brokerage + agent site **starts from a modern, personalized template,
  published by default** (`services/site_templates.py`). **Images**: upload
  assets (`SiteAsset`, R2) for hero backgrounds, per-card images, a standalone
  Image block and a **carousel/slider** (Puck `ImageField` + `/api/site-asset*`).
- ✅ **Multi-page sites + full basic-page set** — every brokerage starts with
  **Home + About + Services + Contact**, every agent with **Home + About +
  Contact**, all published and personalized (`services/site_templates.py`
  `brokerage_pages` / `agent_pages`, provisioned idempotently by
  `services/site_provision.py`). New accounts get the set at creation; **existing
  accounts are backfilled** by migration `c1a7e4b82f93` (and lazily on first
  builder open). Owners can still add/rename/delete pages (page-manager tabs).
  Brokerage extra pages render at `/p/<slug>`, agent pages at
  `/team/<agent>/<slug>`; a `SiteNav` links published pages; `home` can't be
  deleted. Agent builder at `/app/my-site` (gated by `branding_enabled`).
- ✅ **Modern design + animations** — the Puck component library (hero,
  feature-split, services, stats, steps, team, testimonials, FAQ accordion, CTA,
  contact, image, carousel) uses gradients, pill CTAs (with an optional link
  field — starter CTAs point at the contact page), hover-lift cards and a
  native `<details>` FAQ accordion. Public sections fade/slide in on scroll via
  `Reveal` (IntersectionObserver, SSR-visible for SEO, `prefers-reduced-motion`
  safe).
- ✅ **Live calculator/estimator blocks** — draggable "Mortgage calculators" and
  "Affordability estimator" blocks (editor placeholder → real lead-capturing
  widget on the published site via `PuckRender` + shared `public-actions`); work
  on any brokerage or agent page.
- ✅ **Columns layout + per-block tone** — a 2/3/4-column block and a
  Default/Muted/Accent background tone on content sections.
- ✅ **Blog in the builder** — posts can be designed with the full block library
  (`BlogPost.data`, editor at `/app/blog/<id>`), falling back to the text body;
  a Blog link appears in `SiteNav` when posts exist.
- ⏭ Builder follow-ups: Puck native nested slots/zones, more components, saved
  section presets. The hand-built blocks remain as the fallback renderer.
- SEO-friendly, fast, mobile-first.
- Blog / content pages for SEO.
- All CTAs create leads in the CRM.

### 3.3 Client & deal management (CRM)
- Contact records with full timeline (calls, emails, texts, notes, tasks).
- **Deal pipeline** mapped to the mortgage lifecycle:
  `Inquiry → Pre-Qual → Pre-Approval → Application → Processing →
   Underwriting → Conditional Approval → Clear-to-Close → Funded → Post-Close`.
- Document checklist per deal (pay stubs, W-2s, bank statements, ID) with
  secure upload and expiry/version tracking.
- Loan details: amount, rate, product type, LTV, lender, key dates
  (rate-lock expiry, closing date, contingency deadlines).
- ✅ **Brokerage-managed pick-lists**: a `Lender` table + a generic
  `OrgOption(kind,name)` table power brokerage-tailored option lists, seeded with
  sensible defaults and managed in Settings → Brokerage (add/remove chips).
  Today: **lenders** (Canadian Big-Six + popular monoline/other) and **deal
  products** (terms, HELOC, …). Agents pick on a deal from a searchable list with
  an "Other…" free-text fallback (shared `OptionPicker`). The deal stores the
  value as free text, so removing an option never breaks history. Adding a new
  list (e.g. lead sources) = one entry in `services/org_options.DEFAULTS`.
- **Mortgage segment / product type** per deal (`Deal.segment`) from a catalog of
  22 across 5 categories — residential (purchase insured/conventional, refinance,
  renewal, HELOC, reverse, rental, 2nd home, new-to-Canada, self-employed,
  construction, private/B-MIC), commercial (multi-res 5+, MLI Select, mixed-use,
  office, retail, industrial), agricultural/farm, land/development, bridge — each
  carrying its headline qualifying rules (`services/segments.py`, `GET /v1/segments`).
- **Inline contact creation** — pick an existing contact *or* create one on the
  spot from the lead, appointment and deal forms (`POST /contacts`, ContactPicker).
- Tasks & reminders tied to deals and lifecycle stages.

### 3.4 Communication & automation
- Email + SMS, logged to the contact timeline.
- Templates & merge fields.
- **Drip sequences / workflows** triggered by stage changes, dates, or
  inactivity (e.g. nurture a cold lead, remind about missing docs,
  rate-review 12 months post-close).
- Calendar + booking links; sync to Google Calendar.
- Notifications for agents (new lead, task due, date approaching).

### 3.5 Reporting & dashboard
- Pipeline value by stage, projected commissions.
- Conversion rates by stage and by lead source (ROI).
- Activity metrics (response time, follow-ups sent).
- Closed/funded volume over time.
- **Scoped to the viewer:** dashboard counts, reports, activity feed and task
  list respect `agent_data_scope` — in `own` mode a non-admin agent's numbers
  cover only their own book; owners/admins (and `org` mode) see the brokerage.

### 3.6 Admin & settings
- Team & agent management (emailed set-password invites), lead-routing rules.
- **Brokerage settings** (admin-only): regulatory identity (legal name, licence #,
  province — disclosed in email footers), the **agent-branding policy**
  (`allow_agent_branding`) and the **client-data-visibility policy**
  (`agent_data_scope`).
- **Branding:** brokerage email signature + social/web links + logo + headshot,
  and — when the policy allows — **per-agent** signature/links/photo
  (`/users/me/profile`). Templates, custom fields.
- **My profile** (all users): title, licence/NMLS, signature, social links, photo.
- **Platform console** (`/platform`, operators only): provision brokerages, audited
  impersonation.
- Integrations config.
- Billing/subscription (if SaaS multi-tenant).

### 3.7 Qualification, document intelligence & lender submission
**This is the regulated core — see the deep dive in §11.** v1 scope (decided
2026-10-16): full path — document extraction → credit pull → affordability →
lender submission, with a human in the loop at every money-affecting step.

- **Document intake (Claude vision + agent review):** customer uploads photos /
  scans of paystubs, cheques, bank statements, T4s, NOAs → Claude extracts
  structured fields → **agent confirms/corrects before anything counts.**
- **Credit check (Canadian):** consent-gated pull from Equifax/TransUnion Canada
  (via bureau agreement or aggregator). Regulated, paid per pull.
- **Affordability / qualification engine (deterministic):** GDS/TDS ratios,
  mortgage stress test (MQR), LTV, down-payment rules, CMHC premium → max
  mortgage & rate tier. Rules are **configurable + versioned** (they change by
  regulation).
- **Lender submission:** package the file and submit/orchestrate to lenders
  (Canadian origination networks, e.g. Filogix/Finmo/Lendesk-type) for the real
  approval + rate. The app orchestrates; **lenders make the final decision.**

---

## 4. Integrations

- **Email:** Resend (transactional) + **Gmail connector** for the agent's own
  inbox (send/read as the agent, log to the contact timeline).
- **SMS:** Twilio — **deferred** (no free tier; email-only until revenue, see §5.1).
- **Calendar:** **Google Calendar connector** (two-way sync, booking).
- **Storage:** Cloudflare R2 (S3-compatible, free tier) with signed URLs.
- **Ad lead webhooks:** Facebook Lead Ads, Google Lead Form extensions.
- **E-sign (later):** DocuSign/Dropbox Sign.
- **Document extraction:** **Anthropic API (Claude vision)** — structured data
  from document photos/scans (see §11).
- **Background jobs:** **Inngest** (free tier) — async document processing,
  credit-pull calls, lender submissions, retries (serverless timeouts make
  inline processing unsafe).
- **Credit bureaus (Canada):** Equifax Canada / TransUnion Canada, direct or via
  an aggregator — **regulated, paid, contract required.**
- **Lender origination network (Canada):** Filogix / Finmo / Lendesk-type for
  file submission — **regulated, partnership required.**
- **Future:** deeper LOS/POS integrations, rate-engine feeds.

> **CRM is native to this app** — it is the system of record, not a bridge to an
> external CRM. We lean on the **Gmail and Google Calendar connectors** for email
> and scheduling (Phase 2+) rather than building those from scratch. _(No Zoho —
> decided 2026-10-16.)_

---

## 5. Architecture & tech stack

**Decision (revised 2026-10-16): polyglot, separated.** Next.js frontend +
**Python/FastAPI core backend** + **Sanity headless CMS** + PostgreSQL. The app
is data-heavy and will do real ML/data pipelines, so the backend is Python; the
frontend stays Next.js (per-org websites, §5.0); content is managed in a
headless CMS. A **monorepo** holds all three. See §5.3 for the decision record.

| Layer           | Choice                               | Free tier used                 |
|-----------------|--------------------------------------|--------------------------------|
| Frontend        | Next.js (App Router) + TS + Tailwind | Vercel Hobby — free            |
| Core backend    | **Python / FastAPI** (SQLAlchemy 2 + Alembic) | OSS; needs a container host |
| Async tasks     | **Celery + Redis**                   | OSS; Redis free tiers          |
| Data/ML batch   | **Apache Airflow** (later)           | OSS; add when needed           |
| Headless CMS    | **Sanity** (managed content lake)    | Generous free tier             |
| DB              | PostgreSQL                           | Neon free (Canadian region)    |
| Doc extraction  | Anthropic API (Claude vision)        | Pay-per-use (cheap)            |
| Auth            | Auth.js (web) ↔ API tokens           | OSS — free                     |
| File storage    | Cloudflare R2 (S3-compatible)        | Free (10 GB, no egress)        |
| Email           | Resend                               | Free (3k/mo)                   |
| SMS             | Twilio — **deferred**                | Not free — §5.1                |
| Error tracking  | Sentry                               | Free (developer)               |

**Multi-tenancy:** every tenant-owned row is scoped by `organization_id`,
enforced in the FastAPI data/service layer.

### 5.0 Why this stack (per-org websites decide it)
Each broker/organization gets **their own public website** — a subdomain
(`acme.mortgagepine.com`) and optionally a **custom domain** (`acmemortgage.com`),
all served from one deployment. This is the classic multi-tenant "platforms"
pattern, and Next.js is purpose-built for it:
- **Hostname-based routing in middleware** resolves the tenant from the request
  host and rewrites to that org's pages — one codebase serves unlimited sites.
- **Custom domains are first-class on Vercel** (add a domain, point DNS, done;
  wildcard subdomains + automatic HTTPS), with a free tier to start.
- **Per-tenant data isolation** via `organization_id` scoping.
- Public pages render fast via SSR/SSG for SEO (matters for broker lead-gen).

Next.js serves three **frontend** surfaces (one deployment), all reading from
the FastAPI backend:
1. **Public tenant sites** — `*.mortgagepine.com` + custom domains (marketing,
   landing pages, calculators, lead-capture).
2. **Agent app** — `app.mortgagepine.com` (dashboard, CRM, pipeline).
3. **Platform marketing** — the root domain.

### 5.3 Architecture decision record — why split the backend out
Originally the plan was Next.js full-stack. It was revised when ML/data
pipelines became a first-class requirement:
- **Python backend (FastAPI)** is the natural home for ML, data pipelines, and
  the deterministic qualification engine — plus a huge data/ML library
  ecosystem. FastAPI gives async + Pydantic + auto-OpenAPI (typed client for the
  web app).
- **Celery** (industry-standard Python task queue) runs the event-driven async
  flows **and all scheduled work** (drip-sequence delays, meeting reminders,
  periodic ticks): document extraction → credit pull → qualify → lender
  submission. **Airflow** is added later for scheduled data/ML batch pipelines.
- **Kafka event backbone (shipped, off-by-default)** — an optional domain-event
  layer with a **transactional outbox**: `events.enqueue()` writes an
  `OutboxEvent` in the same tx as the state change, and the `events.relay` beat
  task publishes it to Kafka (`lead.created`, `deal.stage_changed`), keyed by
  `organization_id`; a demo consumer lives in `workers/consumers/`. It
  **complements** Celery (which keeps all scheduling — Kafka has no native
  delays/cron), logs instead of publishing when no broker is configured, and has
  a single-broker KRaft service in `docker-compose.yml`. Full rationale +
  tutorial in **`docs/kafka.md`**. Not a Celery replacement.
- **Sanity** (managed headless CMS / content lake) manages per-broker website
  content, kept separate from transactional app data. Chosen over Strapi/
  Storyblok/Contentful for its flexible structured content, strong Next.js DX,
  embeddable Studio, and multi-tenant-friendly economics (tenant-scoped via an
  `organization` field in a single dataset — no per-site billing). No server to
  self-host, which trims the container footprint below.
- **Next.js** stays the frontend/BFF — multi-tenant routing + SSR/SEO (§5.0).
- **Discipline:** modular domain layer in the API (leads, deals, documents,
  qualification, credit, submission); domain logic in plain Python, not in
  request handlers; Pydantic validation at boundaries; audit + outbox for
  reliable external calls.

**Cost impact:** Python services + workers + CMS need **container hosting**
(Render/Railway/Fly — free tiers are thin and sleep). The frontend stays free on
Vercel; the backend/CMS add modest always-on cost sooner than a Vercel-only
setup would. Accepted trade-off for the ML ambition.

**When to reconsider:** if ML/data work stays light, the FastAPI backend could
collapse back toward Next.js server code; keep domain logic framework-agnostic
so that stays cheap to change.

### 5.1 Free-first cost strategy
- **Everything above runs on free tiers** for development and early/low traffic.
- **SMS is the one thing with no real free tier.** Twilio only gives trial
  credit, and per-message costs recur. **Plan: defer SMS** — do email-only
  follow-up in Phases 1–3 (email covers most nurture), and add SMS later as a
  paid add-on once there's revenue. Lead/task **alerts to agents** use email +
  in-app notifications instead of SMS to stay free.
- **Upgrade triggers (what forces a paid plan later):** Resend >3k emails/mo or
  needing a dedicated sending domain; Neon storage/compute beyond free; Vercel
  commercial use or higher traffic; R2 beyond 10 GB of documents.
- Keep providers swappable behind small adapters (email, storage, SMS) so moving
  off a free tier is a config change, not a rewrite.

### 5.2 Components added for qualification & underwriting (§3.7 / §11)
The core stack is unchanged — these are **additions**, each behind an adapter:

| Capability          | Choice                     | Free? | Notes                         |
|---------------------|----------------------------|-------|-------------------------------|
| Document extraction | Anthropic API (Claude vis.)| No (cheap, per-use) | Photos/scans → JSON  |
| Async jobs/queue    | Inngest                    | Free tier | Doc OCR, pulls, submissions |
| Affordability engine| In-house TypeScript        | Free  | Deterministic, versioned rules |
| Credit bureau       | Equifax/TransUnion Canada  | **No — regulated** | Contract/aggregator  |
| Lender submission   | Origination network        | **No — regulated** | Partnership required |
| Hosting region      | **Canadian region**        | varies | Data residency (see §7)       |

> **This is where free-first ends.** The app/orchestration layer stays free; the
> credit, lender, and compliant-hosting pieces are funded, contracted line items.
> Sequence them so revenue (or a signed brokerage) exists before those costs.

---

## 6. Data model (first cut)

```
Organization (tenant)      + agent_data_scope(own|org), allow_agent_branding,
                             legal_name, license_number, province, branding/logo/
                             signature/social   # see §2, §3.6
  └─ User (agent/admin)        role, nmlsId, is_platform_admin, + per-agent branding
                               (title, signature, social_*, photo)
  └─ Contact                   name, email, phone, source, score, tags, ownerId
       └─ Deal                 stage, loanAmount, rate, product, segment, lender,
                               ownerId, dates   # segment → services/segments.py
            └─ Document        type, status, fileRef, version
            └─ Task            title, dueAt, status, assigneeId
            └─ Activity        type(call/email/sms/note), body, timestamp
  └─ LandingPage               slug, agentId, content, published
  └─ Lead (pre-contact)        raw capture → converts to Contact
  └─ Workflow / Sequence       trigger, steps
  └─ Template                  email/sms, merge fields
  └─ AuditLog                  who/what/when on sensitive records

  # Qualification / underwriting (§3.7, Phases 5–7)
  └─ DocumentExtraction        docId, type, rawJson, status(pending/confirmed),
                               confirmedBy, confirmedAt   # agent-verified fields
  └─ CreditCheck               contactId, bureau, consentId, pulledAt,
                               scoreRef?  # store only what the agreement permits
  └─ QualificationResult       dealId, ruleVersion, gds, tds, maxMortgage,
                               rateTier, computedAt, inputsRef  # labelled "estimate"
  └─ LenderSubmission          dealId, lenderRef, status, submittedAt, decision?
  └─ Consent                   contactId, type(credit/data), grantedAt, evidence
```

---

## 7. Compliance & security (important — mortgage = regulated PII)

- **Minimize sensitive data:** avoid storing SSNs, full account/credit numbers
  in v1; if ever required, encrypt at rest (field-level) and restrict access.
- **Encryption:** TLS in transit; encryption at rest for DB and document store.
- **Access control:** role-based, org-scoped; signed, expiring URLs for docs.
- **Audit trail:** log access/changes to contact and deal records.
- **No sensitive data in logs** (see `CLAUDE.md`).
- **Consent & opt-out:** TCPA-compliant SMS (consent capture, STOP handling);
  CAN-SPAM unsubscribe on email.
- **Data retention & deletion:** honor deletion requests; documented retention.

### 7.1 Canada-specific — credit, documents & lender data (for §3.7 / §11)
This elevates compliance from "important" to "gating." Review with a Canadian
privacy/mortgage compliance advisor **before** building the credit/lender path.
- **Privacy law:** PIPEDA federally, plus provincial regimes — **Quebec's Law 25
  is strict** (consent, data-transfer rules, breach reporting). Provincial
  consumer-reporting acts govern credit data.
- **Data residency:** host credit/financial PII in a **Canadian region**; prefer
  Canadian-region DB, storage, and processing. This constrains which free tiers
  are usable (see §5.2). Confirm whether cross-border processing (incl. sending
  document images to the Anthropic API) needs explicit consent / a DPA.
- **Credit bureau rules:** explicit, logged **consent** before any pull; respect
  **permissible purpose**; soft vs hard pull; you generally may **not store or
  display the bureau score** outside the bureau agreement's terms. Bureau
  membership/subscriber agreements (or an aggregator) are a prerequisite.
- **Document handling:** income docs are highly sensitive and **forgeable** —
  encrypt at rest, restrict access, keep an audit trail, and treat extracted
  numbers as **unverified until an agent confirms** them. Plan basic fraud/
  tamper checks. Never log document contents or extracted PII.
- **Decisioning transparency:** automated affordability output is a
  **pre-qualification estimate, not a lender approval** — label it as such;
  lenders make the real decision. Keep the rule version used for each estimate.
- **Licensing:** provincial mortgage brokerage licensing (e.g. FSRA in Ontario,
  BCFSA, OACIQ in Quebec) applies to the brokerage using the tool.

---

## 8. Phased roadmap

### Phase 0 — Foundation (scaffolding) ✅ DONE (2026-10-16)
- ✅ **Monorepo**: `apps/web` (Next.js 16 frontend), `apps/api` (Python/FastAPI
  backend), `apps/cms` (Sanity Studio — to scaffold), `docker-compose.yml` (Postgres+Redis).
- ✅ Next.js: multi-tenant hostname routing (`proxy.ts`) — marketing / app /
  tenant sites — now a **pure frontend** calling the API.
- ✅ FastAPI: SQLAlchemy models (Org, User, Lead, Contact, Deal, Activity, Task,
  LandingPage), Alembic, seed, endpoints (`/health`, tenant lookup, dashboard,
  lead create, **`/v1/qualify`** deterministic engine), Celery app + task stubs.
- ✅ Verified: `pnpm build:web` green; FastAPI imports + `pytest` (qualification)
  pass; `/health` and `/v1/qualify` return 200 over HTTP.
- ⏳ Carried forward: real **Auth.js** + API auth (web `session.ts` is a dev
  placeholder); first Alembic migration against a live DB; Sanity scaffold; CI.
- **Deliverable met:** deployable skeleton (see `DEPLOY.md`).

### Phase 1 — Auth + Lead capture + CRM core (MVP)  🔄 in progress
- ✅ **Auth**: FastAPI owns identity (bcrypt + JWT; `/v1/auth/login|me|register`);
  web keeps the JWT in an httpOnly cookie, `session.ts` validates via `/auth/me`,
  the `(dashboard)` layout gates `/app`, login at `/app/login`. _(Chose backend
  JWT + cookie over Auth.js: the Python backend is the identity source of record,
  and Auth.js assumes Next owns auth.)_
- ✅ **Pipeline board**: `/app/pipeline` — deals grouped by stage, drag between
  columns (optimistic UI) → `PATCH /v1/orgs/{org}/deals/{id}`; list + create
  deal endpoints; per-column totals (value + expected commission). Seed spreads
  deals across stages.
- ✅ **Deal creation + editing UI**: "New deal" on the pipeline (contact picker)
  and on the contact page (fixed contact) → `POST …/deals` with stage, product,
  loan amount, rate, lender, closing date, and optional commission override; a
  per-deal financials editor (`DealFinancials`) on the contact page edits the
  same via `PATCH …/deals/{id}/details`. Previously deals only arose from lead
  conversion and were read-only.
- ✅ **Leads inbox**: `/app/leads` — list with status filter tabs, inline status
  change (NEW→CONTACTED→QUALIFIED→CONVERTED/LOST), and **convert → Contact**;
  backend list/filter/patch/convert endpoints. Public lead intake already feeds it.
- ✅ **Contacts + timeline**: `/app/contacts` list → `/app/contacts/[id]` detail
  with the contact's deals, an activity **timeline**, and a "log activity" form
  (NOTE/CALL/EMAIL/SMS/MEETING); backend list/detail/add-activity endpoints.
- ✅ **Tasks & reminders**: `/app/tasks` — create (title + due date + optional
  linked contact), complete via checkbox, delete, filter Open/Done/All, with
  overdue/today reminder styling; backend list/create/update/delete endpoints.
- ✅ **Multiple people per mortgage & per lead (grouping)**: deals carry any
  number of `DealApplicant`s (primary + co-borrowers/guarantors); leads carry
  any number of `LeadApplicant`s (public form adds/removes co-applicants, each
  with the primary's mandatory fields). Converting a multi-applicant lead
  creates every contact and ONE grouped deal. A contact's page shows every
  mortgage they're on — as primary OR co-applicant — so the same person can
  hold multiple mortgage records, each showing its applicant group.
- ⏭ Landing page template editor (per-broker content via Sanity).
- ✅ **Richer dashboard** (`/app`): the four count tiles plus a pipeline &
  commission snapshot (open pipeline value + expected commission, funded
  commission/volume, lead conversion), **upcoming appointments**
  (`GET …/meetings?scope=upcoming`), the needs-attention task list with
  overdue/today styling, new leads, and a **recent-activity feed** across the
  org (`GET …/activities`, contact-named).

### Phase 2 — Communication & automation 🔄
- ✅ **Email adapter** (`app/services/email.py`): Resend when configured, else
  logs to console (dev). **New-lead auto-response**: on lead capture, the
  `leads.notify` Celery task sends an instant auto-reply to the prospect and
  notifies the org's agents (async; broker hiccup is non-fatal).
- ✅ **SMS adapter** (`app/services/sms.py`): Twilio when configured (REST over
  httpx, no SDK dep), else logs (length only — never the body). Mirrors the
  email adapter's self-contained fallback.
- ✅ **Agent → contact email**, sent via the adapter and **logged as an EMAIL
  activity** on the contact timeline (`POST /contacts/{id}/email`; "Email {name}"
  card on the contact page).
- ✅ **Email templates** with `{{merge_field}}` rendering (first_name, last_name,
  full_name, email, broker, agent). Template list/create endpoints + seeded
  defaults; the contact email form has a **template picker**; the server renders
  merge fields at send time (`services/templating.py`).
- ✅ **Drip / stage-triggered sequences**: Sequence → ordered Steps (template +
  delay_hours + **channel: EMAIL or SMS**) → per-contact Enrollments. A Celery
  **beat** task (`sequences.process`, every 60s) sends due steps — a templated
  **email** or a templated **SMS** (to the contact's phone, logged as an SMS
  activity) — and advances/completes. Moving a deal into a stage **auto-enrolls**
  the contact in matching `DEAL_STAGE` sequences; manual enroll from the contact
  page. Seeded demo sequence (incl. an SMS step); contact page shows enrollments.
- ✅ **Self-serve builder UI** (`/app/automations`): manage **templates**
  (create/edit/delete, merge-field hints) and **sequences** (name, trigger
  manual/stage, stage picker, active, steps editor = channel + template + delay). Backend
  CRUD: template update/delete, sequence create/detail/update(replace steps)/delete.
- ✅ **Rate-review / renewal nudges**: a `Deal.renewal_date` (set in the deal
  details editor) drives a Celery beat task (`deals.renewal_nudge`, twice daily,
  `services/renewals.py`) that nudges the client ~120 days before term maturity —
  by **email + SMS** — to review their rate before signing the lender's renewal.
  One nudge per cycle (`renewal_nudged_at` guard; cleared when the date changes),
  logged on the contact timeline.
- ✅ **Lead routing**: new leads auto-assign to the least-loaded agent
  (`services/routing.py`); the assignee carries onto the converted contact's
  owner; agents reassign from an **Assigned** column in the inbox; org users
  endpoint. `Lead.assignee_id` + migration.
- ✅ **Calendar / scheduling — provider-agnostic (iCalendar/ICS), not Google-locked**:
  native `Meeting` model; schedule from the contact page; a tokenized
  **subscribable ICS feed** (`/v1/orgs/{org}/calendar.ics?token=…`) that any
  calendar app (Google/Outlook/Apple/Fastmail) can subscribe to; an emailed
  `.ics` invite to the client on booking. No OAuth. (Optional one-click CalDAV /
  per-provider OAuth sync is a later enhancement.)
- ✅ **In-app Calendar** (`/app/calendar`): agenda (Upcoming/Past) **and month
  grid**, new appointment, reschedule + delete, ICS subscribe link.
- ✅ **Time zones**: org `timezone` (IANA); meeting times stored UTC, interpreted
  and displayed in the org tz (`services/scheduling.py`, `lib/datetime.ts`).
- ✅ **Conflict detection**: overlapping appointments for the same agent → 409.
- ✅ **Meeting reminders**: Celery beat task sends **two** reminders — a 24h
  heads-up and a near one at the org's configurable lead time
  (`reminder_sent_at` / `reminder2_sent_at` guard against repeats). Each goes by
  **email and, when the contact has a phone, SMS** (via `services/sms.py`; sends
  only when Twilio is configured, else logs), with the time in the org timezone.
- ✅ **Public self-booking** on broker sites: free-slot picker (working hours −
  booked, org tz) → books a meeting, creates a routed lead + contact, emails the
  .ics invite. Public `booking/slots` + `booking` endpoints.
- ✅ **Per-org calendar settings** (`/app/settings`): working hours, working days,
  appointment length, reminder lead time, time zone — drive booking slots +
  reminders (`GET/PATCH /v1/orgs/{org}/settings`).
- ✅ **Recurring meetings**: weekly / biweekly / monthly × N occurrences, grouped
  by `series_id`; recurs on **local wall-clock** time so it's DST-correct.
- ✅ **Multi-attendee + RSVP**: invite extra guests; each gets an emailed .ics
  with one-click Accept/Decline links (public `GET /v1/rsvp/{token}`); statuses
  shown on the meeting and logged to the contact timeline.
- ✅ **Drag-to-reschedule**: drag a chip to another day on the month grid (keeps
  time of day, honors conflict detection).
- ✅ **Availability calendar** (Settings → Calendar & booking): booking is a
  fixed **6am–9pm** window on working days for a rolling **1 month** from today
  (not infinite). A month calendar lets agents block a **whole day** or
  **individual timeslots** on a date (`AvailabilityBlock` with optional
  start/end minute; whole-day supersedes timeslots). GET/POST/DELETE
  `…/availability/blocks`; the public slot generator drops blocked days/times
  and caps at one month. The fixed window replaced the per-org work-hours
  setting for booking.
- ⏭ Remaining: two-way sync (**CalDAV / per-provider OAuth**) — built around the
  ICS standard already; wiring it needs the broker's own calendar credentials, so
  it's deferred until accounts are connected. Reporting (Phase 4) next.

### Phase 3 — Website & documents 🔄
- ✅ **Per-deal document checklist**: `ChecklistItem` per deal (label + doc_type +
  required), status derived from the linked `Document` (MISSING → UPLOADED →
  CONFIRMED). Agents manage it on the contact page (add / seed a Canadian starter
  checklist / remove); `GET/POST/DELETE /v1/orgs/{org}/deals/{deal}/checklist`
  (+ `/seed`).
- ✅ **Client light-portal** (status + secure doc upload) with **email
  magic-link access**: the shareable `portal_token` link only lets a client
  *request* a secure link, which is emailed to their address on file; clicking
  it verifies the email and mints a **short-lived session** (JWT, ~4h, httpOnly
  cookie) that actually grants access — the long-lived token never exposes data.
  Flow: `GET /v1/portal/{token}/info` (gate), `POST …/request-link`,
  `POST /v1/portal/verify` → session, then session-gated `GET /v1/portal/me` +
  `POST …/checklist/{item}/upload`. Uploads flow into the same extraction/review
  pipeline (audited `document.uploaded` + `portal.link_requested`, system actor).
  Agent shares the link from the contact page (masked secret field).
- ✅ **Document privacy + versioning**: the client never sees document contents
  or filenames — only that a document is on file and a **Replace** action.
  Replacing uploads a new version and **soft-deletes** the previous one
  (`Document.deleted_at`); the agent still sees the older version until a Celery
  beat task (`documents.purge`, 6-hourly) permanently removes file + row **10
  days** later. Clients see only the latest.
- ✅ **Multiple applicants**: checklist items carry an optional `applicant`
  (co-borrowers — e.g. spouses or more). Agents add/seed items per applicant;
  both the dashboard and portal group the checklist by person. Starter checklist
  is ID-aware (FINTRAC government-photo-ID method). "Other" docs require a name
  (suggestions offered; defaults to "Supporting document").
- ⏭ Per-agent landing pages (editable), calculator/affordability widgets, SEO.

### Multi-applicant mortgage applications ✅ (cross-cutting; decided 2026-10-20)

A real mortgage application has **one or more borrowers**. We model an application
(`Deal`) as having many **applicants**, each a real `Contact`, linked by a role.

- **Model:** new `DealApplicant` join (`deal_id`, `contact_id`, `role`, `order`,
  `organization_id`); `ApplicantRole ∈ {PRIMARY, CO_BORROWER, GUARANTOR}`.
  `Deal.contact_id` stays as the primary-applicant pointer (back-compat).
  `ChecklistItem.applicant` (free-text) → `applicant_contact_id` (real reference).
- **Decisions:** support **all three roles**; **separate portal per applicant**
  (each verifies their own email, sees only their own items — a guarantor can't
  see a borrower's docs); co-applicants captured **both** on public lead forms
  (optional "applying with someone") **and** by the agent on the deal.
- **Areas:** leads/lead-forms, deals/pipeline (show all applicants + roles),
  contacts (applications they're on + role), documents/checklist (per applicant),
  client portal (per applicant), affordability (combined household GDS/TDS across
  applicants; guarantor income supports but isn't a borrower), calendar/tasks/
  automations/audit, reports.
- **Build order:** (1) ✅ model + backfill; (2) ✅ agent UI to manage applicants
  on a deal; (3) ✅ checklist + portal per real applicant (items reference a
  `applicant_contact_id`; each applicant's portal shows only their assigned items,
  with unassigned deal-level items going to the primary); (4) ✅ qualification
  aggregation (`GET /v1/orgs/{org}/deals/{deal}/income` sums PRIMARY + CO_BORROWER
  confirmed-doc income into a combined household figure; guarantor listed but not
  counted; the contact affordability card prefills the combined income + shows
  the per-borrower breakdown); (5) ✅ lead-form co-applicant capture — public
  forms offer an optional "applying with someone" (co name/email/phone) stored on
  the Lead; converting a lead that has a co-applicant creates both contacts AND an
  INQUIRY deal with PRIMARY + CO_BORROWER applicants. Leads inbox flags
  "+1 co-applicant".

### Phase 4 — Reporting, integrations, scale 🔄
- ✅ **Reports / analytics** (`/app/reports`, `GET /v1/orgs/{org}/reports`):
  KPI cards (open pipeline value, funded volume, lead→deal conversion, estimated
  commission), pipeline value by stage, conversion by lead source, and funded
  volume over the last 6 months. Commission is a labelled estimate (1% of funded),
  not a payout. Org-scoped aggregates via SQL `GROUP BY` / `date_trunc`.
- ✅ **Ad-platform lead webhooks** (`POST /v1/webhooks/leads/{org}`): public,
  per-org `webhook_token`-gated intake that normalizes **generic**, **Meta Lead
  Ads** (`field_data`) and **Google Lead Form** (`user_column_data`) payloads
  (`services/lead_intake.py`), then routes + notifies + audits like any lead.
  Token via `?token=`, `X-Webhook-Token`, or Google's `google_key`; Meta's GET
  subscription handshake (`hub.challenge`) supported. URL + token shown in
  Settings (admin-only `GET …/webhook-info`). Raw Meta `leadgen_id` webhooks
  (needing a Graph fetch + app secret) are deferred until credentials exist;
  the resolved `field_data` shape (Meta test tool / Zapier / Make) works now.
- ✅ **Document storage hardening** (`services/storage.py`): pluggable backend —
  local filesystem (dev) or **Cloudflare R2** (S3-compatible via boto3) when the
  `R2_*` env is set. **Signed URLs**: R2 downloads redirect to a short-lived
  presigned GET (`R2_SIGNED_URL_TTL`). **Encryption at rest**: optional app-layer
  Fernet (`DOCUMENTS_ENCRYPTION_KEY`) encrypts bytes before upload; when on,
  downloads are API-proxied/decrypted (no direct URL). `GET …/documents/{id}/download`
  (redirect-or-stream, audited `document.downloaded`) fronted by a same-origin Next
  route `/api/documents/[id]` that keeps the bearer token server-side. Runs fully
  on the local backend with no keys; R2 + encryption verified in-process.
- ⏭ CRM/LOS bridges, e-sign.
- ⏭ Multi-tenant billing (if SaaS); further scale/perf hardening.
- ✅ Audit log UI — see the Phase 4 audit-log note above.

### Phase 5 — Affordability / qualification engine (deterministic, free) 🔄
- ✅ Deterministic engine (Python, `app/services/qualification.py`): GDS/TDS +
  stress test (MQR) → max monthly payment & **max mortgage**; versioned rules
  (`RULES_VERSION` stamped on each result); unit-tested; `POST /v1/qualify`.
- ✅ **Estimator UI** (`/app/qualify`): borrower-details form → calls the engine,
  shows max mortgage, stress rate, GDS/TDS breakdown, and the "estimate only"
  notes. Labelled an estimate, not an approval.
- ✅ LTV, down-payment tiers, CMHC premium bands + 30yr surcharge, insured cap
  ($1.5M) added to the engine (values verified against CMHC/Ratehub, Oct 2026;
  `RULES_VERSION = ca-2026-10`). Estimator now shows purchase price, LTV,
  insured/conventional, premium, and min down payment. Unit-tested.
- ✅ **Rental income** add-back in the Estimator (rental/investment deals).
- ✅ **Calculator suite** (`app/services/calculators.py`, `/v1/calc/*`, web
  `/app/tools` — 13 tools): payment (Canadian semi-annual compounding, incl.
  accelerated frequencies), amortization + extra payment, refinance, renewal,
  rent-vs-buy, rental cash flow (cap rate / cash-on-cash), prepayment penalty
  (3-mo vs IRD), land-transfer tax, GST/HST New Housing Rebate (incl. the 2025
  first-time-buyer GST rebate), closing costs, commercial DSCR, equity/LTV,
  bridge. Segment-aware routing (a deal's "Size" link opens the right tool).
  Rule tables are config-driven + versioned. Unit-tested (~40 calc tests).
- ✅ **Mortgage segments** catalog (`services/segments.py`, `GET /v1/segments`):
  22 products × 5 categories with per-segment qualifying rules; `Deal.segment`.

> **Phase 4 — Audit log** ✅ (listed here out of order; it's a Phase 4 item):
> immutable, org-scoped `AuditLog` (actor email denormalized so the trail
> survives user deletion; IP captured via `X-Forwarded-For`/peer). An
> `audit.record(...)` service appends events from mutating endpoints — login,
> lead status/assign/convert, **deal & contact creation**, deal stage change,
> document confirmation, meeting deletion, settings update (contact creation via
> public booking is logged with a `system` actor). Summaries never contain
> sensitive values (no SSNs/bank/credit — per Compliance). `GET /v1/orgs/{org}/audit`
> is **admin/owner only** (`require_admin`), filterable by action + actor,
> paginated; `GET …/audit.csv` streams the (filtered) trail as a CSV download.
> UI at `/app/audit` (filters, paging, **Export CSV**, access-gated with a
> friendly notice for agents).
- ✅ Optional **self-reported credit score** → indicative lender-tier/band note
  (does NOT change the affordability math), marked `self_reported` with a
  "verified credit check at application" caveat. A hard SIN-based bureau pull is
  Phase 7, not here.
- ✅ **Public estimator widget** on broker sites (`/sites/[domain]`): visitor
  enters income/down/debts → sees max affordable home price → **captures a lead**
  (tagged `source=estimator`, with the estimate summary) straight into the CRM
  inbox. Turns the calculator into lead-gen.
- ✅ **Land transfer tax + closing costs** (province-aware: ON incl. Toronto
  municipal + FTB rebates, BC incl. FTB exemption, AB title fees, QC welcome tax,
  generic fallback) → **cash-to-close** estimate; verified vs provincial sources
  Oct 2026, municipal variations simplified. Province/first-time/Toronto controls
  in the estimator. Unit-tested (23 engine tests total).
- ✅ Public widget now also shows **cash-to-close** (province + first-time + Toronto).
- ⏭ CMS-managed site content (Sanity); Phase 6 document intelligence.

### Phase 6 — Document intelligence (Claude vision + agent review) 🔄
- ✅ Upload (paystub/T4/NOA/bank statement/ID) → stored (local dev; R2 in prod) →
  **Claude vision extraction** (`app/services/extraction.py`, model configurable,
  guarded by `ANTHROPIC_API_KEY`; falls back to manual entry when unset) → draft
  fields. Document model + migration; upload/list/confirm endpoints.
- ✅ **Agent review/correction UI** on the contact page: nothing is trusted until
  an agent confirms (status PENDING/EXTRACTED → CONFIRMED). PII-minimized prompts
  (no full ID/account numbers); extracted contents never logged.
- ✅ **Closed the loop (Phase 6 → 5):** confirmed documents derive an annual
  income (T4 > NOA > annualized pay stub; `app/services/income.py`, only
  CONFIRMED docs) exposed at `/contacts/{id}/income`; the contact page has an
  **Affordability** card that pre-fills that income and runs the estimator
  (max mortgage / cash-to-close) for the client. Unit-tested.
- ✅ **Async extraction via Celery**: upload returns immediately (`PENDING`) and
  enqueues `documents.extract`; the worker reads the file, extracts, writes the
  draft, and the contact page auto-refreshes. `CELERY_EAGER=true` runs inline in
  dev; a broker hiccup leaves the doc `PENDING` for manual entry.
- ⏭ Tamper/consistency checks; R2 + encryption + signed URLs + audit trail.

### Phase 7 — Credit pull + lender submission (regulated, funded)
- **Prereqs (non-engineering):** bureau agreement/aggregator, lender network
  partnership, Canadian-region hosting, signed compliance review. _Gate the
  build on these._
- Consent-gated Canadian credit pull; store only what the agreement permits.
- Package the deal + verified docs → submit/orchestrate to lenders; track
  status and returned rate/approval. Lenders make the final decision.

> Keep PRs scoped to a phase. Phases 5–7 are the §3.7 feature set; **Phase 5 is
> free and buildable now, Phases 6–7 add cost and (for 7) contracts.**
> Update this file as scope firms up.

---

## 9. Open questions (confirm with stakeholders)

1. **Single brokerage (internal tool) or multi-tenant SaaS?** — _Undecided
   (2026-10-16). Building **multi-tenant by default** so either path stays open;
   billing deferred until confirmed._
2. Which **provinces** (licensing + privacy, esp. Quebec Law 25)?
3. Email/SMS volume expectations (affects provider + deliverability setup)?
4. Does v1 need the **client portal + e-sign**, or is agent-only enough?
5. Branding / design system available, or do we define one?
6. **Credit bureau access:** direct Equifax/TransUnion Canada agreements, or an
   aggregator? (Determines timeline + cost for Phase 7.)
7. **Lender network:** which origination network / lender partnerships?
8. **Hosting region / data residency:** Canadian region required? Confirm a
   DPA/consent covers sending document images to the Anthropic API.

> **Settled (2026-10-16):** native CRM (no Zoho); Gmail + Google Calendar
> connectors for email/scheduling; qualification v1 = **full path** (docs →
> credit → affordability → lender submission); **Claude vision + agent review**
> for documents. Sequence per §8 (Phase 5 free/now; 6–7 funded/contracted).

---

## 10. Immediate next steps

1. ✅ Phase 0 scaffolded (done 2026-10-16).
2. Build **Phase 1 MVP** (lead form → pipeline → follow-up task) and wire
   **Auth.js**.
3. Start **Phase 5 (affordability engine)** in parallel — it's deterministic,
   free, and needs no contracts, so it de-risks the headline feature early.
4. Begin the **non-engineering track** for Phase 7: bureau agreement/aggregator,
   lender partnership, Canadian-region hosting, compliance review (§9 Q6–8).

---

## 11. Deep dive — qualification, documents & lender submission

The flow, end to end:

```
Customer uploads paystub/cheque/statement photos
        │
        ▼
[Phase 6] Secure upload (R2) → async job (Inngest) → Claude vision
        │  returns typed JSON (employer, pay frequency, gross/net, YTD, balances)
        ▼
Agent review UI — confirm/correct every figure   ← nothing counts until confirmed
        │
        ├────────────────────────────┐
        ▼                             ▼
[Phase 7] Consent → credit pull   [Phase 5] Affordability engine
   (Equifax/TransUnion Canada)       GDS/TDS · stress test (MQR) · LTV ·
   store only permitted data         down-payment tiers · CMHC premium
        │                             │  → max mortgage + rate tier (ESTIMATE)
        └──────────────┬──────────────┘
                       ▼
[Phase 7] Package deal + verified docs → submit to lender network
                       │   (Filogix/Finmo/Lendesk-type)
                       ▼
          Lender returns the real approval + rate   ← lender decides, not us
```

**Design principles**
- **Human-in-the-loop:** extraction and credit data inform; an agent confirms
  before any money-affecting calculation or submission.
- **Deterministic core:** the affordability engine is plain, tested TypeScript —
  no AI in the number that matters. Rules are **versioned**; each result stores
  the version used.
- **Async everything external:** OCR, credit pulls, and submissions run as jobs
  with retries — never inline in a request (serverless timeouts).
- **Estimate ≠ approval:** the app produces a **pre-qualification estimate**;
  the lender makes the decision. Label it everywhere.
- **Rules change by regulation** (stress-test rate, GDS/TDS limits, insured
  price caps, amortization): keep them in a config module and **verify current
  values** against the regulator before relying on them — do not trust
  hardcoded or remembered numbers.

**Honest scope note:** the engineering here is very doable on this stack.
The gating work is **contracts + compliance** (bureau, lender network, Canadian
data residency, legal review). Build Phase 5 now; gate 6–7 on those being in
place.
