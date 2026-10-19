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

/** Full masked template with typed digits + "_" placeholders, e.g.
 * "+1 (613) ___-____". Used by the phone field so the shape is always visible. */
export function maskPhoneCA(value: string): string {
  const d = phoneDigits(value);
  const slot = (i: number) => d[i] ?? "_";
  const area = `${slot(0)}${slot(1)}${slot(2)}`;
  const pre = `${slot(3)}${slot(4)}${slot(5)}`;
  const line = `${slot(6)}${slot(7)}${slot(8)}${slot(9)}`;
  return `+1 (${area}) ${pre}-${line}`;
}

/** Caret index (within the masked string) just after the nth digit. */
export function phoneCaretIndex(n: number): number {
  const slots = [4, 5, 6, 9, 10, 11, 13, 14, 15, 16]; // digit positions in the mask
  if (n <= 0) return 4; // ready for the first area-code digit, after "("
  return slots[Math.min(n, 10) - 1] + 1;
}

/** National part only (no "+1"), e.g. "(613) 555-____". For a field with a
 * fixed "+1" prefix shown alongside. */
export function phoneNationalMask(value: string): string {
  const d = phoneDigits(value);
  const s = (i: number) => d[i] ?? "_";
  return `(${s(0)}${s(1)}${s(2)}) ${s(3)}${s(4)}${s(5)}-${s(6)}${s(7)}${s(8)}${s(9)}`;
}

/** Caret index within the national mask just after the nth digit. */
export function phoneNationalCaret(n: number): number {
  const slots = [1, 2, 3, 6, 7, 8, 10, 11, 12, 13];
  if (n <= 0) return 1; // after "("
  return slots[Math.min(n, 10) - 1] + 1;
}

export function isValidPhoneCA(value: string): boolean {
  return phoneDigits(value).length === 10;
}

export function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((value ?? "").trim());
}
