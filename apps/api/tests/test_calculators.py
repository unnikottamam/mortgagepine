import math

from app.services.calculators import (
    DscrIn,
    LtvIn,
    RefinanceIn,
    RenewalIn,
    amortization,
    dscr,
    level_payment,
    max_loan_by_ltv,
    payment,
    periodic_rate,
    prepayment_penalty,
    refinance,
    renewal,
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


def test_refinance_lower_rate_saves_and_has_break_even():
    r = refinance(RefinanceIn(
        balance=400_000, current_rate=0.055, remaining_amortization_years=22,
        new_rate=0.045, new_amortization_years=22, penalty=6_000, costs=1_500,
        property_value=700_000,
    ))
    assert r.monthly_change > 0  # lower rate -> lower payment
    assert r.break_even_months is not None and r.break_even_months > 0
    assert r.upfront_cost == 7_500
    assert r.over_ltv_limit is False  # 400k on 700k is under 80%


def test_refinance_flags_over_80_ltv():
    r = refinance(RefinanceIn(
        balance=400_000, current_rate=0.05, remaining_amortization_years=20,
        new_rate=0.05, new_amortization_years=20, extra_funds=200_000,
        property_value=700_000,
    ))
    # 600k new loan on a 700k home = 85% > 80% cap.
    assert r.new_loan == 600_000
    assert r.over_ltv_limit is True


def test_refinance_no_saving_when_rate_unchanged():
    r = refinance(RefinanceIn(
        balance=300_000, current_rate=0.05, remaining_amortization_years=20,
        new_rate=0.05, new_amortization_years=20,
    ))
    assert r.monthly_change == 0
    assert r.break_even_months is None


def test_renewal_better_rate_saves_over_term():
    r = renewal(RenewalIn(
        balance=350_000, remaining_amortization_years=20, term_years=5,
        offer_rate=0.055, market_rate=0.045,
    ))
    assert r.monthly_savings > 0
    assert r.interest_saved_over_term > 0
    assert r.balance_end_offer < 350_000  # some principal paid over the term


def test_renewal_same_rate_no_savings():
    r = renewal(RenewalIn(
        balance=350_000, remaining_amortization_years=20, term_years=5, offer_rate=0.05,
    ))
    assert r.monthly_savings == 0
    assert r.interest_saved_over_term == 0


def test_rent_vs_buy_long_horizon_favours_buying():
    from app.services.calculators import RentVsBuyIn, rent_vs_buy
    r = rent_vs_buy(RentVsBuyIn(
        monthly_rent=2500, home_price=600_000, down_payment=120_000,
        mortgage_rate=0.05, amortization_years=25, horizon_years=25,
        appreciation=0.03, investment_return=0.05, property_tax_monthly=400,
        maintenance_monthly=200, closing_costs=15_000, selling_cost_pct=0.05,
    ))
    assert len(r.years) == 25
    assert r.winner == "buy"
    assert r.advantage > 0
    assert r.breakeven_year is not None


def test_rent_vs_buy_series_has_entry_per_year():
    from app.services.calculators import RentVsBuyIn, rent_vs_buy
    r = rent_vs_buy(RentVsBuyIn(
        monthly_rent=2000, home_price=500_000, down_payment=100_000, horizon_years=5,
    ))
    assert [y.year for y in r.years] == [1, 2, 3, 4, 5]


def test_estimate_closing_insured_includes_pst_on_premium():
    from app.services.qualification import estimate_closing
    # 5% down on a $500k home in ON -> insured; PST on premium is cash to close.
    r = estimate_closing(500_000, 25_000, "ON", first_time=False, toronto=False)
    assert r["insured"] is True
    assert r["cmhc_premium"] > 0
    assert r["pst_on_premium"] > 0
    assert r["cash_to_close"] == round(25_000 + r["total_closing_costs"], 2)


def test_estimate_closing_conventional_no_premium():
    from app.services.qualification import estimate_closing
    r = estimate_closing(500_000, 150_000, "AB")  # 30% down, AB (no LTT)
    assert r["insured"] is False
    assert r["cmhc_premium"] == 0
    assert r["land_transfer_tax"] == 0.0


def test_bridge_cost_simple_daily_interest():
    from app.services.calculators import BridgeIn, bridge_cost
    r = bridge_cost(BridgeIn(amount=300_000, annual_rate=0.09, days=45, admin_fee=500))
    expected_interest = round(300_000 * 0.09 / 365 * 45, 2)
    assert r.interest == expected_interest
    assert r.total_cost == round(expected_interest + 500, 2)


def test_rental_cashflow_noi_cap_rate_and_coc():
    from app.services.calculators import RentalCashflowIn, rental_cashflow
    r = rental_cashflow(RentalCashflowIn(
        purchase_price=500_000, down_payment=125_000, monthly_rent=3_000,
        mortgage_rate=0.05, amortization_years=30, vacancy_rate=0.03,
        operating_costs_monthly=800, closing_costs=10_000,
    ))
    # NOI = (36000 - 3%) - 9600 opex
    assert r.gross_annual_rent == 36_000
    assert r.noi == round(36_000 * 0.97 - 9_600, 2)
    assert r.cap_rate == round(r.noi / 500_000, 4)
    assert r.cash_invested == 135_000
    assert r.cash_on_cash_return is not None


def test_rental_cashflow_negative_when_overleveraged():
    from app.services.calculators import RentalCashflowIn, rental_cashflow
    r = rental_cashflow(RentalCashflowIn(
        purchase_price=800_000, down_payment=160_000, monthly_rent=2_000,
        operating_costs_monthly=1_000,
    ))
    assert r.monthly_cash_flow < 0  # rent doesn't cover costs + mortgage
