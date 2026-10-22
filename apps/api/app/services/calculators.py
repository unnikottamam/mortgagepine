"""Deterministic mortgage calculators (Canadian conventions).

Pure, testable functions — the payment-side companions to the affordability
engine in `qualification.py` (which owns GDS/TDS, the stress test, CMHC premiums,
land-transfer tax and closing costs; reused here, not duplicated).

Canadian fixed-rate mortgages compound interest SEMI-ANNUALLY, not in advance.
So the periodic rate for a payment frequency with m payments/year is
    i = (1 + j/2) ** (2/m) - 1
where j is the nominal annual rate. This differs from the US monthly-compounding
convention and materially changes the payment — get it right.
"""

from __future__ import annotations

import math
from dataclasses import dataclass, field

# Payment frequencies: label -> (payments per year, accelerated?). Accelerated
# options derive the payment from the MONTHLY payment (so you pay the equivalent
# of 13 monthly payments a year), which shortens the amortization.
FREQUENCIES: dict[str, tuple[int, bool]] = {
    "monthly": (12, False),
    "semimonthly": (24, False),
    "biweekly": (26, False),
    "accelerated_biweekly": (26, True),
    "weekly": (52, False),
    "accelerated_weekly": (52, True),
}

SEMI_ANNUAL_COMPOUNDING = 2


# --- Request dataclasses (used directly as FastAPI request bodies, like
# QualificationInput). Rates are fractions, e.g. 0.0499 = 4.99%. ---
@dataclass
class PaymentIn:
    principal: float
    annual_rate: float = 0.05
    amortization_years: int = 25
    frequency: str = "monthly"


@dataclass
class AmortizationIn:
    principal: float
    annual_rate: float = 0.05
    amortization_years: int = 25
    frequency: str = "monthly"
    extra_payment: float = 0.0


@dataclass
class PrepaymentPenaltyIn:
    balance: float
    annual_rate: float
    months_remaining: int
    rate_type: str = "fixed"
    comparison_rate: float | None = None


@dataclass
class DscrIn:
    noi: float  # annual net operating income (rents − vacancy − operating costs)
    annual_rate: float = 0.06
    amortization_years: int = 25
    loan_amount: float | None = None  # optional: the DSCR at this loan
    min_dscr: float = 1.20  # lender's required coverage (≈1.10 insured / 1.20–1.30 conv)


@dataclass
class LtvIn:
    property_value: float
    max_ltv: float = 0.80  # fraction; segment-specific (e.g. 0.65 HELOC, 0.55 reverse)
    existing_debt: float = 0.0  # mortgages/liens already on title


@dataclass
class RefinanceIn:
    balance: float  # current mortgage balance
    current_rate: float
    remaining_amortization_years: int
    new_rate: float
    new_amortization_years: int
    extra_funds: float = 0.0  # equity take-out / debt to consolidate, added to the new loan
    penalty: float = 0.0  # prepayment penalty to break the current mortgage
    costs: float = 0.0  # legal / appraisal / discharge
    property_value: float = 0.0  # optional: to flag the 80% refinance LTV cap
    frequency: str = "monthly"


@dataclass
class RenewalIn:
    balance: float
    remaining_amortization_years: int
    term_years: int = 5  # the upcoming term length to compare over
    offer_rate: float = 0.05  # the current lender's renewal offer
    market_rate: float = 0.0  # a better rate available by switching (0 => same as offer)
    frequency: str = "monthly"


@dataclass
class BridgeIn:
    amount: float
    annual_rate: float = 0.09
    days: int = 30
    admin_fee: float = 500.0  # lender set-up / admin fee (plus legal, often)


@dataclass
class RentalCashflowIn:
    purchase_price: float
    down_payment: float
    monthly_rent: float
    mortgage_rate: float = 0.05
    amortization_years: int = 30
    vacancy_rate: float = 0.03  # fraction of gross rent lost to vacancy
    operating_costs_monthly: float = 0.0  # tax + insurance + maintenance + mgmt + condo
    closing_costs: float = 0.0  # added to cash invested for cash-on-cash


@dataclass
class RentVsBuyIn:
    monthly_rent: float
    home_price: float
    down_payment: float
    mortgage_rate: float = 0.05
    amortization_years: int = 25
    horizon_years: int = 10
    rent_growth: float = 0.03  # annual
    appreciation: float = 0.03  # annual home-price growth
    investment_return: float = 0.05  # annual return on invested savings
    property_tax_monthly: float = 0.0
    maintenance_monthly: float = 0.0
    condo_fees_monthly: float = 0.0
    closing_costs: float = 0.0  # upfront purchase costs (LTT, legal, …)
    selling_cost_pct: float = 0.05  # realtor/legal on sale at the horizon


