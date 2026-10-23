"use client";

import OptionPicker from "@/components/option-picker";

/** Lender picker — a brokerage-managed option list (see OptionPicker). */
export default function LenderPicker({
  lenders,
  value,
  onChange,
  id,
  invalid,
}: {
  lenders: string[];
  value: string;
  onChange: (value: string) => void;
  id?: string;
  invalid?: boolean;
}) {
  return (
    <OptionPicker
      options={lenders}
      value={value}
      onChange={onChange}
      id={id}
      invalid={invalid}
      placeholder="Select a lender"
      searchPlaceholder="Search lenders…"
      otherInputPlaceholder="Lender name"
    />
  );
}
