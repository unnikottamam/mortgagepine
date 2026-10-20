"""Time-zone helpers + availability slot generation (Phase 2 calendar)."""

from __future__ import annotations

from datetime import UTC, date, datetime, time, timedelta
from zoneinfo import ZoneInfo

# Bookable window (org-local): the full span agents can offer, 6am–9pm. Specific
# dates/timeslots are then opened or closed via AvailabilityBlock.
BOOK_START_HOUR = 6
BOOK_END_HOUR = 21
# Kept for back-compat with callers/tests; no longer bound the booking window.
WORK_START_HOUR = 9
WORK_END_HOUR = 17
SLOT_MINUTES = 30
WORKDAYS = {0, 1, 2, 3, 4}  # Mon–Fri
BOOKING_WINDOW_MONTHS = 1  # availability is always the next 1 month, not infinite


def one_month_days(start: date) -> int:
    """Number of days from `start` to the same day next month (clamped)."""
    import calendar

    m = start.month - 1 + BOOKING_WINDOW_MONTHS
    y = start.year + m // 12
    m = m % 12 + 1
    d = min(start.day, calendar.monthrange(y, m)[1])
    return (date(y, m, d) - start).days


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


def parse_workdays(raw: str | None) -> set[int]:
    """'0,1,2,3,4' -> {0,1,2,3,4}; falls back to Mon–Fri on bad input."""
    if not raw:
        return set(WORKDAYS)
    try:
        days = {int(p) for p in raw.split(",") if p.strip() != ""}
        return {d for d in days if 0 <= d <= 6} or set(WORKDAYS)
    except ValueError:
        return set(WORKDAYS)


def available_slots(
    tz_name: str,
    busy: list[tuple[datetime, datetime]],
    days: int = 7,
    duration_minutes: int = SLOT_MINUTES,
    *,
    work_start_hour: int = BOOK_START_HOUR,
    work_end_hour: int = BOOK_END_HOUR,
    slot_minutes: int = SLOT_MINUTES,
    workdays: set[int] | None = None,
    blocks: dict[date, list[tuple[int | None, int | None]]] | None = None,
) -> list[datetime]:
    """Free UTC slot-starts over the next `days`, within the booking window, not in
    the past and not overlapping any busy interval. `busy` intervals are UTC-aware.
    `blocks` maps a local date to unavailability windows (minutes from midnight);
    a (None, None) window blocks the whole day."""
    zone = tz(tz_name)
    now = datetime.now(UTC)
    workday_set = workdays if workdays is not None else set(WORKDAYS)
    block_map = blocks or {}
    step = max(1, slot_minutes)
    slots: list[datetime] = []
    today_local = datetime.now(zone).date()
    for d in range(days):
        day_local: date = today_local + timedelta(days=d)
        if day_local.weekday() not in workday_set:
            continue
        day_blocks = block_map.get(day_local, [])
        if any(s is None or e is None for s, e in day_blocks):
            continue  # whole day blocked
        cursor = datetime.combine(day_local, time(work_start_hour), tzinfo=zone)
        day_end = datetime.combine(day_local, time(work_end_hour), tzinfo=zone)
        while cursor + timedelta(minutes=duration_minutes) <= day_end:
            start_utc = cursor.astimezone(UTC)
            end_utc = start_utc + timedelta(minutes=duration_minutes)
            slot_start_min = cursor.hour * 60 + cursor.minute
            slot_end_min = slot_start_min + duration_minutes
            blocked = any(
                s is not None and e is not None and s < slot_end_min and e > slot_start_min
                for s, e in day_blocks
            )
            if start_utc > now and not blocked and not any(
                s < end_utc and e > start_utc for s, e in busy
            ):
                slots.append(start_utc)
            cursor += timedelta(minutes=step)
    return slots


def add_recurrence(start: datetime, repeat: str, n: int) -> datetime:
    """Advance `start` by `n` units of `repeat` (weekly/biweekly/monthly)."""
    if repeat == "weekly":
        return start + timedelta(weeks=n)
    if repeat == "biweekly":
        return start + timedelta(weeks=2 * n)
    if repeat == "monthly":
        month0 = start.month - 1 + n
        year = start.year + month0 // 12
        month = month0 % 12 + 1
        # clamp day to the target month's length
        for day in (start.day, 28, 29, 30, 31):
            try:
                return start.replace(year=year, month=month, day=min(day, start.day))
            except ValueError:
                continue
        return start.replace(year=year, month=month, day=28)
    return start
