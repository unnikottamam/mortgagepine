---
title: Calendar & scheduling
sidebar_position: 2
---

# Calendar & scheduling

Provider-agnostic, built on the **iCalendar (ICS)** standard — not locked to
Google. Meeting times are stored as UTC (`timestamptz`) and interpreted/displayed
in the org timezone.

## In-app calendar (`/app/calendar`)

- **Agenda** (Upcoming / Past) and **Month grid** views.
- Create, reschedule, and delete appointments.
- **Drag-to-reschedule**: drag a chip to another day on the month grid (keeps the
  time of day, respects conflict detection).
- A **subscribe** link to the org's ICS feed (paste into Google/Outlook/Apple).

## Per-org availability (`/app/settings`)

Working hours (`work_start_hour`/`work_end_hour`), working days (`workdays`),
appointment length (`slot_minutes`), reminder lead time, and timezone. These
drive both the public booking slots and reminders.

## Recurring meetings

Weekly / biweekly / monthly × N occurrences, grouped by `series_id`. Recurrence
is computed on **local wall-clock time** then converted to UTC, so "every week at
9am" stays correct across daylight-saving transitions.

## Attendees & RSVP

Invite extra guests (`MeetingAttendee`); each gets an emailed `.ics` with
one-click **Accept / Decline** links handled by the public
`GET /v1/rsvp/{token}`. Statuses show on the meeting and are logged to the
contact timeline.

## Reminders

A Celery beat task sends **two** reminders per meeting: a 24-hour heads-up and a
near-time one at the org's configurable lead time. `reminder_sent_at` /
`reminder2_sent_at` guard against repeats.

## Conflict detection

Scheduling or rescheduling into an overlapping slot for the same agent returns
**409 Conflict**.

## Public self-booking

On a broker's tenant site, a visitor picks a free slot (working hours − booked,
in the org timezone) and books. This creates a **routed lead + contact +
meeting** and emails an `.ics` invite. Endpoints:
`GET /v1/orgs/{org}/booking/slots`, `POST /v1/orgs/{org}/booking`.

## Endpoints

`…/contacts/{id}/meetings` (create/list), `…/meetings` (org list, `?scope=`),
`PATCH/DELETE …/meetings/{id}`, `…/calendar-feed`, `…/calendar.ics?token=`.

:::note Deferred
Two-way sync (CalDAV / per-provider OAuth) is designed around the ICS standard
but needs each broker's calendar credentials, so it's deferred until accounts are
connected.
:::
