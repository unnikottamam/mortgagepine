"""Deterministic Canadian mortgage affordability / qualification engine.

Phase 5 (see PLAN.md §8, §11). Plain, testable Python — NO ML in the number that
matters. It outputs a PRE-QUALIFICATION ESTIMATE, never a lender approval.

IMPORTANT: the constants below are regulatory and CHANGE over time. They live in
a single versioned RULES block. Each result records the rule version, so
historical estimates stay reproducible. Re-verify against CMHC / OSFI before
relying on them in production.
"""

from __future__ import annotations

from dataclasses import dataclass, field

# --- Versioned rule set. Verified against CMHC / OSFI / provincial sources,
# Oct 2026. Adds MB/SK/NB/NS/PE/NL land-transfer handling and 30-year insured
# amortization eligibility (first-time buyers / new builds). ---
RULES_VERSION = "ca-2026-11"

# GDS/TDS ceilings (insured, CMHC).
MAX_GDS = 0.39
MAX_TDS = 0.44
# Stress test: qualify at the greater of (contract rate + buffer) or the floor.
STRESS_BUFFER = 0.02
STRESS_FLOOR = 0.0525

# Insured (high-ratio) financing rules.
INSURED_PRICE_CAP = 1_500_000.0  # insurance unavailable at/above this price
DP_TIER_THRESHOLD = 500_000.0  # 5% on first 500k, 10% on the portion above
DP_TIER1_RATE = 0.05
DP_TIER2_RATE = 0.10
CONVENTIONAL_MIN_DP = 0.20  # 20% down => no insurance required

# CMHC premium as a % of the (pre-premium) mortgage, by loan-to-value band.
CMHC_PREMIUM_TIERS: list[tuple[float, float]] = [
    (0.65, 0.0060),
    (0.75, 0.0170),
    (0.80, 0.0240),
    (0.85, 0.0280),
    (0.90, 0.0310),
    (0.95, 0.0400),
]
CMHC_30YR_SURCHARGE = 0.0020  # +0.20% when amortization >= 30yr (insured)

# --- Land transfer tax (LTT/PTT) + closing costs. Verified vs provincial
# sources Oct 2026. Municipal variations (Toronto luxury >$3M tiers, Quebec
# and Nova Scotia municipalities) are simplified; treat as an estimate. ---
PROVINCIAL_LTT_BRACKETS: dict[str, list[tuple[float | None, float]]] = {
    # (upper bound of band or None, marginal rate)
    "ON": [(55_000, 0.005), (250_000, 0.01), (400_000, 0.015), (2_000_000, 0.02), (None, 0.025)],
    "BC": [(200_000, 0.01), (2_000_000, 0.02), (3_000_000, 0.03), (None, 0.05)],
    "QC": [(58_900, 0.005), (294_600, 0.01), (None, 0.015)],
    "MB": [(30_000, 0.0), (90_000, 0.005), (150_000, 0.01), (200_000, 0.015), (None, 0.02)],
}
# Toronto municipal LTT mirrors the provincial lower bands (luxury tiers omitted).
TORONTO_MLTT_BRACKETS = PROVINCIAL_LTT_BRACKETS["ON"]
# Flat-rate provinces (marginal brackets not used); indicative, municipally varying.
FLAT_LTT_RATES = {
    "NB": 0.01,   # New Brunswick — 1% of assessed value/price
    "PE": 0.01,   # Prince Edward Island — 1% (FTB exemption below)
    "NS": 0.015,  # Nova Scotia — municipal deed transfer tax; Halifax ~1.5%
    "NL": 0.004,  # Newfoundland & Labrador — indicative ~0.4%
}
# No land-transfer tax; only title-registration fees (counted in closing costs).
NO_LTT_PROVINCES = {"AB", "SK"}
OTHER_LTT_FLAT_RATE = 0.01  # indicative fallback for unmodelled provinces

ON_FTB_MAX_REBATE = 4_000.0
TORONTO_FTB_MAX_REBATE = 4_475.0
BC_FTB_FULL_THRESHOLD = 835_000.0
BC_FTB_PARTIAL_CEILING = 860_000.0
PE_FTB_EXEMPT_CEILING = 200_000.0  # PEI first-time buyers exempt up to this price

