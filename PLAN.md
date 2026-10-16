# MortgageGeneral — Analysis & Project Plan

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

| Role            | Needs                                                            |
|-----------------|-----------------------------------------------------------------|
| **Agent**       | Own leads/clients, pipeline, calendar, send comms, their site.  |
| **Team admin**  | Manage agents, assign/route leads, view team reports, billing.  |
| **Client**      | (Light portal) upload docs, see status, book calls, e-sign.     |
| **System**      | Automations, webhooks, scheduled jobs.                          |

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

### 3.6 Admin & settings
- Team & agent management, lead-routing rules.
- Branding, templates, custom fields.
- Integrations config.
- Billing/subscription (if SaaS multi-tenant).

---

## 4. Integrations

- **Email:** Resend (transactional) + **Gmail connector** for the agent's own
  inbox (send/read as the agent, log to the contact timeline).
- **SMS:** Twilio — **deferred** (no free tier; email-only until revenue, see §5.1).
- **Calendar:** **Google Calendar connector** (two-way sync, booking).
- **Storage:** Cloudflare R2 (S3-compatible, free tier) with signed URLs.
- **Ad lead webhooks:** Facebook Lead Ads, Google Lead Form extensions.
- **E-sign (later):** DocuSign/Dropbox Sign.
- **Future:** LOS/POS integrations (Encompass, Floify), credit, rate engines.

> **CRM is native to this app** — it is the system of record, not a bridge to an
> external CRM. We lean on the **Gmail and Google Calendar connectors** for email
> and scheduling (Phase 2+) rather than building those from scratch. _(No Zoho —
> decided 2026-10-16.)_

---

## 5. Architecture & tech stack

**Decision: Next.js full-stack + PostgreSQL.** One codebase for the marketing
site, agent app, and API; great hosting story on Vercel; strong TypeScript
ecosystem.

| Layer          | Choice                          | Free tier used                        |
|----------------|---------------------------------|---------------------------------------|
| Framework      | Next.js (App Router) + TS       | Open source — free                    |
| UI             | Tailwind CSS + shadcn/ui        | Open source — free                    |
| Hosting        | Vercel (Hobby)                  | Free for dev/low traffic              |
| DB             | PostgreSQL + Prisma ORM         | Neon free tier (0.5 GB)               |
| Auth           | Auth.js (NextAuth), role-based  | Open source — free                    |
| File storage   | Cloudflare R2 (S3-compatible)   | Free tier (10 GB, no egress fees)     |
| Email          | Resend                          | Free (3k emails/mo, 100/day)          |
| SMS            | Twilio — **deferred**           | Not free — see §5.1                   |
| Calendar/inbox | Google Calendar + Gmail conns   | Free                                  |
| Background jobs| Vercel Cron / Inngest           | Free tiers                            |
| Error tracking | Sentry                          | Free (developer plan)                 |
| Analytics      | Vercel Analytics / Umami        | Free (Umami self-host also free)      |

**Multi-tenancy:** design for it from day one — every row scoped by
`organizationId`; enforce in a query layer / Prisma middleware.

### 5.0 Why this stack (per-org websites decide it)
Each broker/organization gets **their own public website** — a subdomain
(`acme.mgeneral.app`) and optionally a **custom domain** (`acmemortgage.com`),
all served from one deployment. This is the classic multi-tenant "platforms"
pattern, and Next.js is purpose-built for it:
- **Hostname-based routing in middleware** resolves the tenant from the request
  host and rewrites to that org's pages — one codebase serves unlimited sites.
- **Custom domains are first-class on Vercel** (add a domain, point DNS, done;
  wildcard subdomains + automatic HTTPS), with a free tier to start.
- **Per-tenant data isolation** via `organizationId` scoping + a shared cache.
- The **public sites, agent app, and API live in one Next.js project** — no
  separate CMS or site-builder to stitch in, and public pages render fast via
  SSG/ISR for SEO (which matters for broker lead-gen).

So the app has three surfaces in one deployment:
1. **Public tenant sites** — `*.mgeneral.app` + custom domains (marketing,
   landing pages, calculators, lead-capture).
