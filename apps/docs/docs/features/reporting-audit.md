---
title: Reporting & audit
sidebar_position: 6
---

# Reporting & audit

## Reports (`/app/reports`)

`GET /v1/orgs/{org}/reports` returns org-scoped aggregates (SQL `GROUP BY` /
`date_trunc`), rendered as KPI cards + simple visualizations:

- **Open pipeline value** and count by `DealStage` (active stages).
- **Funded volume** — total and over the last 6 months.
- **Lead → deal conversion** overall and **by source** (ROI).
- **Estimated commission** — a labelled estimate (1% of funded volume), not a
  payout.

## Audit log (`/app/audit`) — admin/owner only

An immutable, org-scoped trail of _who did what_, gated by `require_admin`.
Recorded via `services/audit.record(...)` from mutating endpoints:

- `auth.login`
- `lead.status_changed`, `lead.assigned`, `lead.converted`, `lead.created`
  (webhook — `system` actor)
- `deal.created`, `deal.stage_changed`
- `contact.created`
- `document.confirmed`, `document.downloaded`
- `meeting.deleted`
- `settings.updated`

Each entry stores `action`, `entity_type`, `entity_id`, `summary`, `ip`, and a
**denormalized `actor_email`** (so the trail survives user deletion). The actor
is `system` for unauthenticated events (public booking, webhooks).

:::warning No sensitive values in summaries
Audit summaries describe the action, never the data — no SSNs, bank, or credit
values. For example: _"Confirmed T4 document 'paystub.pdf'"_, not the figures.
See [Compliance](../compliance).
:::

**Filtering & export.** The list is filterable by action and actor and paginated
(`GET …/audit`). `GET …/audit.csv` streams the (filtered) trail as a CSV
download; the UI's **Export CSV** button fetches it through a server action so the
JWT stays server-side.
