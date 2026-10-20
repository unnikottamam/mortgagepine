"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { OrgSettings } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FieldError } from "@/components/field-error";

export default function CommissionForm({
  rate,
  save,
}: {
  rate: number; // fraction, e.g. 0.01
  save: (data: Partial<OrgSettings>) => Promise<boolean>;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  // Shown and entered as a percent; stored as a fraction.
  const [value, setValue] = useState(String(rate * 100));
  const [error, setError] = useState<string | undefined>();

  function submit() {
    const pct = Number(value);
    if (!value.trim() || Number.isNaN(pct) || pct < 0 || pct > 100) {
      setError("Enter a rate between 0 and 100.");
      return;
    }
    start(async () => {
      const ok = await save({ commission_rate: pct / 100 });
      if (ok) {
        toast.success("Commission rate saved");
        router.refresh();
      } else toast.error("Could not save the commission rate.");
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-muted-foreground text-sm">
        Default finder&apos;s-fee rate applied to each deal&apos;s loan amount for commission
        estimates. Individual deals can override this.
      </p>
      <div className="flex flex-col gap-1.5 sm:max-w-xs">
        <Label htmlFor="commission-rate">Default commission rate (%)</Label>
        <Input
          id="commission-rate"
          inputMode="decimal"
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setError(undefined);
          }}
          aria-invalid={!!error}
          aria-describedby={error ? "commission-rate-err" : undefined}
        />
        <FieldError id="commission-rate-err" message={error} />
      </div>
      <Button type="button" className="w-fit" onClick={submit} disabled={pending}>
        Save commission rate
      </Button>
    </div>
  );
}
