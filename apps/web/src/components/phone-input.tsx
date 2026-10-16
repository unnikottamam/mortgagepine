"use client";

import { Input } from "@/components/ui/input";
import { formatPhoneCA } from "@/lib/format";

/** Controlled phone field that live-formats to +1 (XXX) XXX-XXXX as you type. */
export function PhoneInput({
  value,
  onChange,
  ...props
}: {
  value: string;
  onChange: (value: string) => void;
} & Omit<React.ComponentProps<typeof Input>, "value" | "onChange" | "type">) {
  return (
    <Input
      inputMode="tel"
      autoComplete="tel"
      placeholder="+1 (___) ___-____"
      value={value}
      onChange={(e) => onChange(formatPhoneCA(e.target.value))}
      {...props}
    />
  );
}
