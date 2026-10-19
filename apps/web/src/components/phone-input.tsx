"use client";

import * as React from "react";
import { cn } from "cn";
import { maskPhoneCA, phoneDigits, phoneNationalCaret, phoneNationalMask } from "@/lib/format";

/**
 * Phone field with a fixed "+1" prefix (always visible, not editable) and an
 * auto-formatting national part: as you type it fills "(613) 555-____", adding
 * the brackets, space and hyphen for you.
 *
 * - The caret snaps to the first empty slot on focus/click, and backspace over
 *   a separator deletes a digit, so it never gets "stuck".
 * - Emits the canonical "+1 (613) 555-0199" string (empty when no digits);
 *   `phoneDigits()` / server normalization strip the formatting.
 */
export function PhoneInput({
  value,
  onChange,
  className,
  onFocus,
  onBlur,
  ...rest
}: Omit<React.ComponentProps<"input">, "value" | "onChange" | "type"> & {
  value: string;
  onChange: (value: string) => void;
}) {
  const ref = React.useRef<HTMLInputElement>(null);
  const caret = React.useRef<number | null>(null);
  const digits = phoneDigits(value);
  const invalid = rest["aria-invalid"] === true || rest["aria-invalid"] === "true";

  React.useLayoutEffect(() => {
    if (caret.current != null && ref.current && document.activeElement === ref.current) {
      ref.current.setSelectionRange(caret.current, caret.current);
      caret.current = null;
    }
  });

  function snap() {
    const pos = phoneNationalCaret(phoneDigits(value).length);
    requestAnimationFrame(() => ref.current?.setSelectionRange(pos, pos));
  }

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const inputType = (e.nativeEvent as InputEvent).inputType ?? "";
    const deleting = inputType.startsWith("delete");
    let next = phoneDigits(e.target.value);
    if (deleting && next.length === digits.length && next.length > 0) {
      next = next.slice(0, -1);
    }
    caret.current = phoneNationalCaret(next.length);
    onChange(next.length > 0 ? maskPhoneCA(next) : "");
  }

  return (
    <div
      data-invalid={invalid ? "true" : undefined}
      className={cn(
        "border-input flex h-10 w-full items-center rounded-lg border bg-transparent pl-3 text-base transition-colors md:text-sm",
        "focus-within:border-ring focus-within:ring-ring/50 focus-within:ring-3",
        "data-[invalid=true]:border-destructive data-[invalid=true]:ring-destructive/20 data-[invalid=true]:ring-3",
        "dark:bg-input/30",
        rest.disabled && "pointer-events-none opacity-50",
        className
      )}
    >
      <span className="text-muted-foreground select-none pr-1" aria-hidden="true">
        +1
      </span>
      <input
        {...rest}
        ref={ref}
        type="tel"
        inputMode="tel"
        autoComplete="tel-national"
        placeholder="(___) ___-____"
        value={digits.length > 0 ? phoneNationalMask(value) : ""}
        onChange={handleChange}
        onClick={snap}
        onMouseUp={snap}
        onFocus={(e) => {
          caret.current = phoneNationalCaret(phoneDigits(value).length);
          onFocus?.(e);
        }}
        onBlur={onBlur}
        className="placeholder:text-muted-foreground h-full flex-1 bg-transparent px-1 outline-none disabled:cursor-not-allowed"
      />
    </div>
  );
}
