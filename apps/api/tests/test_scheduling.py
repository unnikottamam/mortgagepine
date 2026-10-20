from datetime import UTC, datetime, timedelta

from app.services.scheduling import (
    SLOT_MINUTES,
    add_recurrence,
    available_slots,
    parse_workdays,
    to_utc,
)


def test_to_utc_interprets_naive_in_org_tz():
    # 09:00 in Toronto (EST, UTC-5 in December) -> 14:00 UTC
    naive = datetime(2026, 12, 1, 9, 0)
    utc = to_utc(naive, "America/Toronto")
    assert utc.tzinfo is not None
    assert utc.hour == 14 and utc.minute == 0


def test_available_slots_excludes_busy_and_past():
    # Busy-block the first business hour tomorrow; ensure overlapping slots are gone.
    now = datetime.now(UTC)
    slots = available_slots("America/Toronto", busy=[], days=3)
    assert all(s > now for s in slots)
    assert all(s.tzinfo is not None for s in slots)
    if len(slots) >= 2:
        # Block the first slot; it should disappear.
        first = slots[0]
        busy = [(first, first + timedelta(minutes=SLOT_MINUTES))]
        after = available_slots("America/Toronto", busy=busy, days=3)
        assert first not in after


def test_parse_workdays():
    assert parse_workdays("0,1,2,3,4") == {0, 1, 2, 3, 4}
    assert parse_workdays("") == {0, 1, 2, 3, 4}  # falls back to Mon–Fri
    assert parse_workdays("5,6") == {5, 6}
    assert parse_workdays("garbage") == {0, 1, 2, 3, 4}


def test_available_slots_honors_custom_hours_and_days():
    # Saturdays only, 10:00–12:00, 60-min slots -> at most 2 slots/day, all on Sat.
    slots = available_slots(
        "America/Toronto",
        busy=[],
        days=14,
        duration_minutes=60,
        work_start_hour=10,
        work_end_hour=12,
        slot_minutes=60,
        workdays={5},  # Saturday
    )
    from zoneinfo import ZoneInfo

    tz = ZoneInfo("America/Toronto")
    for s in slots:
        local = s.astimezone(tz)
        assert local.weekday() == 5
        assert 10 <= local.hour < 12


def test_available_slots_skips_whole_day_blocks():
    from zoneinfo import ZoneInfo

    tz = ZoneInfo("America/Toronto")
    base = available_slots("America/Toronto", busy=[], days=14)
    # Whole-day block every date that has slots -> none remain.
    blocks = {s.astimezone(tz).date(): [(None, None)] for s in base}
    after = available_slots("America/Toronto", busy=[], days=14, blocks=blocks)
    assert after == []
    # Blocking one date removes only that date's slots.
    if base:
        one = next(iter(blocks))
        partial = available_slots("America/Toronto", busy=[], days=14, blocks={one: [(None, None)]})
        assert all(s.astimezone(tz).date() != one for s in partial)
        assert len(partial) < len(base)


def test_available_slots_skips_timeslot_block():
    from zoneinfo import ZoneInfo

    tz = ZoneInfo("America/Toronto")
    base = available_slots("America/Toronto", busy=[], days=14, slot_minutes=30)
    assert base, "expected some slots in the 6am-9pm window"
    first = base[0].astimezone(tz)
    day = first.date()
    start_min = first.hour * 60 + first.minute
    # Block just that one 30-min slot on that day.
    blocks = {day: [(start_min, start_min + 30)]}
    after = available_slots("America/Toronto", busy=[], days=14, slot_minutes=30, blocks=blocks)
    assert base[0] not in after
    # Other slots on the same day survive.
    assert any(s.astimezone(tz).date() == day for s in after)


def test_booking_window_is_6am_to_9pm():
    from zoneinfo import ZoneInfo

    tz = ZoneInfo("America/Toronto")
    slots = available_slots("America/Toronto", busy=[], days=14, slot_minutes=60)
    for s in slots:
        local = s.astimezone(tz)
        assert 6 <= local.hour < 21


def test_add_recurrence():
    base = datetime(2026, 1, 15, 9, 0, tzinfo=UTC)
    assert add_recurrence(base, "weekly", 2) == datetime(2026, 1, 29, 9, 0, tzinfo=UTC)
    assert add_recurrence(base, "biweekly", 1) == datetime(2026, 1, 29, 9, 0, tzinfo=UTC)
    assert add_recurrence(base, "monthly", 1) == datetime(2026, 2, 15, 9, 0, tzinfo=UTC)
    # Jan 31 + 1 month clamps to Feb 28 (2026 is not a leap year)
    jan31 = datetime(2026, 1, 31, 9, 0, tzinfo=UTC)
    assert add_recurrence(jan31, "monthly", 1) == datetime(2026, 2, 28, 9, 0, tzinfo=UTC)
    assert add_recurrence(base, "none", 3) == base
