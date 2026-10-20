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
    work_start_hour: int = WORK_START_HOUR,
    work_end_hour: int = WORK_END_HOUR,
    slot_minutes: int = SLOT_MINUTES,
    workdays: set[int] | None = None,
    blocked_dates: set[date] | None = None,
) -> list[datetime]:
    """Free UTC slot-starts over the next `days`, within working hours, not in the past
    and not overlapping any busy interval. `busy` intervals are UTC-aware.
    `blocked_dates` are specific local dates to skip (days off)."""
    zone = tz(tz_name)
    now = datetime.now(UTC)
    workday_set = workdays if workdays is not None else set(WORKDAYS)
    blocked = blocked_dates or set()
    step = max(1, slot_minutes)
    slots: list[datetime] = []
    today_local = datetime.now(zone).date()
    for d in range(days):
        day_local: date = today_local + timedelta(days=d)
        if day_local.weekday() not in workday_set or day_local in blocked:
            continue
        cursor = datetime.combine(day_local, time(work_start_hour), tzinfo=zone)
        day_end = datetime.combine(day_local, time(work_end_hour), tzinfo=zone)
        while cursor + timedelta(minutes=duration_minutes) <= day_end:
            start_utc = cursor.astimezone(UTC)
            end_utc = start_utc + timedelta(minutes=duration_minutes)
            if start_utc > now and not any(s < end_utc and e > start_utc for s, e in busy):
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
