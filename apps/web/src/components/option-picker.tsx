"use client";

import { Input } from "@/components/ui/input";
import { SearchableSelect } from "@/components/ui/searchable-select";

const OTHER = "__other__";

/**
 * Pick a value from a brokerage-managed list, or "Other…" to type one that
 * isn't on the list. Value is the plain string (what the record stores), so an
 * off-list value is kept and shown. Used for lenders, deal products, etc.
 */
export default function OptionPicker({
  options,
  value,
  onChange,
  id,
  invalid,
  placeholder = "Select…",
  searchPlaceholder = "Search…",
  otherInputPlaceholder = "Type a value",
}: {
  options: string[];
  value: string;
  onChange: (value: string) => void;
  id?: string;
  invalid?: boolean;
  placeholder?: string;
  searchPlaceholder?: string;
  otherInputPlaceholder?: string;
}) {
  const known = !value || options.includes(value);
  const choice = value && !known ? OTHER : value;

  const items = [
    ...options.map((o) => ({ value: o, label: o })),
    { value: OTHER, label: "Other…" },
  ];

  return (
    <div className="flex flex-col gap-2">
      <SearchableSelect
        id={id}
        options={items}
        value={choice}
        onValueChange={(v) => onChange(v === OTHER ? "" : v)}
        placeholder={placeholder}
        searchPlaceholder={searchPlaceholder}
        invalid={invalid}
      />
      {choice === OTHER && (
        <Input
          autoFocus
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={otherInputPlaceholder}
        />
      )}
    </div>
  );
}
