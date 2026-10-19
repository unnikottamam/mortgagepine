// Shared email + Canadian (NANP) phone formatting / validation.
// Canonical phone display: +1 (XXX) XXX-XXXX

/** Strip to the 10 NANP digits. A leading "1" is the country code and is always
 * dropped — NANP national (10-digit) numbers never start with 1, so this also
 * prevents the "+1" display prefix from being re-captured while typing. */
export function phoneDigits(value: string): string {
  let d = (value ?? "").replace(/\D/g, "");
  if (d.startsWith("1")) d = d.slice(1);
  return d.slice(0, 10);
}

/** Progressive formatting as the user types, e.g. "+1 (613) 555-0199". */
export function formatPhoneCA(value: string): string {
  const d = phoneDigits(value);
  if (d.length === 0) return "";
  if (d.length < 4) return `+1 (${d}`;
  if (d.length < 7) return `+1 (${d.slice(0, 3)}) ${d.slice(3)}`;
  return `+1 (${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
}

export function isValidPhoneCA(value: string): boolean {
  return phoneDigits(value).length === 10;
}

export function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((value ?? "").trim());
}
