from app.services.lead_intake import normalize


def test_generic():
    out = normalize("generic", {"name": "Jane Doe", "email": "j@x.com", "phone": "4165551234"})
    assert out == {
        "name": "Jane Doe",
        "email": "j@x.com",
        "phone": "4165551234",
        "message": None,
        "source": "webhook",
    }


def test_generic_source_override_and_name_parts():
    out = normalize("generic", {"first_name": "Al", "last_name": "Ng", "email": "a@x.com", "source": "tiktok"})
    assert out["name"] == "Al Ng"
    assert out["source"] == "tiktok"


def test_meta_field_data():
    payload = {
        "field_data": [
            {"name": "full_name", "values": ["Pat Smith"]},
            {"name": "email", "values": ["pat@x.com"]},
            {"name": "phone_number", "values": ["+1 416 555 0000"]},
        ]
    }
    out = normalize("meta", payload)
    assert out["name"] == "Pat Smith"
    assert out["email"] == "pat@x.com"
    assert out["phone"] == "+1 416 555 0000"
    assert out["source"] == "facebook"


def test_google_user_column_data():
    payload = {
        "user_column_data": [
            {"column_id": "FULL_NAME", "string_value": "Sam Lee"},
            {"column_id": "EMAIL", "string_value": "sam@x.com"},
            {"column_id": "PHONE_NUMBER", "string_value": "6045550000"},
        ]
    }
    out = normalize("google", payload)
    assert out["name"] == "Sam Lee"
    assert out["email"] == "sam@x.com"
    assert out["phone"] == "6045550000"
    assert out["source"] == "google_ads"


def test_missing_contact_fields_are_none():
    out = normalize("generic", {"message": "hi"})
    assert out["email"] is None and out["phone"] is None
    assert out["message"] == "hi"
