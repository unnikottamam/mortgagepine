---
title: Data model
sidebar_position: 4
---

# Data model

SQLAlchemy 2 models live in `apps/api/app/models.py`; migrations in
`apps/api/alembic/`. Every tenant-owned table carries `organization_id` (indexed,
`ON DELETE CASCADE`). IDs are random 32-char hex strings.

## Entity relationships

```
Organization 1───* User
     │
     ├──* Lead ──────────────▶ Contact (optional, once converted)
     ├──* Contact 1──* Deal
     │        │   1──* Activity        (timeline)
     │        │   1──* Document
     │        │   1──* Meeting 1──* MeetingAttendee
     │        └─ 1──* SequenceEnrollment
     ├──* Task
     ├──* EmailTemplate
     ├──* Sequence 1──* SequenceStep ──▶ EmailTemplate
     ├──* LandingPage
     └──* AuditLog
```

## Core entities

### Organization
The tenant. Holds branding/slug/custom domain plus per-org settings:
`timezone`, calendar working hours (`work_start_hour`, `work_end_hour`,
`slot_minutes`, `workdays`, `reminder_lead_minutes`), and the opaque tokens
`ics_token` (calendar feed) and `webhook_token` (inbound lead webhooks).

### User
An agent/admin/owner. `role ∈ {OWNER, ADMIN, AGENT}` (`Role`). bcrypt
`password_hash`; belongs to one organization.

### Lead
An inbound inquiry. `status ∈ {NEW, CONTACTED, QUALIFIED, CONVERTED, LOST}`
(`LeadStatus`). Carries `source` (for ROI reporting), `assignee_id` (auto-routed),
and an optional `contact_id` once converted.

### Contact
A person in the CRM. `first_name` required; `email`, `phone` (stored as 10 NANP
digits, formatted on display), `address`; `owner_id` (the agent).

### Deal
A mortgage opportunity tied to a contact. `stage` is the lifecycle enum
(`DealStage`, below); plus `loan_amount`, `interest_rate`, `product`, `lender`,
`closing_date`.

### Activity
A timeline event on a contact. `type ∈ {NOTE, CALL, EMAIL, SMS, MEETING, …}`
(`ActivityType`) + free-text `body`.

## Mortgage lifecycle — `DealStage`

```
INQUIRY → PRE_QUAL → PRE_APPROVAL → APPLICATION → PROCESSING →
UNDERWRITING → CONDITIONAL_APPROVAL → CLEAR_TO_CLOSE → FUNDED → POST_CLOSE
                                                              (or → LOST)
```

Reporting treats `FUNDED` as closed-won and excludes `LOST` from the active
pipeline.

## Calendar

### Meeting
`start_at` / `end_at` stored as UTC (`timestamptz`); interpreted/displayed in the
org timezone. Has `owner_id`, `contact_id`, optional `location`/`notes`,
`series_id` (recurring group), and `reminder_sent_at` / `reminder2_sent_at`
guards for the two reminders.

### MeetingAttendee
An invited guest with `status ∈ {PENDING, ACCEPTED, DECLINED}` (`RsvpStatus`) and
an opaque `token` for one-click public RSVP.

## Documents

### Document
An uploaded client file. `doc_type ∈ {PAYSTUB, T4, NOA, BANK_STATEMENT, ID,
OTHER}` (`DocumentType`); `status ∈ {PENDING, EXTRACTED, CONFIRMED, FAILED}`
(`DocumentStatus`). `storage_key` points at the storage backend;
`extracted` holds AI-drafted fields (a **draft** until `CONFIRMED` by an agent —
human in the loop). `confirmed_by` / `confirmed_at` record the review.

## Automation

### EmailTemplate
`name`, `subject`, `body` with `{{merge_field}}` placeholders.

### Sequence / SequenceStep / SequenceEnrollment
A drip sequence: `trigger ∈ {MANUAL, DEAL_STAGE}` (+ `trigger_stage`), ordered
`SequenceStep`s (each `delay_hours` after the previous, pointing at a template).
A `SequenceEnrollment` tracks a contact's progress: `status ∈ {ACTIVE, COMPLETED,
CANCELLED}`, `current_step`, `next_run_at`.

## Compliance

### AuditLog
Immutable, org-scoped record of _who did what_: `action`, `entity_type`,
`entity_id`, `summary`, `ip`, and a **denormalized `actor_email`** so the trail
survives user deletion. Summaries never contain sensitive values. See
[Compliance](./compliance).

### LandingPage
Per-org marketing page record (`slug`, `title`, `published`) — the seed for
editable broker sites (Phase 3).
