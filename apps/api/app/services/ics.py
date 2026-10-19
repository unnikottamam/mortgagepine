"""iCalendar (RFC 5545) generation — provider-agnostic calendar export.

Produces VCALENDAR text any calendar app (Google, Outlook, Apple, Fastmail, …)
can import or subscribe to. Times are floating local (no TZ/Z suffix).
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import UTC, datetime


@dataclass
class IcsEvent:
    uid: str
    summary: str
    start: datetime
    end: datetime
    location: str | None = None
    description: str | None = None
    attendees: list[tuple[str, str | None]] | None = None  # (email, name)


def _fmt(dt: datetime) -> str:
    # Aware datetimes export as UTC with a Z suffix (unambiguous for all apps).
    if dt.tzinfo is not None:
        return dt.astimezone(UTC).strftime("%Y%m%dT%H%M%SZ")
    return dt.strftime("%Y%m%dT%H%M%S")


def _escape(text: str) -> str:
    return (
        text.replace("\\", "\\\\")
        .replace(";", "\\;")
        .replace(",", "\\,")
        .replace("\n", "\\n")
    )


def _event_lines(e: IcsEvent) -> list[str]:
    lines = [
        "BEGIN:VEVENT",
        f"UID:{e.uid}",
        f"DTSTAMP:{_fmt(datetime.now())}",
        f"DTSTART:{_fmt(e.start)}",
        f"DTEND:{_fmt(e.end)}",
        f"SUMMARY:{_escape(e.summary)}",
    ]
    if e.location:
        lines.append(f"LOCATION:{_escape(e.location)}")
    if e.description:
        lines.append(f"DESCRIPTION:{_escape(e.description)}")
    for email, name in e.attendees or []:
        cn = f';CN={_escape(name)}' if name else ""
        lines.append(f"ATTENDEE{cn};RSVP=TRUE:mailto:{email}")
    lines.append("END:VEVENT")
    return lines


def build_calendar(events: list[IcsEvent], name: str = "MortgagePine") -> str:
    lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//MortgagePine//Calendar//EN",
        "CALSCALE:GREGORIAN",
        f"X-WR-CALNAME:{_escape(name)}",
    ]
    for e in events:
        lines += _event_lines(e)
    lines.append("END:VCALENDAR")
    return "\r\n".join(lines) + "\r\n"
