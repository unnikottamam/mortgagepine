"use client";

import * as React from "react";
import { Input } from "@/components/ui/input";
import { formatPhoneCA, phoneDigits } from "@/lib/format";

/**
 * Controlled phone field that live-formats to +1 (XXX) XXX-XXXX.
 *
 * - Shows the "+1 (" prefix as soon as the field is focused.
 * - Backspace over a separator deletes a digit (not just the separator), so the
 *   field never gets "stuck".
 * - Stores/emits the canonical formatted string; empty when no digits.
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
  const [focused, setFocused] = React.useState(false);

  // While focused, always show at least the prefix so the format is obvious.
  const display = value || (focused ? "+1 (" : "");

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const inputType = (e.nativeEvent as InputEvent).inputType ?? "";
    const deleting = inputType.startsWith("delete");
    let digits = phoneDigits(e.target.value);
    // Deleting a separator leaves the digit count unchanged → drop a digit too.
    if (deleting && digits.length === phoneDigits(value).length && digits.length > 0) {
      digits = digits.slice(0, -1);
    }
    onChange(formatPhoneCA(digits));
  }

  return (
    <Input
      type="tel"
      inputMode="tel"
      autoComplete="tel"
      placeholder="+1 (___) ___-____"
      value={display}
      onChange={handleChange}
      onFocus={(e) => {
        setFocused(true);
        onFocus?.(e);
      }}
      onBlur={(e) => {
        setFocused(false);
        // Drop a lone prefix on blur so empty optional fields stay empty.
        if (phoneDigits(value).length === 0 && value) onChange("");
        onBlur?.(e);
      }}
      {...props}
    />
  );
}
