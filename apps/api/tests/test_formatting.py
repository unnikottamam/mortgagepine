import pytest
from pydantic import ValidationError

from app.schemas import (
    ContactUpdate,
    LeadCreate,
    format_phone_ca,
    format_phone_lenient,
    validate_email,
)


def test_format_phone_ca_canonical():
    assert format_phone_ca("6135550199") == "+1 (613) 555-0199"
    assert format_phone_ca("1 613 555 0199") == "+1 (613) 555-0199"
    assert format_phone_ca("+1 (613) 555-0199") == "+1 (613) 555-0199"


def test_format_phone_ca_rejects_bad_length():
    with pytest.raises(ValueError):
        format_phone_ca("5550199")


def test_validate_email():
    assert validate_email("  Owner@Acme.TEST ") == "owner@acme.test"
    with pytest.raises(ValueError):
        validate_email("not-an-email")


def test_lenient_phone_keeps_partial():
    assert format_phone_lenient("5550199") == "5550199"
    assert format_phone_lenient("6135550199") == "+1 (613) 555-0199"
    assert format_phone_lenient(None) is None


def test_contact_update_formats_and_validates():
    c = ContactUpdate(
        first_name="Jordan",
        email="JORDAN@Example.com",
        phone="6135550199",
        address="123 King St W",
    )
    assert c.email == "jordan@example.com"
    assert c.phone == "+1 (613) 555-0199"


def test_contact_update_rejects_bad_email_phone():
    with pytest.raises(ValidationError):
        ContactUpdate(first_name="X", email="bad", phone="6135550199", address="A")
    with pytest.raises(ValidationError):
        ContactUpdate(first_name="X", email="a@b.co", phone="123", address="A")


def test_lead_create_normalizes_but_is_lenient():
    lead = LeadCreate(name="Visitor", email="  A@B.CO ", phone="6135550199")
    assert lead.email == "a@b.co"
    assert lead.phone == "+1 (613) 555-0199"
    # partial phone is kept, not rejected
    assert LeadCreate(name="V", phone="555").phone == "555"