CLOSING_COSTS = {
    "legal": 1_500.0,
    "title_insurance": 400.0,
    "inspection": 500.0,
    "appraisal": 400.0,
}
AB_LAND_TITLE_FEES = 300.0  # Alberta has no LTT; indicative registration fees
SK_TITLE_FEE_RATE = 0.003  # Saskatchewan ISC land-title transfer fee (~0.3%)

# PST/QST payable UP FRONT on the CMHC premium (not financeable) — indicative.
PST_ON_PREMIUM = {"ON": 0.08, "QC": 0.09, "SK": 0.06, "MB": 0.07}

# --- GST/HST New Housing Rebate (new/substantially-renovated primary homes).
# Verified vs CRA RC4028 / Memo 19-3-10 / Dept. of Finance, Oct 2026. Provincial
# figures (NS/QC) are indicative — verify each province's revenue page. ---
GST_RATE = 0.05
HST_PROVINCIAL_PORTION = {"ON": 0.08, "NB": 0.10, "NS": 0.10, "NL": 0.10, "PE": 0.10}
QST_RATE = 0.09975
# Existing federal rebate: 36% of GST, full to $350k, linear phase-out to $450k.
FED_REBATE_MAX = 6_300.0
FED_FULL_THRESHOLD = 350_000.0
FED_PHASEOUT_TOP = 450_000.0
# First-Time Home Buyers' GST rebate (Bill C-4, in force 2026): 100% of GST, full
# to $1M (max $50k), linear phase-out to $1.5M, $0 at/above.
FTHB_REBATE_MAX = 50_000.0
FTHB_FULL_THRESHOLD = 1_000_000.0
FTHB_PHASEOUT_TOP = 1_500_000.0
# Ontario: 75% of the 8% provincial portion = 6% of price, capped $24k (flat above $400k).
ON_REBATE_RATE = 0.75 * 0.08
ON_REBATE_MAX = 24_000.0
# Nova Scotia: first-time buyers only, 18.75% of the provincial portion, max $3k.
NS_REBATE_RATE = 0.1875
NS_REBATE_MAX = 3_000.0
# Quebec QST rebate: 50% of QST, max $9,975 (to $200k), phase-out to $300k.
QST_REBATE_MAX = 9_975.0
QST_FULL_THRESHOLD = 200_000.0
QST_PHASEOUT_TOP = 300_000.0


