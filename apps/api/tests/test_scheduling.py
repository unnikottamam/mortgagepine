from datetime import UTC, datetime, timedelta

from app.services.scheduling import SLOT_MINUTES, available_slots, to_utc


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
