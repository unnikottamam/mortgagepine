---
title: Affordability engine
sidebar_position: 4
---

# Affordability / qualification engine

A **deterministic** Canadian affordability estimator in
`services/qualification.py`, exposed at `POST /v1/qualify` and the
**Estimator** UI (`/app/qualify`). It is an _estimate_, not a lender approval.

## What it computes

From borrower inputs (income, debts, down payment, rate, amortization, property
costs) it produces:

- **GDS / TDS** ratios and whether they pass.
- The **mortgage stress test** — qualifying at the greater of the contract rate
  + 2% and the minimum qualifying rate (MQR).
- **Max monthly payment** and **max mortgage** / purchase price.
- **LTV**, down-payment tier, insured vs. conventional, and the **CMHC premium**
  (with the 30-year surcharge), honoring the insured cap ($1.5M).

## Versioned rules

Regulatory values (CMHC premium bands, LTT, down-payment tiers, insured cap)
change over time, so the ruleset is **versioned**: each result is stamped with a
`RULES_VERSION` (e.g. `ca-2026-10`). Values were verified against CMHC/Ratehub.
Unit tests cover the engine.

## Human-in-the-loop income

On the contact page, the estimator can be fed `annual_income` derived from
**confirmed** documents only (`services/income.py`, preferring T4 > NOA >
paystub) — never from unreviewed AI output. See [Documents](./documents).

:::info Estimate, not approval
The engine never pulls credit and never approves a loan. Real approvals require a
consent-gated credit pull and lender submission — a regulated later phase.
:::