def periodic_rate(annual_nominal: float, payments_per_year: int) -> float:
    """Per-period rate under Canadian semi-annual compounding."""
    if annual_nominal <= 0:
        return 0.0
    base = 1 + annual_nominal / SEMI_ANNUAL_COMPOUNDING
    return base ** (SEMI_ANNUAL_COMPOUNDING / payments_per_year) - 1


def level_payment(principal: float, periodic: float, n_payments: int) -> float:
    """Blended payment that amortizes `principal` over `n_payments` periods."""
    if n_payments <= 0:
        return 0.0
    if periodic == 0:
        return principal / n_payments
    return principal * periodic / (1 - (1 + periodic) ** -n_payments)


@dataclass
class PaymentResult:
    frequency: str
    payments_per_year: int
    payment: float
    periodic_rate: float
    n_payments: int  # scheduled payments over the amortization
    total_paid: float
    total_interest: float
    effective_amortization_months: int  # may be < nominal for accelerated plans


def payment(
    principal: float, annual_rate: float, amortization_years: int, frequency: str = "monthly"
) -> PaymentResult:
    """Periodic payment for a mortgage, honouring accelerated plans."""
    if frequency not in FREQUENCIES:
        raise ValueError(f"unknown frequency: {frequency}")
    ppy, accelerated = FREQUENCIES[frequency]
    nominal_n = amortization_years * ppy
    per = periodic_rate(annual_rate, ppy)

    if accelerated:
        # Accelerated = the matching monthly payment, split across the period.
        monthly_per = periodic_rate(annual_rate, 12)
        monthly_pmt = level_payment(principal, monthly_per, amortization_years * 12)
        pmt = monthly_pmt / (2 if ppy == 26 else 4)
        n = _payoff_periods(principal, per, pmt)
    else:
        pmt = level_payment(principal, per, nominal_n)
        n = nominal_n

    total_paid = pmt * n
    return PaymentResult(
        frequency=frequency,
        payments_per_year=ppy,
        payment=round(pmt, 2),
        periodic_rate=round(per, 8),
        n_payments=n,
        total_paid=round(total_paid, 2),
        total_interest=round(total_paid - principal, 2),
        effective_amortization_months=round(n / ppy * 12),
    )


def _payoff_periods(principal: float, periodic: float, pmt: float) -> int:
    """How many periods a fixed payment takes to clear a balance (ceil)."""
    if pmt <= 0:
        return 0
    bal = principal
    n = 0
    # Cap the loop so a too-small payment can't spin forever.
    while bal > 0 and n < 100_000:
        bal = bal * (1 + periodic) - pmt
        n += 1
    return n


@dataclass
class ScheduleYear:
    year: int
    interest: float
    principal: float
    balance: float  # at year end


@dataclass
class AmortizationResult:
    frequency: str
    payment: float
    n_payments: int
    total_interest: float
    payoff_months: int
    years: list[ScheduleYear]
    # Only when an extra payment is applied — the baseline (no-extra) comparison:
    baseline_total_interest: float | None = None
    baseline_payoff_months: int | None = None
    interest_saved: float | None = None
    months_saved: int | None = None


def _run_schedule(
    principal: float, periodic: float, pmt: float, ppy: int, extra: float = 0.0
) -> tuple[list[ScheduleYear], float, int]:
    """Amortize to zero; return (yearly rows, total interest, payoff periods)."""
    bal = principal
    total_interest = 0.0
    years: list[ScheduleYear] = []
    yr_int = yr_prin = 0.0
    n = 0
    while bal > 0 and n < 100_000:
        interest = bal * periodic
        pay = min(pmt + extra, bal + interest)
        principal_paid = pay - interest
        bal = bal - principal_paid
        total_interest += interest
        yr_int += interest
        yr_prin += principal_paid
        n += 1
        if n % ppy == 0 or bal <= 0:
            years.append(ScheduleYear(
                year=(n + ppy - 1) // ppy,
                interest=round(yr_int, 2),
                principal=round(yr_prin, 2),
                balance=round(max(bal, 0.0), 2),
            ))
            yr_int = yr_prin = 0.0
    return years, round(total_interest, 2), n


