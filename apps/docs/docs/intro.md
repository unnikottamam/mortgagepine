---
slug: /
title: Overview
sidebar_label: Overview
sidebar_position: 1
---

# MortgagePine

**MortgagePine** (repo codename `mgeneral`) is an all-in-one platform for independent
mortgage agents and small brokerages. It covers the full lifecycle from first
touch to funded loan and beyond:

- **Capture & route leads** from web forms, per-agent landing pages, referral
  links, and ad-platform webhooks.
- **Run a public web presence** — per-broker marketing sites with affordability
  estimators, contact forms, and self-service booking.
- **Manage clients** through the mortgage pipeline: _Inquiry → Pre-Qual →
  Pre-Approval → Application → Processing → Underwriting → Conditional Approval →
  Clear-to-Close → Funded → Post-Close._
- **Automate follow-up** with email templates and drip/stage sequences.
- **Qualify borrowers** with a deterministic, versioned affordability engine.
- **Extract documents** (paystubs, T4s, NOAs) with Claude vision + human review.
- **Report & stay compliant** — pipeline/conversion/commission analytics and an
  immutable audit trail over sensitive actions.

## Goals

1. **Never lose a lead** — every inquiry is captured, routed, and followed up.
2. **One system of record** — contacts, deals, documents, and communication in
   one place, structured around the mortgage lifecycle.
3. **Professional web presence** that feeds directly into the CRM.
4. **Automate the busywork** — sequences, reminders, status updates.
5. **Visibility** — pipeline, conversion, and commission reporting.
6. **Compliant by default** — PII handled safely; audit trail on sensitive data.

## Non-goals (for now)

- Not a loan origination system (LOS) or underwriting engine — MortgagePine
  **integrates** with those rather than replacing them.
- Credit pulls and direct lender submission are a regulated later phase, gated on
  bureau/lender agreements.

## How to read these docs

- **[Architecture](./architecture)** — the big picture: monorepo, the three web
  surfaces, and how data flows.
- **[Tech stack](./tech-stack)** and **[Data model](./data-model)** — the
  building blocks.
- **Codebase** — a tour of the [backend](./backend) and [frontend](./frontend).
- **Features** — how each capability actually works, end to end.
- **[API reference](./api-reference)**, **[Local dev](./local-dev)**,
  **[Deployment](./deployment)**, **[Compliance](./compliance)**, and the
  **[Roadmap](./roadmap)**.

:::note Source of truth
These docs are generated from, and kept in sync with, `PLAN.md` (analysis &
roadmap), `DEPLOY.md` (environments), `CLAUDE.md` (orientation), and the code in
`apps/api` and `apps/web`. When they disagree, the code wins — open an issue.
:::