def gst_hst_rebate(price: float, province: str | None, first_time_buyer: bool = False) -> dict:
    """GST/HST New Housing Rebate estimate for a new/substantially-renovated home
    that is the buyer's primary residence. `price` is the pre-tax price.

    Covers the federal 36% rebate, the 2025 First-Time Home Buyers' GST rebate
    (up to $50k, to a $1.5M ceiling), and the Ontario / Nova Scotia / Quebec
    provincial rebates. Provincial pieces beyond Ontario are indicative.
    """
    prov = (province or "OTHER").upper()
    gst = GST_RATE * price

    # Provincial sales-tax portion.
    if prov in HST_PROVINCIAL_PORTION:
        provincial_tax = HST_PROVINCIAL_PORTION[prov] * price
        provincial_label = f"HST provincial portion ({round(HST_PROVINCIAL_PORTION[prov] * 100)}%)"
    elif prov == "QC":
        provincial_tax = QST_RATE * price
        provincial_label = "QST (9.975%)"
    else:
        provincial_tax = 0.0
        provincial_label = None

    # Existing federal rebate (36% of GST), phased out $350k–$450k.
    if price <= FED_FULL_THRESHOLD:
        existing = FED_REBATE_MAX
    elif price < FED_PHASEOUT_TOP:
        existing = FED_REBATE_MAX * (FED_PHASEOUT_TOP - price) / 100_000
    else:
        existing = 0.0

    federal_rebate = existing
    federal_rebate_type = "standard" if existing > 0 else "none"
    notes = ["ESTIMATE ONLY — rebates require a NEW/substantially-renovated home as your primary residence."]

    if first_time_buyer:
        capped_gst = min(FTHB_REBATE_MAX, gst)
        if price <= FTHB_FULL_THRESHOLD:
            fthb = capped_gst
        elif price < FTHB_PHASEOUT_TOP:
            fthb = capped_gst * (FTHB_PHASEOUT_TOP - price) / 500_000
        else:
            fthb = 0.0
        if fthb >= federal_rebate:
            federal_rebate = fthb
            federal_rebate_type = "first_time_buyer"
        notes.append(
            "First-Time Home Buyers' GST rebate applied (once per lifetime; you must be the "
            "home's first occupant; agreement signed before 2031). Verify eligibility."
        )

    federal_rebate = min(federal_rebate, gst)  # never exceeds GST actually paid

    # Provincial rebate.
    provincial_rebate = 0.0
    if prov == "ON":
        provincial_rebate = min(ON_REBATE_MAX, ON_REBATE_RATE * price)
    elif prov == "NS" and first_time_buyer:
        provincial_rebate = min(NS_REBATE_MAX, NS_REBATE_RATE * (HST_PROVINCIAL_PORTION["NS"] * price))
        notes.append("Nova Scotia rebate applies to first-time buyers only (indicative — verify).")
    elif prov == "QC":
        if price <= QST_FULL_THRESHOLD:
            provincial_rebate = min(QST_REBATE_MAX, 0.5 * provincial_tax)
        elif price < QST_PHASEOUT_TOP:
            provincial_rebate = QST_REBATE_MAX * (QST_PHASEOUT_TOP - price) / 100_000
        notes.append("Quebec QST rebate is indicative — verify against Revenu Québec.")
    provincial_rebate = min(provincial_rebate, provincial_tax)

    total_tax = gst + provincial_tax
    total_rebate = federal_rebate + provincial_rebate
    return {
        "rules_version": RULES_VERSION,
        "price": round(price, 2),
        "province": prov,
        "first_time_buyer": first_time_buyer,
        "gst": round(gst, 2),
        "provincial_tax": round(provincial_tax, 2),
        "provincial_tax_label": provincial_label,
        "total_tax_before_rebate": round(total_tax, 2),
        "federal_rebate": round(federal_rebate, 2),
        "federal_rebate_type": federal_rebate_type,
        "provincial_rebate": round(provincial_rebate, 2),
        "total_rebate": round(total_rebate, 2),
        "net_tax": round(total_tax - total_rebate, 2),
        "notes": notes,
    }


def _marginal(amount: float, brackets: list[tuple[float | None, float]]) -> float:
    tax = 0.0
    prev = 0.0
    for limit, rate in brackets:
        cap = amount if limit is None else min(amount, limit)
        if cap > prev:
            tax += (cap - prev) * rate
            prev = cap
        if limit is not None and amount <= limit:
            break
    return tax


def compute_ltt(
    price: float, province: str, first_time: bool, toronto: bool
) -> tuple[float, float, float]:
    """Return (gross_ltt, rebate, net_ltt) for a purchase price."""
    p = (province or "OTHER").upper()
    if p in NO_LTT_PROVINCES:
        return 0.0, 0.0, 0.0  # no LTT; title fees counted in closing costs
    if p == "BC":
        gross = _marginal(price, PROVINCIAL_LTT_BRACKETS["BC"])
        rebate = 0.0
        if first_time:
            if price <= BC_FTB_FULL_THRESHOLD:
                rebate = gross
            elif price <= BC_FTB_PARTIAL_CEILING:
                span = BC_FTB_PARTIAL_CEILING - BC_FTB_FULL_THRESHOLD
                rebate = gross * (BC_FTB_PARTIAL_CEILING - price) / span
        return round(gross, 2), round(rebate, 2), round(gross - rebate, 2)
    if p in PROVINCIAL_LTT_BRACKETS:  # ON, QC, MB
        prov = _marginal(price, PROVINCIAL_LTT_BRACKETS[p])
        muni = _marginal(price, TORONTO_MLTT_BRACKETS) if (p == "ON" and toronto) else 0.0
        gross = prov + muni
        rebate = 0.0
        if first_time and p == "ON":  # ON is the only bracketed province with a FTB rebate
            rebate += min(prov, ON_FTB_MAX_REBATE)
            if toronto:
                rebate += min(muni, TORONTO_FTB_MAX_REBATE)
        return round(gross, 2), round(rebate, 2), round(gross - rebate, 2)
    if p in FLAT_LTT_RATES:
        gross = price * FLAT_LTT_RATES[p]
        rebate = gross if (p == "PE" and first_time and price <= PE_FTB_EXEMPT_CEILING) else 0.0
        return round(gross, 2), round(rebate, 2), round(gross - rebate, 2)
    gross = price * OTHER_LTT_FLAT_RATE
    return round(gross, 2), 0.0, round(gross, 2)