def amortization(
    principal: float,
    annual_rate: float,
    amortization_years: int,
    frequency: str = "monthly",
    extra_payment: float = 0.0,
) -> AmortizationResult:
    """Full amortization, optionally with a recurring extra payment per period.

    When `extra_payment` > 0 the result also reports the interest and time saved
    versus the same mortgage with no extra payment.
    """
    base = payment(principal, annual_rate, amortization_years, frequency)
    ppy, accelerated = FREQUENCIES[frequency]
    per = periodic_rate(annual_rate, ppy)
    # Amortize with the UNROUNDED payment so a level mortgage clears in exactly its
    # term (rounding the payment to cents would otherwise add a tiny final period).
    if accelerated:
        sched_pmt = (level_payment(principal, periodic_rate(annual_rate, 12),
                                   amortization_years * 12) / (2 if ppy == 26 else 4))
    else:
        sched_pmt = level_payment(principal, per, amortization_years * ppy)

    years, total_interest, n = _run_schedule(principal, per, sched_pmt, ppy, extra_payment)
    result = AmortizationResult(
        frequency=frequency,
        payment=base.payment,
        n_payments=n,
        total_interest=total_interest,
        payoff_months=round(n / ppy * 12),
        years=years,
    )
    if extra_payment > 0:
        _b_years, b_interest, b_n = _run_schedule(principal, per, sched_pmt, ppy, 0.0)
        result.baseline_total_interest = b_interest
        result.baseline_payoff_months = round(b_n / ppy * 12)
        result.interest_saved = round(b_interest - total_interest, 2)
        result.months_saved = result.baseline_payoff_months - result.payoff_months
    return result


@dataclass
class PrepaymentPenaltyResult:
    rate_type: str
    three_month_interest: float
    ird: float
    penalty: float
    method: str  # which one applied
    notes: list[str] = field(default_factory=list)


def prepayment_penalty(
    balance: float,
    annual_rate: float,
    months_remaining: int,
    rate_type: str = "fixed",
    comparison_rate: float | None = None,
) -> PrepaymentPenaltyResult:
    """Estimate the penalty to break a closed mortgage early.

    - Variable: typically 3 months' interest.
    - Fixed: the GREATER of 3 months' interest and the interest-rate differential
      (IRD). IRD here uses the common broker approximation
      `balance * (rate - comparison_rate) * months_remaining/12`, where
      `comparison_rate` is the lender's current rate for a term matching the time
      left. Big-bank posted-rate IRD can be materially higher — an estimate only.
    """
    rate_type = (rate_type or "fixed").lower()
    three_month = balance * annual_rate * 3 / 12
    ird = 0.0
    notes = ["ESTIMATE ONLY — your lender's actual method (esp. posted-rate IRD) may differ."]
    if rate_type == "fixed":
        cmp_rate = comparison_rate if comparison_rate is not None else annual_rate
        diff = annual_rate - cmp_rate
        ird = max(0.0, balance * diff * months_remaining / 12)
        if diff <= 0:
            notes.append("Current rates are at/above your rate, so IRD is zero; 3-month interest applies.")
        penalty = max(three_month, ird)
        method = "ird" if ird >= three_month else "three_month_interest"
    else:
        penalty = three_month
        method = "three_month_interest"
        notes.append("Variable-rate mortgages are typically a flat 3 months' interest.")

    return PrepaymentPenaltyResult(
        rate_type=rate_type,
        three_month_interest=round(three_month, 2),
        ird=round(ird, 2),
        penalty=round(penalty, 2),
        method=method,
        notes=notes,
    )


@dataclass
class DscrResult:
    noi: float
    min_dscr: float
    annual_rate: float
    amortization_years: int
    max_loan: float  # largest loan whose debt service meets the min DSCR
    monthly_payment_at_max: float
    # Only when a loan_amount is supplied:
    loan_amount: float | None = None
    annual_debt_service: float | None = None
    dscr: float | None = None
    passes: bool | None = None
    notes: list[str] = field(default_factory=list)


def _payment_factor(annual_rate: float, years: int) -> float:
    """Monthly payment per $1 of loan (semi-annual compounding)."""
    per = periodic_rate(annual_rate, 12)
    n = years * 12
    if per == 0:
        return 1.0 / n
    return per / (1 - (1 + per) ** -n)


