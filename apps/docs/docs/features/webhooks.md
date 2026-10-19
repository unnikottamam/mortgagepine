---
title: Lead webhooks
sidebar_position: 7
---

# Ad-platform lead webhooks

Public, per-org **`webhook_token`**-gated intake so leads from ad platforms (or a
Zapier/Make bridge) land straight in the inbox. Point a platform at:

```
POST /v1/webhooks/leads/{org_id}?platform=meta|google|generic&token=<webhook_token>
```

The URL + token are shown in **Settings → Lead capture webhook** (admin-only
`GET /v1/orgs/{org}/webhook-info`).

## Authentication

The token may arrive as the `?token=` query param, the `X-Webhook-Token` header,
or — for Google Lead Forms — a `google_key` field in the body. It is compared in
constant time. Meta's subscription handshake (`GET` with `hub.mode`,
`hub.verify_token`, `hub.challenge`) is supported on the same path.

## Payload shapes (`services/lead_intake.py`)

| `platform` | Shape | Source tag |
|---|---|---|
| `generic` | flat `{name, email, phone, message, source}` | `source` or `webhook` |
| `meta` | Meta Lead Ads `field_data: [{name, values}]` | `facebook` |
| `google` | Google Lead Form `user_column_data: [{column_id, string_value}]` | `google_ads` |

All three normalize to `{name, email, phone, message, source}`. A lead with
neither email nor phone is rejected (**422**).

## Processing

An accepted lead is **routed** to an agent (`routing.pick_assignee`), triggers
`notify_new_lead`, and is recorded in the audit log as `lead.created` with a
`system` actor and the caller's IP. Returns `201 {status, lead_id}`.

:::note Deferred
Raw Meta `leadgen` webhooks carry only a `leadgen_id` and require a Graph API
fetch with an app secret — deferred until a Meta app is connected. The resolved
`field_data` shape (Meta's test tool, Zapier, Make) works today.
:::
