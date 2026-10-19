---
title: Leads & CRM
sidebar_position: 1
---

# Leads & CRM

## Leads inbox (`/app/leads`)

Every inquiry becomes a `Lead` with a `source` (for ROI), captured from:

- public tenant-site forms (estimator, contact, booking),
- ad-platform **[webhooks](./webhooks)**,
- manual entry.

On creation a lead is **auto-routed** to an agent (`services/routing.pick_assignee`,
least-loaded) and `notify_new_lead` fires an instant auto-reply + agent alert.
Agents filter by `status` (`NEW → CONTACTED → QUALIFIED → CONVERTED → LOST`),
reassign, and **convert** a lead into a `Contact`.

Key endpoints: `GET/POST /v1/orgs/{org}/leads`,
`PATCH …/leads/{id}` (status), `PATCH …/leads/{id}/assign`,
`POST …/leads/{id}/convert`.

## Contacts (`/app/contacts`, `/app/contacts/[id]`)

The system of record for a person. The detail page composes every module:

- **Contact info** — name, email, phone (10-digit storage, formatted display),
  address.
- **Deals** — opportunities with stage, amount, product.
- **Documents** — upload, AI-extract, review/confirm, download
  ([Documents](./documents)).
- **Affordability** — run the estimator against income from confirmed docs
  ([Affordability](./affordability)).
- **Sequences** — enroll in drip/stage automations ([Automations](./automations)).
- **Meetings** — schedule/recurring/attendees ([Calendar](./calendar)).
- **Email** — send a templated message, logged to the timeline.
- **Activity timeline** — notes/calls/emails/meetings in chronological order.

## Pipeline (`/app/pipeline`)

Deals grouped by `DealStage` across the mortgage lifecycle. Moving a deal
`PATCH …/deals/{id}` can **trigger stage-based sequences** (enroll the contact)
and is written to the [audit log](./reporting-audit). Create deals with
`POST …/deals`.

## Tasks (`/app/tasks`)

Lightweight to-dos (`title`, `due_at`, `done`), optionally tied to a contact and
assignee. `GET/POST …/tasks`, `PATCH/DELETE …/tasks/{id}`.