def dscr(data: DscrIn) -> DscrResult:
    """Commercial debt-service-coverage sizing: the max loan whose annual debt
    service keeps DSCR (NOI ÷ debt service) at or above the lender minimum, and
    the DSCR of a specific loan if one is given."""
    factor = _payment_factor(data.annual_rate, data.amortization_years)
    annual_per_dollar = 12 * factor
    # NOI / (min_dscr) = max annual debt service; divide by per-dollar annual cost.
    max_loan = (data.noi / data.min_dscr) / annual_per_dollar if annual_per_dollar else 0.0
    notes = [
        "ESTIMATE ONLY — lenders also apply LTV caps, cap-rate and sponsor review.",
        f"Sized to a minimum DSCR of {data.min_dscr:.2f}.",
    ]
    result = DscrResult(
        noi=round(data.noi, 2),
        min_dscr=data.min_dscr,
        annual_rate=data.annual_rate,
        amortization_years=data.amortization_years,
        max_loan=round(max(0.0, max_loan), 2),
        monthly_payment_at_max=round(max(0.0, max_loan) * factor, 2),
        notes=notes,
    )
    if data.loan_amount and data.loan_amount > 0:
        ads = data.loan_amount * annual_per_dollar
        result.loan_amount = round(data.loan_amount, 2)
        result.annual_debt_service = round(ads, 2)
        result.dscr = round(data.noi / ads, 3) if ads else None
        result.passes = result.dscr is not None and result.dscr >= data.min_dscr
    return result


@dataclass
class LtvResult:
    property_value: float
    max_ltv: float
    gross_max_loan: float
    existing_debt: float
    available: float  # new borrowing room after clearing existing debt


def max_loan_by_ltv(data: LtvIn) -> LtvResult:
    """Equity/LTV-driven sizing for products qualified on equity rather than
    income (private, bridge, land, HELOC, reverse)."""
    gross = data.property_value * data.max_ltv
    return LtvResult(
        property_value=round(data.property_value, 2),
        max_ltv=data.max_ltv,
        gross_max_loan=round(gross, 2),
        existing_debt=round(data.existing_debt, 2),
        available=round(max(0.0, gross - data.existing_debt), 2),
    )


def _interest_over(principal: float, periodic: float, pmt: float, periods: int) -> tuple[float, float]:
    """Interest paid and ending balance over a fixed number of periods."""
    bal = principal
    interest = 0.0
    for _ in range(max(0, periods)):
        if bal <= 0:
            break
        i = bal * periodic
        bal = bal + i - min(pmt, bal + i)
        interest += i
    return interest, max(0.0, bal)


REFI_MAX_LTV = 0.80  # refinances are capped at 80% LTV in Canada


@dataclass
class RefinanceResult:
    current_payment: float
    new_loan: float
    new_payment: float
    monthly_change: float  # positive = you save per period
    upfront_cost: float  # penalty + costs
    break_even_months: int | None  # None when there's no monthly saving
    current_remaining_interest: float
    new_total_interest: float
    interest_delta: float  # new − current (positive = more interest over the full run)
    max_refinance_loan: float | None  # 80% of value, when a value is given
    over_ltv_limit: bool
    frequency: str
    notes: list[str] = field(default_factory=list)


def refinance(data: RefinanceIn) -> RefinanceResult:
    """Compare the current mortgage with a refinanced one (new rate/amortization,
    optional equity take-out), netting the penalty + costs and the break-even."""
    ppy, _ = FREQUENCIES[data.frequency]
    cur = payment(data.balance, data.current_rate, data.remaining_amortization_years, data.frequency)
    new_loan = data.balance + max(0.0, data.extra_funds)
    new = payment(new_loan, data.new_rate, data.new_amortization_years, data.frequency)
    monthly_change = cur.payment - new.payment
    upfront = data.penalty + data.costs
    break_even = (
        math.ceil(upfront / monthly_change / ppy * 12) if monthly_change > 0 and upfront > 0 else None
    )
    cur_interest = round(cur.total_paid - data.balance, 2)
    max_refi = round(data.property_value * REFI_MAX_LTV, 2) if data.property_value else None
    over = bool(max_refi is not None and new_loan > max_refi)
    notes = ["ESTIMATE ONLY — confirm the penalty and the lender's actual rate/terms."]
    if over:
        notes.append(f"New loan exceeds the 80% refinance cap (~{max_refi:,.0f}).")
    if monthly_change <= 0:
        notes.append("The new payment isn't lower — refinancing may still make sense for equity or consolidation.")
    return RefinanceResult(
        current_payment=cur.payment,
        new_loan=round(new_loan, 2),
        new_payment=new.payment,
        monthly_change=round(monthly_change, 2),
        upfront_cost=round(upfront, 2),
        break_even_months=break_even,
        current_remaining_interest=cur_interest,
        new_total_interest=new.total_interest,
        interest_delta=round(new.total_interest - cur_interest, 2),
        max_refinance_loan=max_refi,
        over_ltv_limit=over,
        frequency=data.frequency,
        notes=notes,
    )


