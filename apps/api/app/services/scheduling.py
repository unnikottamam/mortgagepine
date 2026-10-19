"""Time-zone helpers + availability slot generation (Phase 2 calendar)."""

from __future__ import annotations

from datetime import UTC, date, datetime, time, timedelta
from zoneinfo import ZoneInfo

# Default booking window (org-local). Could become per-org settings later.
WORK_START_HOUR = 9
WORK_END_HOUR = 17
SLOT_MINUTES = 30
WORKDAYS = {0, 1, 2, 3, 4}  # Mon–Fri


def tz(name: str) -> ZoneInfo:
    try:
        return ZoneInfo(name)
    except Exception:  # noqa: BLE001 - fall back to a sane default
        return ZoneInfo("America/Toronto")


def to_utc(dt: datetime, tz_name: str) -> datetime:
    """Interpret a (possibly naive, org-local) datetime as UTC-aware."""
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=tz(tz_name))
    return dt.astimezone(UTC)


def available_slots(
    tz_name: str,
    busy: list[tuple[datetime, datetime]],
    days: int = 7,
    duration_minutes: int = SLOT_MINUTES,
) -> list[datetime]:
    """Free UTC slot-starts over the next `days`, within working hours, not in the past
    and not overlapping any busy interval. `busy` intervals are UTC-aware."""
    zone = tz(tz_name)
    now = datetime.now(UTC)
    slots: list[datetime] = []
    today_local = datetime.now(zone).date()
    for d in range(days):
        day_local: date = today_local + timedelta(days=d)
        if day_local.weekday() not in WORKDAYS:
            continue
        cursor = datetime.combine(day_local, time(WORK_START_HOUR), tzinfo=zone)
        day_end = datetime.combine(day_local, time(WORK_END_HOUR), tzinfo=zone)
        while cursor + timedelta(minutes=duration_minutes) <= day_end:
            start_utc = cursor.astimezone(UTC)
            end_utc = start_utc + timedelta(minutes=duration_minutes)
            if start_utc > now and not any(s < end_utc and e > start_utc for s, e in busy):
                slots.append(start_utc)
            cursor += timedelta(minutes=SLOT_MINUTES)
    return slots
