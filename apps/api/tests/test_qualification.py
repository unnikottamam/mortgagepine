from app.services.qualification import (
    QualificationInput,
    cmhc_premium_rate,
    compute_ltt,
    credit_band,
    min_down_payment,
    qualify,
)


def test_qualify_returns_estimate_with_rule_version():
    result = qualify(
        QualificationInput(
            annual_income=120_000,
            monthly_debts=500,
            property_taxes_monthly=400,
            heating_monthly=150,
            contract_rate=0.05,
        )
    )
    assert result.is_estimate is True
    assert result.rules_version
    # Stress test floors the qualifying rate at the greater of contract+buffer / floor.
    assert result.qualifying_rate >= 0.0525
    assert result.max_mortgage > 0


def test_high_debt_reduces_capacity_to_zero():
    result = qualify(
        QualificationInput(annual_income=40_000, monthly_debts=5_000, contract_rate=0.06)
    )
    assert result.max_monthly_payment == 0
    assert result.max_mortgage == 0


def test_min_down_payment_tiers():
    assert min_down_payment(400_000) == 400_000 * 0.05
    # 5% on first 500k + 10% on the next 100k
    assert min_down_payment(600_000) == 500_000 * 0.05 + 100_000 * 0.10
    # at/above the insured cap -> 20%
    assert min_down_payment(1_500_000) == 1_500_000 * 0.20


def test_cmhc_premium_bands():
    # Insurance only applies above 80% LTV (<20% down).
    assert cmhc_premium_rate(0.80, 25) == 0.0  # conventional, no premium
    assert cmhc_premium_rate(0.85, 25) == 0.0280
    assert cmhc_premium_rate(0.90, 25) == 0.0310
    assert cmhc_premium_rate(0.95, 25) == 0.0400
    # 30-year amortization adds the surcharge for insured LTV
    assert round(cmhc_premium_rate(0.95, 30), 4) == 0.0420


def test_down_payment_populates_insured_fields():
    result = qualify(
        QualificationInput(annual_income=120_000, monthly_debts=0, down_payment=25_000)
    )
    assert result.purchase_price is not None
    assert result.ltv is not None and result.ltv > 0.80
    assert result.insured is True
    assert result.cmhc_premium and result.cmhc_premium > 0
    assert result.total_mortgage and result.total_mortgage > result.max_mortgage


def test_large_down_payment_is_conventional():
    result = qualify(
        QualificationInput(annual_income=120_000, monthly_debts=0, down_payment=300_000)
    )
    assert result.insured is False
    assert result.cmhc_premium == 0


def test_credit_bands():
    assert credit_band(780) == "Excellent"
    assert credit_band(660) == "Good"
    assert credit_band(550) == "Poor"


def test_self_reported_credit_is_marked_not_verified():
    result = qualify(QualificationInput(annual_income=120_000, credit_score=720))
    assert result.credit_score == 720
    assert result.credit_band == "Very good"
    assert result.credit_source == "self_reported"
    assert any("verified credit check" in n for n in result.notes)


def test_no_credit_score_leaves_fields_empty():
    result = qualify(QualificationInput(annual_income=120_000))
    assert result.credit_score is None
    assert result.credit_source is None


def test_ltt_ontario_500k():
    # ON on $500,000: 0.5%*55k + 1%*195k + 1.5%*150k + 2%*100k = 275+1950+2250+2000
    gross, _rebate, net = compute_ltt(500_000, "ON", first_time=False, toronto=False)
    assert gross == 6475.0
    assert net == 6475.0


def test_ltt_ontario_first_time_rebate_caps_at_4000():
    _gross, rebate, net = compute_ltt(500_000, "ON", first_time=True, toronto=False)
    assert rebate == 4000.0
    assert net == 2475.0


def test_ltt_toronto_doubles_and_bc_fthb_exempt():
    _g, _r, net_tor = compute_ltt(500_000, "ON", first_time=False, toronto=True)
    assert net_tor == 6475.0 * 2  # provincial + matching municipal
    # BC first-time home buyer, under $835k -> fully exempt
    _g2, reb2, net_bc = compute_ltt(700_000, "BC", first_time=True, toronto=False)
    assert net_bc == 0.0 and reb2 > 0


def test_cash_to_close_includes_ltt_and_closing():
    result = qualify(
        QualificationInput(annual_income=160_000, down_payment=120_000, province="ON")
    )
    assert result.cash_to_close is not None
    assert result.land_transfer_tax is not None
    # cash to close is more than the bare down payment
    assert result.cash_to_close > 120_000


def test_30yr_insured_clamps_to_25_without_ftb_or_newbuild():
    # <20% down (insured) at 30yr, not first-time, not new build -> clamp to 25yr.
    base = QualificationInput(annual_income=140_000, down_payment=40_000, amortization_years=30)
    clamped = qualify(base)
    assert clamped.amortization_years == 25
    assert any("30-year" in n for n in clamped.notes)
    # First-time buyer keeps the 30yr amortization (and buys more).
    ftb = qualify(
        QualificationInput(
            annual_income=140_000, down_payment=40_000, amortization_years=30,
            first_time_buyer=True,
        )
    )
    assert ftb.amortization_years == 30
    assert ftb.max_mortgage > clamped.max_mortgage


