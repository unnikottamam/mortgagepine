from app.services.templating import render


def test_render_replaces_fields():
    out = render("Hi {{first_name}}, from {{broker}}", {"first_name": "Jordan", "broker": "Acme"})
    assert out == "Hi Jordan, from Acme"


def test_render_tolerates_spaces_and_missing():
    out = render("{{ agent }} / {{ unknown }}", {"agent": "Sam"})
    assert out == "Sam / "


def test_render_handles_empty():
    assert render("", {}) == ""
    assert render("no fields", {}) == "no fields"