@dataclass
class RenewalResult:
    term_years: int
    payment_offer: float
    payment_market: float
    monthly_savings: float
    term_interest_offer: float
    term_interest_market: float
    interest_saved_over_term: float
    balance_end_offer: float
    frequency: str
    notes: list[str] = field(default_factory=list)


def renewal(data: RenewalIn) -> RenewalResult:
    """Compare staying at a renewal offer vs switching to a better market rate,
    over the upcoming term."""
    ppy, _ = FREQUENCIES[data.frequency]
    market_rate = data.market_rate or data.offer_rate
    offer = payment(data.balance, data.offer_rate, data.remaining_amortization_years, data.frequency)
    market = payment(data.balance, market_rate, data.remaining_amortization_years, data.frequency)
    term_periods = data.term_years * ppy
    offer_per = periodic_rate(data.offer_rate, ppy)
    market_per = periodic_rate(market_rate, ppy)
    int_offer, bal_offer = _interest_over(data.balance, offer_per, offer.payment, term_periods)
    int_market, _bal_m = _interest_over(data.balance, market_per, market.payment, term_periods)
    notes = [
        "ESTIMATE ONLY.",
        "A straight switch to a new lender at renewal is exempt from the prescribed stress test (since Nov 2024).",
    ]
    return RenewalResult(
        term_years=data.term_years,
        payment_offer=offer.payment,
        payment_market=market.payment,
        monthly_savings=round(offer.payment - market.payment, 2),
        term_interest_offer=round(int_offer, 2),
        term_interest_market=round(int_market, 2),
        interest_saved_over_term=round(int_offer - int_market, 2),
        balance_end_offer=round(bal_offer, 2),
        frequency=data.frequency,
        notes=notes,
    )


@dataclass
class BridgeResult:
    amount: float
    annual_rate: float
    days: int
    daily_interest: float
    interest: float
    admin_fee: float
    total_cost: float
    notes: list[str] = field(default_factory=list)


def bridge_cost(data: BridgeIn) -> BridgeResult:
    """Cost of short-term bridge financing — simple daily interest + admin fee."""
    daily = data.amount * data.annual_rate / 365
    interest = daily * data.days
    return BridgeResult(
        amount=round(data.amount, 2),
        annual_rate=data.annual_rate,
        days=data.days,
        daily_interest=round(daily, 2),
        interest=round(interest, 2),
        admin_fee=round(data.admin_fee, 2),
        total_cost=round(interest + data.admin_fee, 2),
        notes=[
            "ESTIMATE ONLY — simple daily interest; lenders may add legal/discharge fees.",
            "Bridge loans are secured against your existing home's equity.",
        ],
    )


@dataclass
class RentalCashflowResult:
    gross_annual_rent: float
    vacancy_loss: float
    effective_gross_income: float
    operating_costs_annual: float
    noi: float  # net operating income (before debt service)
    cap_rate: float  # NOI / purchase price
    mortgage_payment_monthly: float
    annual_debt_service: float
    monthly_cash_flow: float
    annual_cash_flow: float
    cash_invested: float
    cash_on_cash_return: float | None  # annual cash flow / cash invested
    notes: list[str] = field(default_factory=list)


