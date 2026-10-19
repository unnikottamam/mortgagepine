---
title: Compliance & security
sidebar_position: 13
---

# Compliance & security

MortgagePine handles PII and financial data, so compliance is a first-class
concern, not an afterthought.

## Tenant isolation

Every tenant-owned row carries `organization_id`, and **every tenant-scoped query
is filtered by it**, enforced in the API service layer. The `require_org` /
`require_admin` dependencies reject cross-org access (403). Public endpoints
resolve the org from the URL and are gated by per-org tokens where they mutate.

## Authentication & roles

- Passwords hashed with **bcrypt**; sessions are **JWT** in an **httpOnly**
  cookie (`mg_token`) — not readable by client JS.
- Roles: `AGENT < ADMIN < OWNER`. Sensitive surfaces (audit log, webhook token)
  require `require_admin`.
- Set a strong `JWT_SECRET` in every non-dev environment.

## Human in the loop

No AI output affects money decisions on its own:

- Extracted document fields are a **draft** (`EXTRACTED`) until an agent reviews
  and **confirms** them (`CONFIRMED`).
- Only **confirmed** documents feed the affordability engine.
- The affordability engine is an **estimate**, never an approval; real approvals
  need a consent-gated credit pull and lender submission (a regulated later
  phase).

## Audit trail

An immutable [audit log](./features/reporting-audit) records who did what over
sensitive actions (logins, lead/deal/contact changes, document confirm/download,
settings). The actor email is **denormalized** so the trail survives user
deletion.

## Do not log sensitive values

Per `CLAUDE.md` and `PLAN.md`:

- **Never log full SSNs, bank details, or credit data.**
- Audit **summaries** describe the action, never the data (e.g. _"Confirmed T4
  document"_, not the figures). Document `extracted` contents are not logged.

## Documents at rest

- Stored in **Cloudflare R2** in prod (encrypted at rest by R2), with
  **short-lived signed URLs** for access.
- Optional app-layer **Fernet encryption** (`DOCUMENTS_ENCRYPTION_KEY`) adds
  defense in depth; encrypted files are only ever served via the API
  (decrypted), never a direct URL.
- Downloads are recorded in the audit log.

## Data residency

Postgres runs in a **Canadian region** (Neon) in production, and R2's
jurisdiction is chosen accordingly — see `PLAN.md` §7.1.
