"use client";

import { Input } from "@/components/ui/input";
import { SearchableSelect } from "@/components/ui/searchable-select";

const OTHER = "__other__";

/**
 * Pick a lender from the brokerage's list, or choose "Other…" to type one that
 * isn't on the list yet. Value is the plain lender name (what the deal stores).
 */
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
  const known = !value || lenders.includes(value);
  const choice = value && !known ? OTHER : value;

  const options = [
    ...lenders.map((l) => ({ value: l, label: l })),
    { value: OTHER, label: "Other…" },
  ];

  return (
    <div className="flex flex-col gap-2">
      <SearchableSelect
        id={id}
        options={options}
        value={choice}
        onValueChange={(v) => onChange(v === OTHER ? "" : v)}
        placeholder="Select a lender"
        searchPlaceholder="Search lenders…"
        invalid={invalid}
      />
      {choice === OTHER && (
        <Input
          autoFocus
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Lender name"
        />
      )}
    </div>
  );
}
