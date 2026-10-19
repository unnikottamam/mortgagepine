"use client";

import * as React from "react";
import { cn } from "cn";
import { formatPhoneCA, formatPhoneNational, phoneDigits } from "@/lib/format";

/**
 * Phone field with a fixed "+1" prefix (always visible, not editable) and a
 * progressively-formatted national part: brackets appear once the area code is
 * entered and the hyphen once the prefix is — e.g. 6 → "(6", 613 → "(613",
 * 6135 → "(613) 5", 6135550199 → "(613) 555-0199". No placeholder characters.
 *
 * Emits the canonical "+1 (613) 555-0199" (empty when no digits);
 * `phoneDigits()` / server normalization strip the formatting.
 */
export function PhoneInput({
  value,
  onChange,
  className,
  onFocus,
  ...rest
}: Omit<React.ComponentProps<"input">, "value" | "onChange" | "type"> & {
  value: string;
  onChange: (value: string) => void;
}) {
  const ref = React.useRef<HTMLInputElement>(null);
  const toEnd = React.useRef(false);
  const digits = phoneDigits(value);
  const national = formatPhoneNational(value);
  const invalid = rest["aria-invalid"] === true || rest["aria-invalid"] === "true";

  // Keep the caret at the end after we reformat (typing/backspace append-style).
  React.useLayoutEffect(() => {
    if (toEnd.current && ref.current && document.activeElement === ref.current) {
      const end = ref.current.value.length;
      ref.current.setSelectionRange(end, end);
      toEnd.current = false;
    }
  });

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const inputType = (e.nativeEvent as InputEvent).inputType ?? "";
    const deleting = inputType.startsWith("delete");
    let next = phoneDigits(e.target.value);
    // Deleting a separator leaves the digit count unchanged → drop a digit too.
    if (deleting && next.length === digits.length && next.length > 0) {
      next = next.slice(0, -1);
    }
    toEnd.current = true;
    onChange(next.length > 0 ? formatPhoneCA(next) : "");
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
        placeholder="(613) 555-0199"
        value={national}
        onChange={handleChange}
        onFocus={(e) => {
          toEnd.current = true;
          onFocus?.(e);
        }}
        className="placeholder:text-muted-foreground h-full flex-1 bg-transparent px-1 outline-none disabled:cursor-not-allowed"
      />
    </div>
  );
}
