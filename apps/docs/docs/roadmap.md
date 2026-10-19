---
title: Roadmap & status
sidebar_position: 14
---

# Roadmap & status

Phases are delivered incrementally; `PLAN.md` holds the detailed, authoritative
roadmap. Status below reflects what's built in the codebase.

## ✅ Phase 1 — Foundation & auth

- Monorepo, multi-tenant hostname routing, API-driven frontend.
- FastAPI auth: bcrypt + JWT, `login` / `me` / `register`; httpOnly cookie;
  `/app` gated by the `(dashboard)` layout.
- Leads inbox, pipeline board, contact timeline, tasks, dashboard.

## ✅ Phase 2 — Communication & automation

- Email adapter (Resend + console fallback), templates with `{{merge}}` fields.
- Drip & stage **sequences** (self-serve builder) + enrollment processing.
- **Lead routing** (auto-assign + reassign).
- **Calendar**: provider-agnostic ICS, in-app agenda + month grid, timezones,
  conflict detection, reminders (24h + configurable), public self-booking,
  recurring meetings, attendees/RSVP, drag-to-reschedule, per-org availability.

## 🔄 Phase 3 — Website & documents _(in progress)_

- ✅ Tenant public site: affordability estimator, contact form, self-booking.
- ⏭ **Client light-portal** (status + document upload) — _next up_.
- ⏭ **Per-deal document checklist** (required docs, expiry/version).
- ⏭ Editable per-agent landing pages, SEO polish.

## 🔄 Phase 4 — Reporting, integrations, scale

- ✅ **Reports / analytics** — pipeline by stage, conversion by source, funded
  volume, estimated commission.
- ✅ **Audit log** — immutable trail, admin-only UI, filters + CSV export.
- ✅ **Ad-platform lead webhooks** — generic / Meta / Google intake.
- ✅ **Document storage hardening** — Cloudflare R2, signed URLs, encryption at
  rest (with local fallback).
- ⏭ CRM/LOS bridges, e-sign, multi-tenant billing _(need vendor accounts)_.

## ✅ Phase 5 — Affordability / qualification engine

- Deterministic GDS/TDS + stress test → max mortgage; versioned rules
  (`RULES_VERSION`); estimator UI; LTV / down-payment tiers / CMHC premium.

## ✅ Phase 6 — Document intelligence

- Claude-vision extraction (async), agent review/confirm, income derived from
  **confirmed** documents only.

## ⏭ Phase 7 — Regulated core _(gated on agreements)_

- Consent-gated credit pull (Equifax/TransUnion Canada).
- Lender submission to Canadian origination networks.
- These make the final approval; MortgagePine orchestrates with a human in the
  loop at every money-affecting step.

## Deferred (need external credentials)

- Two-way calendar sync (CalDAV / provider OAuth).
- Raw Meta `leadgen` webhooks (Graph fetch + app secret).
- Sanity CMS scaffold.
