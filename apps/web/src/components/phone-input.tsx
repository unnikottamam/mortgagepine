"use client";

import * as React from "react";
import { Input } from "@/components/ui/input";
import { maskPhoneCA, phoneCaretIndex, phoneDigits } from "@/lib/format";

/**
 * Controlled phone field with a live mask: shows "+1 (613) ___-____" as you
 * type, filling placeholders left to right.
 *
 * - The caret is kept just after the last entered digit, so typing fills the
 *   next slot and backspace always removes a digit (never gets "stuck").
 * - Empty & unfocused shows nothing (optional fields stay blank); focusing an
 *   empty field reveals the full "+1 (___) ___-____" template.
 * - Stores/emits the masked string; `phoneDigits()` / server normalization
 *   strip the placeholders and formatting.
 */
export function PhoneInput({
  value,
  onChange,
  onFocus,
  onBlur,
  ...props
}: {
  value: string;
  onChange: (value: string) => void;
} & Omit<React.ComponentProps<typeof Input>, "value" | "onChange" | "type">) {
  const ref = React.useRef<HTMLInputElement>(null);
  const [focused, setFocused] = React.useState(false);
  const caret = React.useRef<number | null>(null);

  const digits = phoneDigits(value);
  const display = digits.length > 0 || focused ? maskPhoneCA(value) : "";

  // Put the caret at the first empty slot (ignore where the click landed), so
  // typing always continues the number rather than inserting mid-mask.
  function snapCaret() {
    const pos = phoneCaretIndex(phoneDigits(value).length);
    requestAnimationFrame(() => ref.current?.setSelectionRange(pos, pos));
  }

  // Keep the caret just after the last typed digit after each render.
  React.useLayoutEffect(() => {
    if (caret.current != null && ref.current && document.activeElement === ref.current) {
      const pos = caret.current;
      ref.current.setSelectionRange(pos, pos);
      caret.current = null;
    }
  });

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const inputType = (e.nativeEvent as InputEvent).inputType ?? "";
    const deleting = inputType.startsWith("delete");
    let next = phoneDigits(e.target.value);
    // Deleting a separator/placeholder leaves digit count unchanged → drop one.
    if (deleting && next.length === digits.length && next.length > 0) {
      next = next.slice(0, -1);
    }
    caret.current = phoneCaretIndex(next.length);
    onChange(next.length > 0 ? maskPhoneCA(next) : "");
  }

  return (
    <Input
      ref={ref}
      type="tel"
      inputMode="tel"
      autoComplete="tel"
      placeholder="+1 (___) ___-____"
      value={display}
      onChange={handleChange}
      onFocus={(e) => {
        setFocused(true);
        caret.current = phoneCaretIndex(phoneDigits(value).length);
        onFocus?.(e);
      }}
      onClick={snapCaret}
      onMouseUp={snapCaret}
      onBlur={(e) => {
        setFocused(false);
        onBlur?.(e);
      }}
      {...props}
    />
  );
}