def test_30yr_newbuild_allowed():
    r = qualify(
        QualificationInput(
            annual_income=140_000, down_payment=40_000, amortization_years=30, new_build=True
        )
    )
    assert r.amortization_years == 30


def test_30yr_conventional_down_not_clamped():
    # 20%+ down is uninsured; 30yr is fine even without FTB/new build.
    r = qualify(
        QualificationInput(annual_income=200_000, down_payment=400_000, amortization_years=30)
    )
    assert r.amortization_years == 30
    assert r.insured is False


def test_manitoba_ltt_brackets_no_rebate():
    # 300k: 0 on first 30k, .5% on 30-90k, 1% on 90-150k, 1.5% on 150-200k, 2% on 200-300k
    gross, rebate, net = compute_ltt(300_000, "MB", first_time=True, toronto=False)
    expected = 0 + 60_000 * 0.005 + 60_000 * 0.01 + 50_000 * 0.015 + 100_000 * 0.02
    assert gross == round(expected, 2)
    assert rebate == 0.0  # Manitoba has no first-time buyer rebate
    assert net == gross


def test_flat_provinces_and_pei_ftb_exemption():
    # New Brunswick flat 1%.
    _g_nb, _r, net_nb = compute_ltt(400_000, "NB", first_time=False, toronto=False)
    assert net_nb == round(400_000 * 0.01, 2)
    # PEI first-time buyer under the ceiling -> fully exempt.
    _g, reb_pe, net_pe = compute_ltt(180_000, "PE", first_time=True, toronto=False)
    assert net_pe == 0.0 and reb_pe > 0
    # PEI over the ceiling -> taxed.
    _g2, _r2, net_pe2 = compute_ltt(300_000, "PE", first_time=True, toronto=False)
    assert net_pe2 == round(300_000 * 0.01, 2)


def test_saskatchewan_title_fee_in_closing_costs():
    r = qualify(
        QualificationInput(annual_income=160_000, down_payment=120_000, province="SK")
    )
    assert r.land_transfer_tax == 0.0  # SK has no LTT
    assert r.closing_costs is not None and "title_transfer_fee" in r.closing_costs
    assert r.closing_costs["title_transfer_fee"] > 0


def test_rental_income_addback_increases_buying_power():
    base = qualify(QualificationInput(annual_income=90_000, contract_rate=0.05))
    withrent = qualify(
        QualificationInput(
            annual_income=90_000, contract_rate=0.05,
            rental_income_monthly=2_000, rental_offset_rate=0.5,
        )
    )
    # 50% of $2,000/mo = $1,000/mo counted as income -> larger max mortgage.
    assert withrent.counted_rental_income == 1_000
    assert withrent.rental_offset_rate == 0.5
    assert withrent.max_mortgage > base.max_mortgage


def test_rental_fields_absent_when_no_rent():
    r = qualify(QualificationInput(annual_income=90_000))
    assert r.counted_rental_income is None
    assert r.rental_income_monthly is None


def test_gst_rebate_federal_phaseout():
    from app.services.qualification import gst_hst_rebate
    # Under $350k -> full $6,300 federal rebate.
    assert gst_hst_rebate(300_000, "AB")["federal_rebate"] == 6_300.0
    # Midpoint $400k -> half of $6,300.
    assert gst_hst_rebate(400_000, "AB")["federal_rebate"] == 3_150.0
    # At/above $450k (non-FTB) -> $0.
    assert gst_hst_rebate(500_000, "AB")["federal_rebate"] == 0.0


def test_gst_rebate_first_time_buyer_up_to_1m():
    from app.services.qualification import gst_hst_rebate
    r = gst_hst_rebate(800_000, "AB", first_time_buyer=True)
    # 100% of GST (5% of 800k = 40k) back, under the $1M full threshold.
    assert r["federal_rebate"] == 40_000.0
    assert r["federal_rebate_type"] == "first_time_buyer"
    # $1.25M -> 50% phase-out of the capped $50k = $25k.
    r2 = gst_hst_rebate(1_250_000, "AB", first_time_buyer=True)
    assert r2["federal_rebate"] == 25_000.0
    # $1.5M+ -> no FTB rebate.
    assert gst_hst_rebate(1_600_000, "AB", first_time_buyer=True)["federal_rebate"] == 0.0


def test_gst_rebate_ontario_provincial_flat_above_400k():
    from app.services.qualification import gst_hst_rebate
    r = gst_hst_rebate(700_000, "ON")
    assert r["provincial_rebate"] == 24_000.0  # capped, flat above $400k
    assert r["provincial_tax_label"].startswith("HST")
    # Below $400k scales at 6% of price.
    assert gst_hst_rebate(300_000, "ON")["provincial_rebate"] == 18_000.0


def test_gst_rebate_net_tax_math():
    from app.services.qualification import gst_hst_rebate
    r = gst_hst_rebate(500_000, "ON", first_time_buyer=True)
    assert r["net_tax"] == round(r["total_tax_before_rebate"] - r["total_rebate"], 2)
    # FTB on a $500k home: 100% of $25k GST back federally.
    assert r["federal_rebate"] == 25_000.0
