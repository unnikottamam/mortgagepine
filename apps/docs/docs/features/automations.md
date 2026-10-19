---
title: Communication & automation
sidebar_position: 3
---

# Communication & automation

## Email

Transactional email goes through `services/email.py` (Resend). When
`RESEND_API_KEY` is blank it **logs to the console**, so dev needs no mail
provider. Supports attachments (used for `.ics` invites). One-off emails from the
contact page are logged to the timeline as an `EMAIL` activity.

## Templates

`EmailTemplate`s have a `subject` and `body` with `{{merge_field}}` placeholders
rendered by `services/templating.py` (e.g. `{{first_name}}`). Managed in the
**Automations** UI (`/app/automations`). Endpoints: `GET/POST …/templates`,
`PATCH/DELETE …/templates/{id}`.

## Drip & stage sequences

A `Sequence` is an ordered set of `SequenceStep`s, each pointing at a template
and firing `delay_hours` after the previous step.

- **Trigger `MANUAL`** — an agent enrolls a contact from the contact page.
- **Trigger `DEAL_STAGE`** — entering a deal's `trigger_stage` auto-enrolls the
  contact (wired into the pipeline stage-change endpoint).

A `SequenceEnrollment` tracks each contact's progress (`current_step`,
`next_run_at`, `status`). The Celery beat task `process_sequences` runs every
60s, sends any due steps, and advances/completes enrollments.

Build and manage sequences in `/app/automations`; enroll from the contact page.
Endpoints: `GET/POST …/sequences`, `GET/PATCH/DELETE …/sequences/{id}`.
