// Format/convert UTC ISO timestamps in a specific IANA timezone (the org's tz),
// so times read consistently regardless of the viewer's browser location.

export function fmtInTz(
  iso: string,
  timeZone: string,
  opts: Intl.DateTimeFormatOptions,
): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  try {
    return new Intl.DateTimeFormat(undefined, { timeZone, ...opts }).format(d);
  } catch {
    return new Intl.DateTimeFormat(undefined, opts).format(d);
  }
}

/** A `YYYY-MM-DDTHH:mm` value for a datetime-local input, in the given tz. */
export function toTzInputValue(iso: string, timeZone: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  let hour = get("hour");
  if (hour === "24") hour = "00";
  return `${get("year")}-${get("month")}-${get("day")}T${hour}:${get("minute")}`;
}

/** A `YYYY-MM-DD` day key in the given tz (for grouping). */
export function dayKeyInTz(iso: string, timeZone: string): string {
  return toTzInputValue(iso, timeZone).slice(0, 10);
}
