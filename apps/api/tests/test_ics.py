from datetime import datetime

from app.services.ics import IcsEvent, build_calendar


def test_build_calendar_has_event():
    cal = build_calendar(
        [
            IcsEvent(
                uid="m1@mortgagepine",
                summary="Intro call; with Jordan",
                start=datetime(2026, 10, 20, 14, 30),
                end=datetime(2026, 10, 20, 15, 0),
                location="Phone",
            )
        ]
    )
    assert cal.startswith("BEGIN:VCALENDAR")
    assert "END:VCALENDAR" in cal
    assert "BEGIN:VEVENT" in cal
    assert "DTSTART:20261020T143000" in cal
    assert "DTEND:20261020T150000" in cal
    # special chars escaped
    assert "SUMMARY:Intro call\\; with Jordan" in cal
    assert cal.endswith("\r\n")


def test_empty_calendar_is_valid():
    cal = build_calendar([])
    assert "BEGIN:VCALENDAR" in cal and "END:VCALENDAR" in cal
    assert "BEGIN:VEVENT" not in cal
