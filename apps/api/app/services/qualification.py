"""Deterministic Canadian mortgage affordability / qualification engine.

Phase 5 (see PLAN.md §8, §11). This is plain, testable Python — NO ML in the
number that matters. It outputs a PRE-QUALIFICATION ESTIMATE, never a lender
approval.

IMPORTANT: the constants below are regulatory and CHANGE over time. They live in
a single versioned RULES block and MUST be verified against the current CMHC /
OSFI / regulator guidance before being relied on. Each result records the rule
version used, so historical estimates stay reproducible.
"""

from __future__ import annotations

from dataclasses import dataclass, field

# --- Versioned rule set. VERIFY these values before production use. ---
RULES_VERSION = "ca-draft-2026-10"

# GDS/TDS ceilings (insured, CMHC). VERIFY.
MAX_GDS = 0.39
MAX_TDS = 0.44
# Stress test: qualify at the greater of (contract rate + buffer) or the floor. VERIFY.
STRESS_BUFFER = 0.02
STRESS_FLOOR = 0.0525


@dataclass
class QualificationInput:
    annual_income: float  # verified gross annual income
    monthly_debts: float  # other monthly debt obligations
    property_taxes_monthly: float = 0.0
    heating_monthly: float = 0.0
    condo_fees_monthly: float = 0.0
    contract_rate: float = 0.05  # annual, e.g. 0.05 = 5%
    amortization_years: int = 25


@dataclass
class QualificationResult:
    rules_version: str
    qualifying_rate: float
    max_monthly_payment: float
    gds_limited_payment: float
    tds_limited_payment: float
    max_mortgage: float
    is_estimate: bool = True
    notes: list[str] = field(default_factory=list)


def _monthly_rate(annual: float) -> float:
    return annual / 12.0


def _payment_to_principal(payment: float, annual_rate: float, years: int) -> float:
    """Present value of an annuity: largest mortgage a monthly payment supports."""
    n = years * 12
    r = _monthly_rate(annual_rate)
    if r == 0:
        return payment * n
    return payment * (1 - (1 + r) ** -n) / r


def qualify(data: QualificationInput) -> QualificationResult:
    """Compute the estimated maximum mortgage from income, debts, and stress test."""
    monthly_income = data.annual_income / 12.0
    qualifying_rate = max(data.contract_rate + STRESS_BUFFER, STRESS_FLOOR)

    housing_costs = (
        data.property_taxes_monthly + data.heating_monthly + data.condo_fees_monthly
    )

    # GDS: housing costs only. TDS: housing + other debts.
    gds_payment = MAX_GDS * monthly_income - housing_costs
    tds_payment = MAX_TDS * monthly_income - housing_costs - data.monthly_debts
    max_payment = max(0.0, min(gds_payment, tds_payment))

    max_mortgage = _payment_to_principal(
        max_payment, qualifying_rate, data.amortization_years
    )

    return QualificationResult(
        rules_version=RULES_VERSION,
        qualifying_rate=round(qualifying_rate, 4),
        max_monthly_payment=round(max_payment, 2),
        gds_limited_payment=round(max(0.0, gds_payment), 2),
        tds_limited_payment=round(max(0.0, tds_payment), 2),
        max_mortgage=round(max(0.0, max_mortgage), 2),
        notes=[
            "ESTIMATE ONLY — not a lender approval.",
            f"Qualified at stress rate {round(qualifying_rate * 100, 2)}%.",
            "Down-payment tiers and CMHC premium not yet applied (Phase 5 TODO).",
        ],
    )
