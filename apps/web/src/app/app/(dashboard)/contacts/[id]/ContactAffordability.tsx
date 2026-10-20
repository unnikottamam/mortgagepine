"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Calculator, FileCheck2 } from "lucide-react";
import type { QualificationInput, QualificationResult } from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const money = new Intl.NumberFormat("en-CA", {
  style: "currency",
  currency: "CAD",
  maximumFractionDigits: 0,
});

const PROVINCES = ["ON", "BC", "AB", "QC", "OTHER"];
const ROLE_LABEL: Record<string, string> = {
  PRIMARY: "Primary",
  CO_BORROWER: "Co-borrower",
  GUARANTOR: "Guarantor",
};

type Household = {
  combined: number;
  borrowerCount: number;
  breakdown: { name: string; role: string; annual_income: number | null; source: string | null; counted: boolean }[];
};

export default function ContactAffordability({
  income,
  source,
  household,
  runQualify,
}: {
  income: number | null;
  source: string | null;
  household?: Household | null;
  runQualify: (input: QualificationInput) => Promise<QualificationResult | null>;
}) {
  // Prefer the combined household income (across all borrowers) when available.
  const startIncome = household && household.combined > 0 ? household.combined : income;
  const [form, setForm] = useState({
    annual_income: startIncome != null ? String(startIncome) : "",
    down_payment: "",
    monthly_debts: "0",
    contract_rate: "5",
    province: "ON",
    first_time_buyer: false,
    toronto: false,
  });
  const [result, setResult] = useState<QualificationResult | null>(null);
  const [pending, start] = useTransition();

  const num = (v: string) => (v.trim() === "" ? 0 : Number(v));

  function estimate() {
    if (num(form.annual_income) <= 0) {
      toast.error("Enter or derive an annual income first.");
      return;
    }
    start(async () => {
      const res = await runQualify({
        annual_income: num(form.annual_income),
        down_payment: num(form.down_payment),
        monthly_debts: num(form.monthly_debts),
        property_taxes_monthly: 0,
        heating_monthly: 0,
        condo_fees_monthly: 0,
        contract_rate: num(form.contract_rate) / 100,
        amortization_years: 25,
        credit_score: null,
        province: form.province,
        first_time_buyer: form.first_time_buyer,
        toronto: form.province === "ON" ? form.toronto : false,
      });
      if (res) setResult(res);
      else toast.error("Could not compute estimate.");
    });
  }

  return (
    <div className="flex flex-col gap-4">
      {household && household.breakdown.length > 1 ? (
        <div className="flex flex-col gap-2 rounded-lg border p-3 text-sm">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 font-medium">
              <FileCheck2 className="text-primary h-4 w-4 shrink-0" />
              Household qualifying income ({household.borrowerCount} borrower
              {household.borrowerCount === 1 ? "" : "s"})
            </span>
            <span className="font-semibold">{money.format(household.combined)}/yr</span>
          </div>
          <ul className="flex flex-col gap-0.5">
            {household.breakdown.map((b, i) => (
              <li key={i} className="text-muted-foreground flex items-center justify-between gap-2">
                <span>
                  {b.name} · {ROLE_LABEL[b.role] ?? b.role}
                  {!b.counted && " (not counted)"}
                </span>
                <span>
                  {b.annual_income != null ? `${money.format(b.annual_income)}${b.source ? ` · ${b.source}` : ""}` : "no confirmed income"}
                </span>
              </li>
            ))}
          </ul>
          <p className="text-muted-foreground text-xs">
            Combined from each borrower&apos;s confirmed documents; a guarantor isn&apos;t counted in the ratios.
          </p>
        </div>
      ) : income != null ? (
        <div className="flex items-center gap-2 rounded-lg bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700 dark:text-emerald-400">
          <FileCheck2 className="h-4 w-4 shrink-0" />
          Income {money.format(income)}/yr from confirmed {source}.
        </div>
      ) : (
        <p className="text-muted-foreground text-sm">
          No income from confirmed documents yet — confirm a pay stub, T4, or NOA above,
          or enter income manually.
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Annual income ($/yr)" value={form.annual_income}
          onChange={(v) => setForm((s) => ({ ...s, annual_income: v }))} />
        <Field label="Down payment ($)" value={form.down_payment}
          onChange={(v) => setForm((s) => ({ ...s, down_payment: v }))} />
        <Field label="Monthly debts ($)" value={form.monthly_debts}
          onChange={(v) => setForm((s) => ({ ...s, monthly_debts: v }))} />
        <Field label="Contract rate (%)" value={form.contract_rate}
          onChange={(v) => setForm((s) => ({ ...s, contract_rate: v }))} />
        <div className="flex flex-col gap-1.5">
          <Label>Province</Label>
          <Select value={form.province}
            onValueChange={(v) => v && setForm((s) => ({ ...s, province: String(v) }))}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              {PROVINCES.map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="flex flex-wrap gap-4">
        <label className="flex items-center gap-2 text-sm">
          <Checkbox checked={form.first_time_buyer}
            onCheckedChange={(c) => setForm((s) => ({ ...s, first_time_buyer: c === true }))} />
          First-time home buyer
        </label>
        {form.province === "ON" && (
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={form.toronto}
              onCheckedChange={(c) => setForm((s) => ({ ...s, toronto: c === true }))} />
            In Toronto
          </label>
        )}
      </div>

      <Button type="button" className="w-fit" onClick={estimate} disabled={pending}>
        <Calculator className="h-4 w-4" />
        Estimate affordability
      </Button>

      {result && (
        <div className="border-primary/30 bg-primary/5 flex flex-col gap-2 rounded-xl border p-4">
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground text-sm">Max home price</span>
            <Badge variant="secondary">Estimate</Badge>
          </div>
          <p className="text-primary text-2xl font-bold">
            {money.format(result.purchase_price ?? result.max_mortgage)}
          </p>
          <dl className="flex flex-col gap-1 text-sm">
            <Row label="Max mortgage" value={money.format(result.max_mortgage)} />
            {result.cash_to_close != null && (
              <Row label="Cash to close" value={money.format(result.cash_to_close)} />
            )}
            <Row label="Stress rate" value={`${(result.qualifying_rate * 100).toFixed(2)}%`} />
          </dl>
          <p className="text-muted-foreground text-xs">Estimate only — not a lender approval.</p>
        </div>
      )}
    </div>
  );
}

function Field({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label>{label}</Label>
      <Input inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}