def closing_cost_items(province: str, price: float = 0.0) -> dict[str, float]:
    items = dict(CLOSING_COSTS)
    p = (province or "").upper()
    if p == "AB":
        items["land_title_fees"] = AB_LAND_TITLE_FEES
    elif p == "SK":
        items["title_transfer_fee"] = round(price * SK_TITLE_FEE_RATE, 2)
    return items


def estimate_closing(
    price: float,
    down_payment: float,
    province: str | None,
    first_time: bool = False,
    toronto: bool = False,
    amortization_years: int = 25,
) -> dict:
    """Standalone cash-to-close estimate for a purchase: down payment, land
    transfer tax (net of rebate), CMHC premium + PST on it (if insured), and the
    usual legal/title/inspection/appraisal items. An estimate; municipal
    variations are simplified."""
    prov = (province or "OTHER").upper()
    mortgage = max(0.0, price - down_payment)
    ltv = mortgage / price if price > 0 else 0.0
    insured = ltv > 0.80 and price < INSURED_PRICE_CAP
    premium_rate = cmhc_premium_rate(ltv, amortization_years) if insured else 0.0
    premium = round(premium_rate * mortgage, 2)
    pst_on_premium = round(premium * PST_ON_PREMIUM.get(prov, 0.0), 2)

    _gross, rebate, net_ltt = compute_ltt(price, prov, first_time, toronto)
    items = closing_cost_items(prov, price)
    other = round(sum(items.values()), 2)
    # Premium itself is financed into the mortgage; only the PST on it is cash.
    total_closing = round(net_ltt + other + pst_on_premium, 2)
    return {
        "rules_version": RULES_VERSION,
        "price": round(price, 2),
        "down_payment": round(down_payment, 2),
        "mortgage": round(mortgage, 2),
        "ltv": round(ltv, 4),
        "insured": insured,
        "cmhc_premium": premium,
        "pst_on_premium": pst_on_premium,
        "land_transfer_tax": net_ltt,
        "ltt_rebate": rebate,
        "closing_items": items,
        "total_closing_costs": total_closing,
        "cash_to_close": round(down_payment + total_closing, 2),
    }


@dataclass
class QualificationInput:
    annual_income: float  # verified gross annual income
    monthly_debts: float = 0.0  # other monthly debt obligations
    property_taxes_monthly: float = 0.0
    heating_monthly: float = 0.0
    condo_fees_monthly: float = 0.0
    # Rental / investment property: gross monthly rent, and the fraction a lender
    # counts toward qualifying income (add-back method; commonly 50%, up to ~80%).
    rental_income_monthly: float = 0.0
    rental_offset_rate: float = 0.50
    contract_rate: float = 0.05  # annual, e.g. 0.05 = 5%
    amortization_years: int = 25
    down_payment: float = 0.0  # optional; enables purchase-price / LTV / CMHC
    # Optional, SELF-REPORTED for estimates only (no SIN / no bureau pull).
    # A verified hard credit check happens at application (Phase 7).
    credit_score: int | None = None
    # Optional closing-cost estimate (needs a down payment to have a price):
    province: str | None = None  # ON | BC | AB | QC | MB | SK | NB | NS | PE | NL | OTHER
    first_time_buyer: bool = False
    toronto: bool = False
    # A newly built home: with a first-time buyer, enables 30yr insured amortization.
    new_build: bool = False


