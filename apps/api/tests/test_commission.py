from decimal import Decimal

import pytest
from pydantic import ValidationError

from app.api.routes import _deal_out, _effective_commission_rate
from app.models import Contact, Deal, DealStage
from app.schemas import DealUpdate, OrgSettingsUpdate


def _deal(commission_rate=None, loan_amount=None):
    return Deal(
        id="d",
        organization_id="o",
        contact_id="c",
        stage=DealStage.UNDERWRITING,
        loan_amount=Decimal(loan_amount) if loan_amount is not None else None,
        commission_rate=Decimal(str(commission_rate)) if commission_rate is not None else None,
    )


def test_effective_rate_falls_back_to_org_default():
    assert _effective_commission_rate(_deal(), Decimal("0.0125")) == Decimal("0.0125")


def test_effective_rate_prefers_deal_override():
    assert _effective_commission_rate(_deal(commission_rate="0.02"), Decimal("0.01")) == Decimal(
        "0.02"
    )


def test_expected_commission_uses_effective_rate():
    contact = Contact(id="c", organization_id="o", first_name="Jo")
    out = _deal_out(_deal(loan_amount="400000"), contact, Decimal("0.0125"))
    assert out.commission_rate == pytest.approx(0.0125)
    assert out.commission_rate_override is None
    assert out.expected_commission == pytest.approx(5000.0)


def test_expected_commission_none_without_loan_amount():
    contact = Contact(id="c", organization_id="o", first_name="Jo")
    out = _deal_out(_deal(), contact, Decimal("0.01"))
    assert out.expected_commission is None


def test_override_shows_through_on_out():
    contact = Contact(id="c", organization_id="o", first_name="Jo")
    out = _deal_out(_deal(commission_rate="0.03", loan_amount="100000"), contact, Decimal("0.01"))
    assert out.commission_rate_override == pytest.approx(0.03)
    assert out.expected_commission == pytest.approx(3000.0)


@pytest.mark.parametrize("bad", [-0.1, 1.5])
def test_deal_update_rejects_out_of_range_rate(bad):
    with pytest.raises(ValidationError):
        DealUpdate(commission_rate=bad)


def test_org_settings_rejects_out_of_range_commission():
    with pytest.raises(ValidationError):
        OrgSettingsUpdate(commission_rate=2.0)
