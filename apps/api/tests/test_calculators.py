import math

from app.services.calculators import (
    DscrIn,
    LtvIn,
    amortization,
    dscr,
    level_payment,
    max_loan_by_ltv,
    payment,
    periodic_rate,
    prepayment_penalty,
)


def test_semi_annual_compounding_payment():
    # $500k @ 5% over 25yr, monthly, Canadian semi-annual compounding.
    # Known-good ≈ $2,908/mo (US monthly-compounding would be ~$2,923).
    r = payment(500_000, 0.05, 25, "monthly")
    assert abs(r.payment - 2908.02) < 1.0
    assert r.n_payments == 300
    assert r.total_interest > 0
    # Periodic rate uses (1 + j/2)^(2/12) - 1, not j/12.
    assert periodic_rate(0.05, 12) < 0.05 / 12


def test_zero_rate_is_straight_division():
    assert level_payment(1200, 0.0, 12) == 100
    r = payment(120_000, 0.0, 10, "monthly")
    assert abs(r.payment - 1000.0) < 0.01
    assert r.total_interest == 0


def test_accelerated_biweekly_shortens_amortization():
    monthly = payment(400_000, 0.05, 25, "monthly")
    accel = payment(400_000, 0.05, 25, "accelerated_biweekly")
    # Accelerated biweekly = half the monthly payment, 26x/year => pays off sooner
    # and costs less interest than the nominal 25-year schedule.
    assert abs(accel.payment - monthly.payment / 2) < 0.01
    assert accel.effective_amortization_months < 300
    assert accel.total_interest < monthly.total_interest


def test_amortization_schedule_clears_balance():
    r = amortization(300_000, 0.05, 25, "monthly")
    assert r.years  # yearly rows present
    assert r.years[-1].balance == 0.0
    assert r.payoff_months == 300
    # Sum of yearly principal ≈ original principal.
    total_principal = sum(y.principal for y in r.years)
    assert math.isclose(total_principal, 300_000, rel_tol=0, abs_tol=5)


def test_extra_payment_saves_interest_and_time():
    r = amortization(300_000, 0.05, 25, "monthly", extra_payment=200)
    assert r.interest_saved is not None and r.interest_saved > 0
    assert r.months_saved is not None and r.months_saved > 0
    assert r.payoff_months < (r.baseline_payoff_months or 0) + 1
    assert r.payoff_months < 300


def test_prepayment_penalty_fixed_uses_greater_of():
    # Rates dropped (comparison 3% < 5% contract) => IRD is large and applies.
    r = prepayment_penalty(300_000, 0.05, 36, "fixed", comparison_rate=0.03)
    assert r.ird > r.three_month_interest
    assert r.penalty == r.ird
    assert r.method == "ird"


def test_prepayment_penalty_fixed_rates_rose_falls_back_to_three_month():
    # Comparison rate above contract => IRD zero => 3-month interest applies.
    r = prepayment_penalty(300_000, 0.05, 36, "fixed", comparison_rate=0.07)
    assert r.ird == 0.0
    assert r.penalty == r.three_month_interest
    assert r.method == "three_month_interest"


def test_prepayment_penalty_variable_is_three_month():
    r = prepayment_penalty(300_000, 0.05, 36, "variable")
    assert r.penalty == r.three_month_interest
    assert abs(r.three_month_interest - 300_000 * 0.05 * 3 / 12) < 0.01


def test_dscr_max_loan_meets_min_dscr():
    r = dscr(DscrIn(noi=120_000, annual_rate=0.06, amortization_years=25, min_dscr=1.20))
    assert r.max_loan > 0
    # The max loan's own DSCR should be ~ the minimum (debt service = NOI / min_dscr).
    check = dscr(DscrIn(noi=120_000, annual_rate=0.06, amortization_years=25,
                        min_dscr=1.20, loan_amount=r.max_loan))
    assert abs((check.dscr or 0) - 1.20) < 0.01


def test_dscr_pass_fail_for_given_loan():
    strong = dscr(DscrIn(noi=120_000, annual_rate=0.06, amortization_years=25,
                         min_dscr=1.20, loan_amount=800_000))
    assert strong.passes is True and (strong.dscr or 0) >= 1.20
    weak = dscr(DscrIn(noi=120_000, annual_rate=0.06, amortization_years=25,
                       min_dscr=1.20, loan_amount=1_400_000))
    assert weak.passes is False


def test_ltv_available_nets_existing_debt():
    r = max_loan_by_ltv(LtvIn(property_value=1_000_000, max_ltv=0.65, existing_debt=400_000))
    assert r.gross_max_loan == 650_000
    assert r.available == 250_000
    # Over-levered: never negative room.
    r2 = max_loan_by_ltv(LtvIn(property_value=500_000, max_ltv=0.80, existing_debt=450_000))
    assert r2.available == 0.0