2. **Agent app** — `app.mgeneral.app` (dashboard, CRM, pipeline).
3. **API / webhooks** — lead intake, automations, connector callbacks.

Alternatives considered: a separate headless CMS (e.g. for the sites) adds a
second system and cost for no gain here; a SPA + separate API loses SSR/SEO and
the single-domain-routing story. **Next.js full-stack stays the choice.**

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

---

## 6. Data model (first cut)

```
Organization (tenant)
  └─ User (agent/admin)        role, nmlsId, profile
  └─ Contact                   name, email, phone, source, score, tags, ownerId
       └─ Deal                 stage, loanAmount, rate, product, lender, dates
            └─ Document        type, status, fileRef, version
            └─ Task            title, dueAt, status, assigneeId
            └─ Activity        type(call/email/sms/note), body, timestamp
  └─ LandingPage               slug, agentId, content, published
  └─ Lead (pre-contact)        raw capture → converts to Contact
  └─ Workflow / Sequence       trigger, steps
  └─ Template                  email/sms, merge fields
  └─ AuditLog                  who/what/when on sensitive records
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
- **Regulatory awareness:** NMLS display requirements, state licensing,
  RESPA/GLBA considerations — review with a compliance advisor before launch.

---

## 8. Phased roadmap

### Phase 0 — Foundation (scaffolding) ✅ DONE (2026-10-16)
- ✅ Next.js 16 + React 19 + TS + Tailwind 4; Prisma 6 + Postgres schema; pnpm.
- ✅ Multi-tenant hostname routing (`src/proxy.ts`): marketing / app / tenant sites.
- ✅ Data model (Org, User, Lead, Contact, Deal, Activity, Task, LandingPage) + seed.
- ✅ Dashboard shell with role gate, tenant site shell with working lead-capture
  server action, swappable email/SMS adapters, env/secrets (`.env.example`).
- ✅ `pnpm build`, `pnpm typecheck`, `pnpm lint` all green; three surfaces verified.
- ⏳ Carried to Phase 1: real **Auth.js** (session.ts is a dev placeholder); CI.
- **Deliverable met:** deployable skeleton (see `DEPLOY.md`).

### Phase 1 — Lead capture + CRM core (MVP)
- Contact & Deal models, pipeline board (drag between stages).
- Public lead form + one landing page template → creates Lead/Contact.
- Activity timeline, tasks & reminders.
- Basic dashboard.

### Phase 2 — Communication & automation
- Email/SMS send + logging; templates.
- Drip sequences / workflows; stage-triggered automations.
- Calendar + booking (Google Calendar sync).
- Lead routing & auto-response.

### Phase 3 — Website & documents
- Per-agent landing pages (editable), calculator/affordability widgets, SEO.
- Document checklist + secure upload per deal.
- Client light-portal (status + doc upload).

### Phase 4 — Reporting, integrations, scale
- Full reporting (conversion, ROI, commissions).
- Ad-platform lead webhooks, CRM/LOS bridges, e-sign.
- Multi-tenant billing (if SaaS), performance hardening, audit log UI.

> Keep PRs scoped to a phase. Update this file as scope firms up.

---

## 9. Open questions (confirm with stakeholders)

1. **Single brokerage (internal tool) or multi-tenant SaaS?** — _Undecided
   (2026-10-16). Building **multi-tenant by default** so either path stays open;
   billing deferred until confirmed._
2. Which **region/states** (affects licensing, SMS/TCPA, data residency)?
3. Email/SMS volume expectations (affects provider + deliverability setup)?
4. Does v1 need the **client portal + e-sign**, or is agent-only enough?
5. Branding / design system available, or do we define one?

> **Settled:** native CRM (no external CRM / no Zoho); use the Gmail and Google
> Calendar connectors for email and scheduling.

---

## 10. Immediate next steps

1. Answer the open questions in §9 (scope lock).
2. Scaffold Phase 0 (`DEPLOY.md` covers the environment setup).
3. Build Phase 1 MVP: lead form → pipeline → follow-up task.