def rental_cashflow(data: RentalCashflowIn) -> RentalCashflowResult:
    """Investor view of a rental: NOI, cap rate, monthly cash flow after the
    mortgage, and cash-on-cash return."""
    gross = data.monthly_rent * 12
    vacancy = gross * min(max(data.vacancy_rate, 0.0), 1.0)
    egi = gross - vacancy
    opex = data.operating_costs_monthly * 12
    noi = egi - opex
    mort = max(0.0, data.purchase_price - data.down_payment)
    pmt = payment(mort, data.mortgage_rate, data.amortization_years, "monthly").payment
    ads = pmt * 12
    annual_cf = noi - ads
    cash_in = data.down_payment + data.closing_costs
    coc = (annual_cf / cash_in) if cash_in > 0 else None
    return RentalCashflowResult(
        gross_annual_rent=round(gross, 2),
        vacancy_loss=round(vacancy, 2),
        effective_gross_income=round(egi, 2),
        operating_costs_annual=round(opex, 2),
        noi=round(noi, 2),
        cap_rate=round(noi / data.purchase_price, 4) if data.purchase_price > 0 else 0.0,
        mortgage_payment_monthly=pmt,
        annual_debt_service=round(ads, 2),
        monthly_cash_flow=round(annual_cf / 12, 2),
        annual_cash_flow=round(annual_cf, 2),
        cash_invested=round(cash_in, 2),
        cash_on_cash_return=round(coc, 4) if coc is not None else None,
        notes=["ESTIMATE ONLY — operating costs and vacancy vary by property and market."],
    )


@dataclass
class RentVsBuyYear:
    year: int
    buy_net: float
    rent_net: float


@dataclass
class RentVsBuyResult:
    horizon_years: int
    buy_net_worth: float
    rent_net_worth: float
    advantage: float  # buy − rent (positive => buying ahead)
    winner: str  # "buy" | "rent"
    breakeven_year: int | None  # first year buying pulls ahead (None within horizon)
    home_value_end: float
    mortgage_balance_end: float
    years: list[RentVsBuyYear] = field(default_factory=list)
    notes: list[str] = field(default_factory=list)


def rent_vs_buy(data: RentVsBuyIn) -> RentVsBuyResult:
    """Net-worth comparison of renting vs buying over a horizon. Both paths have
    equal monthly outflow — whichever is cheaper invests the difference at
    `investment_return`; the renter also invests the down payment + closing costs
    they didn't spend. Buying's net worth is sale proceeds (net of selling costs)
    minus the remaining mortgage, plus any side investments.
    """
    mort = max(0.0, data.home_price - data.down_payment)
    pmt = payment(mort, data.mortgage_rate, data.amortization_years, "monthly").payment
    mort_per = periodic_rate(data.mortgage_rate, 12)
    inv_m = (1 + data.investment_return) ** (1 / 12) - 1
    appr_m = (1 + data.appreciation) ** (1 / 12) - 1

    bal = mort
    home_value = data.home_price
    rent = data.monthly_rent
    port_buy = 0.0
    # The renter keeps the cash the buyer sank into the purchase and invests it.
    port_rent = data.down_payment + data.closing_costs
    years: list[RentVsBuyYear] = []
    breakeven: int | None = None

    for m in range(1, data.horizon_years * 12 + 1):
        interest = bal * mort_per
        bal = max(0.0, bal + interest - pmt) if bal > 0 else 0.0
        carrying = data.property_tax_monthly + data.maintenance_monthly + data.condo_fees_monthly
        # Drop the mortgage payment from the buy cost once the loan is paid off.
        buy_cost = carrying + (pmt if bal > 0 else 0.0)
        rent_cost = rent
        # Grow both portfolios, then invest the cheaper path's monthly surplus.
        port_buy *= 1 + inv_m
        port_rent *= 1 + inv_m
        diff = buy_cost - rent_cost
        if diff > 0:
            port_rent += diff
        else:
            port_buy += -diff
        home_value *= 1 + appr_m
        if m % 12 == 0:
            yr = m // 12
            sale = home_value * (1 - data.selling_cost_pct) - bal
            buy_net = sale + port_buy
            rent_net = port_rent
            years.append(RentVsBuyYear(
                year=yr, buy_net=round(buy_net, 2), rent_net=round(rent_net, 2),
            ))
            if breakeven is None and buy_net >= rent_net:
                breakeven = yr
            rent *= 1 + data.rent_growth

    last = years[-1] if years else RentVsBuyYear(0, 0.0, 0.0)
    advantage = round(last.buy_net - last.rent_net, 2)
    return RentVsBuyResult(
        horizon_years=data.horizon_years,
        buy_net_worth=last.buy_net,
        rent_net_worth=last.rent_net,
        advantage=advantage,
        winner="buy" if advantage >= 0 else "rent",
        breakeven_year=breakeven,
        home_value_end=round(home_value, 2),
        mortgage_balance_end=round(bal, 2),
        years=years,
        notes=[
            (
                "ESTIMATE ONLY — sensitive to the appreciation, rent-growth and "
                "investment-return assumptions."
            ),
            "Assumes the home is sold at the horizon (selling costs applied).",
        ],
    )