@dataclass
class QualificationResult:
    rules_version: str
    qualifying_rate: float
    max_monthly_payment: float
    gds_limited_payment: float
    tds_limited_payment: float
    max_mortgage: float
    is_estimate: bool = True
    amortization_years: int = 25  # the amortization actually used in the estimate
    # Rental income folded into qualifying income (add-back), when supplied:
    rental_income_monthly: float | None = None
    rental_offset_rate: float | None = None
    counted_rental_income: float | None = None
    # Down-payment-derived (only populated when down_payment > 0):
    down_payment: float | None = None
    purchase_price: float | None = None
    ltv: float | None = None
    insured: bool | None = None
    cmhc_premium_rate: float | None = None
    cmhc_premium: float | None = None
    total_mortgage: float | None = None  # mortgage + financed premium
    min_down_payment: float | None = None
    insurance_eligible: bool | None = None
    # Self-reported credit (estimate only; not a verified bureau score):
    credit_score: int | None = None
    credit_band: str | None = None
    credit_source: str | None = None  # "self_reported" when a score is supplied
    # Closing costs (only when province + down payment are supplied):
    province: str | None = None
    land_transfer_tax: float | None = None  # net of rebate
    ltt_rebate: float | None = None
    closing_costs: dict[str, float] | None = None
    total_closing_costs: float | None = None  # net LTT + other items
    cash_to_close: float | None = None  # down payment + total closing costs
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


def min_down_payment(price: float) -> float:
    """Minimum required down payment for a purchase price (Canadian tiers)."""
    if price >= INSURED_PRICE_CAP:
        return price * CONVENTIONAL_MIN_DP
    if price <= DP_TIER_THRESHOLD:
        return price * DP_TIER1_RATE
    return DP_TIER_THRESHOLD * DP_TIER1_RATE + (price - DP_TIER_THRESHOLD) * DP_TIER2_RATE


def credit_band(score: int) -> str:
    """Rough Canadian credit band (indicative; lenders set their own cutoffs)."""
    if score >= 760:
        return "Excellent"
    if score >= 700:
        return "Very good"
    if score >= 660:
        return "Good"
    if score >= 600:
        return "Fair"
    return "Poor"


def _credit_note(score: int) -> str:
    """Indicative lender-tier hint from a SELF-REPORTED score (not verified)."""
    if score >= 680:
        tier = "strong — A-lender / insured eligible, best rates"
    elif score >= 600:
        tier = "borderline — most A-lenders, insured financing may need review"
    else:
        tier = "below typical minimums — likely alternative/B-lender or more down"
    return (
        f"Self-reported credit {score} ({credit_band(score)}): {tier}. "
        "Final rate and approval require a verified credit check at application."
    )


def cmhc_premium_rate(ltv: float, amortization_years: int) -> float:
    """CMHC premium rate for a given LTV (0 when LTV <= 80%, i.e. conventional)."""
    if ltv <= 0.80:
        return 0.0
    rate = CMHC_PREMIUM_TIERS[-1][1]
    for max_ltv, tier_rate in CMHC_PREMIUM_TIERS:
        if ltv <= max_ltv:
            rate = tier_rate
            break
    if amortization_years >= 30:
        rate += CMHC_30YR_SURCHARGE
    return rate


