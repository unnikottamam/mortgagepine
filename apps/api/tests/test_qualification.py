from app.services.qualification import QualificationInput, qualify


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
