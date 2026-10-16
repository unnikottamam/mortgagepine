from app.services.qualification import (
    QualificationInput,
    cmhc_premium_rate,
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