def qualify(data: QualificationInput) -> QualificationResult:
    """Compute the estimated maximum mortgage from income, debts, and stress test.

    If a down payment is supplied, also estimate purchase price, LTV, whether
    CMHC insurance is required, and the premium.
    """
    monthly_income = data.annual_income / 12.0
    # Rental add-back: count a fraction of gross rent as qualifying income.
    offset_rate = min(max(data.rental_offset_rate, 0.0), 1.0)
    counted_rent = max(0.0, data.rental_income_monthly) * offset_rate
    monthly_income += counted_rent
    qualifying_rate = max(data.contract_rate + STRESS_BUFFER, STRESS_FLOOR)

    housing_costs = (
        data.property_taxes_monthly + data.heating_monthly + data.condo_fees_monthly
    )
    gds_payment = MAX_GDS * monthly_income - housing_costs
    tds_payment = MAX_TDS * monthly_income - housing_costs - data.monthly_debts
    max_payment = max(0.0, min(gds_payment, tds_payment))

    def mortgage_at(amort: int) -> float:
        return round(max(0.0, _payment_to_principal(max_payment, qualifying_rate, amort)), 2)

    notes = [
        "ESTIMATE ONLY — not a lender approval.",
        f"Qualified at stress rate {round(qualifying_rate * 100, 2)}%.",
    ]

    down = data.down_payment
    thirty_plus = data.amortization_years >= 30
    ftb_or_new = data.first_time_buyer or data.new_build
    # 30-year amortization on an INSURED mortgage (<20% down) is only available to
    # first-time buyers or new builds. Clamp to 25yr when it would be insured but
    # isn't eligible, so the estimate doesn't overstate buying power.
    effective_amort = data.amortization_years
    if thirty_plus and not ftb_or_new:
        tentative = mortgage_at(data.amortization_years)
        tentative_insured = down and down > 0 and tentative > 0 and (tentative / (tentative + down)) > 0.80
        if tentative_insured:
            effective_amort = 25
            notes.append(
                "30-year amortization on an insured mortgage (<20% down) is only "
                "available to first-time buyers or new builds — estimated at 25 years."
            )
        elif not (down and down > 0):
            notes.append(
                "A 30-year amortization needs 20%+ down unless you're a first-time "
                "buyer or buying a new build."
            )

    max_mortgage = mortgage_at(effective_amort)

    result = QualificationResult(
        rules_version=RULES_VERSION,
        qualifying_rate=round(qualifying_rate, 4),
        max_monthly_payment=round(max_payment, 2),
        gds_limited_payment=round(max(0.0, gds_payment), 2),
        tds_limited_payment=round(max(0.0, tds_payment), 2),
        max_mortgage=max_mortgage,
        amortization_years=effective_amort,
        notes=notes,
    )

    if counted_rent > 0:
        result.rental_income_monthly = round(data.rental_income_monthly, 2)
        result.rental_offset_rate = round(offset_rate, 2)
        result.counted_rental_income = round(counted_rent, 2)
        notes.append(
            f"Rental income: {round(offset_rate * 100)}% of "
            f"{data.rental_income_monthly:,.0f}/mo rent counted as qualifying income "
            "(add-back; lenders vary — offset vs add-back, 50–80%)."
        )

    if down and down > 0 and max_mortgage > 0:
        purchase_price = max_mortgage + down
        ltv = max_mortgage / purchase_price
        insured = ltv > 0.80
        premium_rate = cmhc_premium_rate(ltv, effective_amort)
        premium = round(premium_rate * max_mortgage, 2)
        min_dp = round(min_down_payment(purchase_price), 2)
        eligible = True

        if insured and purchase_price >= INSURED_PRICE_CAP:
            eligible = False
            notes.append(
                f"Insurance unavailable at/above {INSURED_PRICE_CAP:,.0f}: "
                "20% down is required."
            )
        if down < min_dp:
            notes.append(
                f"Down payment is below the minimum for this price "
                f"(min ~{min_dp:,.0f})."
            )
        if insured:
            notes.append("CMHC insurance required (<20% down); premium financed into the loan.")
        else:
            notes.append("Conventional mortgage (20%+ down) — no CMHC premium.")
        notes.append("Premium financing slightly reduces purchasing power; treat as approximate.")

        result.down_payment = round(down, 2)
        result.purchase_price = round(purchase_price, 2)
        result.ltv = round(ltv, 4)
        result.insured = insured
        result.cmhc_premium_rate = round(premium_rate, 4)
        result.cmhc_premium = premium
        result.total_mortgage = round(max_mortgage + premium, 2)
        result.min_down_payment = min_dp
        result.insurance_eligible = eligible

        if data.province:
            _gross, rebate, net_ltt = compute_ltt(
                purchase_price, data.province, data.first_time_buyer, data.toronto
            )
            items = closing_cost_items(data.province, purchase_price)
            other = round(sum(items.values()), 2)
            result.province = data.province.upper()
            result.land_transfer_tax = net_ltt
            result.ltt_rebate = rebate
            result.closing_costs = items
            result.total_closing_costs = round(net_ltt + other, 2)
            result.cash_to_close = round(down + net_ltt + other, 2)
            notes.append(
                "Closing-cost estimate: land transfer tax + typical legal/title/"
                "inspection/appraisal. Municipal variations simplified."
            )
    else:
        notes.append("Add a down payment to estimate purchase price, LTV and CMHC premium.")

    if data.credit_score is not None:
        result.credit_score = data.credit_score
        result.credit_band = credit_band(data.credit_score)
        result.credit_source = "self_reported"
        notes.append(_credit_note(data.credit_score))

    return result
