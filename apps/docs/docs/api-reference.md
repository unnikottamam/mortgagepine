---
title: API reference
sidebar_position: 10
---

# API reference

The FastAPI backend serves a versioned REST API under **`/v1`**. Interactive docs
are available at **`/docs`** (Swagger) and **`/redoc`** when the API is running.
All `/orgs/{org_id}/…` endpoints require a bearer JWT and enforce that the caller
belongs to that org; a few are **admin-only** (`require_admin`) or **public**
(tenant site, booking, webhooks, RSVP).

## Auth

| Method | Path | Notes |
|---|---|---|
| POST | `/v1/auth/login` | email + password → JWT |
| GET | `/v1/auth/me` | current user (validates the cookie/token) |
| POST | `/v1/auth/register` | new org + owner |

## Leads

| Method | Path | Notes |
|---|---|---|
| GET/POST | `/v1/orgs/{org}/leads` | list / create |
| GET | `/v1/leads/{org}` | (public capture helper) |
| PATCH | `/v1/orgs/{org}/leads/{id}` | status |
| PATCH | `/v1/orgs/{org}/leads/{id}/assign` | reassign |
| POST | `/v1/orgs/{org}/leads/{id}/convert` | → contact |

## Contacts, deals, tasks

| Method | Path | Notes |
|---|---|---|
| GET | `/v1/orgs/{org}/contacts` | list |
| GET/PATCH | `/v1/orgs/{org}/contacts/{id}` | detail / update |
| GET | `/v1/orgs/{org}/contacts/{id}/income` | income from confirmed docs |
| GET/POST | `/v1/orgs/{org}/deals` | list / create |
| PATCH | `/v1/orgs/{org}/deals/{id}` | stage |
| GET/POST | `/v1/orgs/{org}/tasks` | list / create |
| PATCH/DELETE | `/v1/orgs/{org}/tasks/{id}` | update / delete |
| GET | `/v1/orgs/{org}/dashboard` | dashboard counters |
| GET | `/v1/orgs/{org}/users` | org users |

## Documents

| Method | Path | Notes |
|---|---|---|
| GET/POST | `/v1/orgs/{org}/contacts/{id}/documents` | list / upload |
| PATCH | `/v1/orgs/{org}/documents/{id}` | confirm extracted fields |
| GET | `/v1/orgs/{org}/documents/{id}/download` | redirect-or-stream |

## Calendar

| Method | Path | Notes |
|---|---|---|
| GET/POST | `/v1/orgs/{org}/contacts/{id}/meetings` | list / create (recurring, attendees) |
| GET | `/v1/orgs/{org}/meetings` | org list (`?scope=upcoming|past|all`) |
| PATCH/DELETE | `/v1/orgs/{org}/meetings/{id}` | reschedule / delete |
| GET | `/v1/orgs/{org}/calendar-feed` | ICS subscribe URL |
| GET | `/v1/orgs/{org}/calendar.ics?token=` | public ICS feed |
| GET | `/v1/orgs/{org}/booking/slots` | public free slots |
| POST | `/v1/orgs/{org}/booking` | public self-booking |
| GET | `/v1/rsvp/{token}` | public attendee accept/decline |

## Automation

| Method | Path | Notes |
|---|---|---|
| GET/POST | `/v1/orgs/{org}/templates` | email templates |
| PATCH/DELETE | `/v1/orgs/{org}/templates/{id}` | |
| GET/POST | `/v1/orgs/{org}/sequences` | drip/stage sequences |
| GET/PATCH/DELETE | `/v1/orgs/{org}/sequences/{id}` | |

## Reporting, audit & settings

| Method | Path | Notes |
|---|---|---|
| GET | `/v1/orgs/{org}/reports` | analytics aggregates |
| GET | `/v1/orgs/{org}/audit` | audit trail (admin) — filter + paginate |
| GET | `/v1/orgs/{org}/audit.csv` | CSV export (admin) |
| GET/PATCH | `/v1/orgs/{org}/settings` | org/calendar settings |
| GET | `/v1/orgs/{org}/webhook-info` | lead-webhook URL + token (admin) |

## Qualification & webhooks

| Method | Path | Notes |
|---|---|---|
| POST | `/v1/qualify` | deterministic affordability estimate |
| GET | `/v1/webhooks/leads/{org}` | Meta subscription handshake |
| POST | `/v1/webhooks/leads/{org}` | inbound lead (`?platform=`, token-gated) |
| GET | `/v1/tenants/by-key/{key}` | resolve tenant by slug/domain |
| GET | `/health` | liveness |
