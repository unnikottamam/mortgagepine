"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Calculator, Info } from "lucide-react";
import type { QualificationInput, QualificationResult } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const PROVINCES = [
  { value: "ON", label: "Ontario" },
  { value: "BC", label: "British Columbia" },
  { value: "AB", label: "Alberta" },
  { value: "QC", label: "Quebec" },
  { value: "MB", label: "Manitoba" },
  { value: "SK", label: "Saskatchewan" },
  { value: "NB", label: "New Brunswick" },
  { value: "NS", label: "Nova Scotia" },
  { value: "PE", label: "Prince Edward Island" },
  { value: "NL", label: "Newfoundland & Labrador" },
  { value: "OTHER", label: "Other" },
];

const money = new Intl.NumberFormat("en-CA", {
  style: "currency",
  currency: "CAD",
  maximumFractionDigits: 0,
});

const FIELDS: { key: keyof FormState; label: string; hint?: string; suffix?: string }[] = [
  { key: "annual_income", label: "Annual income", suffix: "$/yr" },
  { key: "down_payment", label: "Down payment", suffix: "$" },
  { key: "monthly_debts", label: "Other monthly debts", hint: "car, loans, cards", suffix: "$/mo" },
  { key: "property_taxes_monthly", label: "Property taxes", suffix: "$/mo" },
  { key: "heating_monthly", label: "Heating", suffix: "$/mo" },
  { key: "condo_fees_monthly", label: "Condo fees", suffix: "$/mo" },
  { key: "contract_rate", label: "Contract rate", suffix: "%" },
  { key: "amortization_years", label: "Amortization", suffix: "yrs" },
  { key: "credit_score", label: "Credit score", hint: "self-reported, optional" },
];

type FormState = {
  annual_income: string;
  down_payment: string;
  monthly_debts: string;
  property_taxes_monthly: string;
  heating_monthly: string;
  condo_fees_monthly: string;
  contract_rate: string;
  amortization_years: string;
  credit_score: string;
  rental_income_monthly: string;
  rental_offset_rate: string; // percent
};

const DEFAULTS: FormState = {
  annual_income: "120000",
  down_payment: "100000",
  monthly_debts: "500",
  property_taxes_monthly: "400",
  heating_monthly: "150",
  condo_fees_monthly: "0",
  contract_rate: "5",
  amortization_years: "25",
  credit_score: "740",
  rental_income_monthly: "2500",
  rental_offset_rate: "50",
};

export default function QualifyCalculator({
  runQualify,
  rentalDefault = false,
}: {
  runQualify: (input: QualificationInput) => Promise<QualificationResult | null>;
  rentalDefault?: boolean;
}) {
  const [form, setForm] = useState<FormState>(DEFAULTS);
  const [province, setProvince] = useState("ON");
  const [firstTime, setFirstTime] = useState(false);
  const [toronto, setToronto] = useState(false);
  const [newBuild, setNewBuild] = useState(false);
  const [rental, setRental] = useState(rentalDefault);
  const [result, setResult] = useState<QualificationResult | null>(null);
  const [pending, start] = useTransition();

  function set(k: keyof FormState, v: string) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  function calculate() {
    const num = (v: string) => (v.trim() === "" ? 0 : Number(v));
    const input: QualificationInput = {
      annual_income: num(form.annual_income),
      down_payment: num(form.down_payment),
      monthly_debts: num(form.monthly_debts),
      property_taxes_monthly: num(form.property_taxes_monthly),
      heating_monthly: num(form.heating_monthly),
      condo_fees_monthly: num(form.condo_fees_monthly),
      contract_rate: num(form.contract_rate) / 100, // % -> decimal
      amortization_years: num(form.amortization_years) || 25,
      credit_score: form.credit_score.trim() === "" ? null : num(form.credit_score),
      province,
      first_time_buyer: firstTime,
      toronto: province === "ON" ? toronto : false,
      new_build: newBuild,
      ...(rental
        ? {
            rental_income_monthly: num(form.rental_income_monthly),
            rental_offset_rate: (num(form.rental_offset_rate) || 50) / 100,
          }
        : {}),
    };
    if (input.annual_income <= 0) {
      toast.error("Enter an annual income.");
      return;
    }
    start(async () => {
      const res = await runQualify(input);
      if (res) setResult(res);
      else toast.error("Could not compute estimate.");
    });
  }

  return (
    <div className="grid gap-6 lg:grid-cols-5">
      <Card className="lg:col-span-3">
        <CardHeader>
          <CardTitle className="text-base">Borrower details</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 sm:grid-cols-2">
            {FIELDS.map((f) => (
              <div key={f.key} className="flex flex-col gap-1.5">
                <Label htmlFor={f.key}>
                  {f.label}
                  {f.suffix && <span className="text-muted-foreground"> ({f.suffix})</span>}
                </Label>
                <Input
                  id={f.key}
                  inputMode="decimal"
                  value={form[f.key]}
                  onChange={(e) => set(f.key, e.target.value)}
                />
                {f.hint && <span className="text-muted-foreground text-xs">{f.hint}</span>}
              </div>
            ))}
          </div>
          <div className="mt-4 flex flex-col gap-3 border-t pt-4">
            <div className="flex flex-col gap-1.5">
              <Label>Province (for land transfer tax &amp; closing costs)</Label>
              <Select value={province} onValueChange={(v) => v && setProvince(String(v))}>
                <SelectTrigger className="w-full sm:w-56">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PROVINCES.map((p) => (
                    <SelectItem key={p.value} value={p.value}>
                      {p.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={firstTime} onCheckedChange={(c) => setFirstTime(c === true)} />
              First-time home buyer
            </label>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={newBuild} onCheckedChange={(c) => setNewBuild(c === true)} />
              Newly built home
            </label>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={rental} onCheckedChange={(c) => setRental(c === true)} />
              Investment / rental property
            </label>
            {rental && (
              <div className="bg-muted/40 grid gap-3 rounded-md border p-3 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="rent">Gross monthly rent ($/mo)</Label>
                  <Input
                    id="rent"
                    inputMode="decimal"
                    value={form.rental_income_monthly}
                    onChange={(e) => set("rental_income_monthly", e.target.value)}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="rent-pct">Rent counted (%)</Label>
                  <Input
                    id="rent-pct"
                    inputMode="decimal"
                    value={form.rental_offset_rate}
                    onChange={(e) => set("rental_offset_rate", e.target.value)}
                  />
                  <span className="text-muted-foreground text-xs">
                    Lenders count ~50–80% of rent (add-back vs offset varies).
                  </span>
                </div>
              </div>
            )}
            {province === "ON" && (
              <label className="flex items-center gap-2 text-sm">
                <Checkbox checked={toronto} onCheckedChange={(c) => setToronto(c === true)} />
                Property is in Toronto (municipal LTT)
              </label>
            )}
          </div>

          <Button onClick={calculate} disabled={pending} className="mt-5 w-full sm:w-auto">
            <Calculator className="h-4 w-4" />
            {pending ? "Calculating…" : "Estimate"}
          </Button>
        </CardContent>
      </Card>

      <div className="lg:col-span-2">
        {result ? (
          <Card className="bg-primary/5 border-primary/30">
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base">
                  {result.purchase_price != null ? "Estimated purchase power" : "Estimated max mortgage"}
                </CardTitle>
                <Badge variant="secondary">Estimate</Badge>
              </div>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <div>
                <div className="text-primary text-4xl font-bold">
                  {money.format(result.purchase_price ?? result.max_mortgage)}
                </div>
                {result.purchase_price != null && (
                  <p className="text-muted-foreground mt-1 text-xs">
                    max home price with {money.format(result.down_payment ?? 0)} down
                  </p>
                )}
              </div>

              <dl className="flex flex-col gap-2 text-sm">
                <Row label="Max mortgage" value={money.format(result.max_mortgage)} />
                {result.ltv != null && (
                  <Row
                    label="Loan-to-value"
                    value={`${(result.ltv * 100).toFixed(1)}%`}
                    extra={
                      <Badge variant={result.insured ? "default" : "secondary"}>
                        {result.insured ? "Insured" : "Conventional"}
                      </Badge>
                    }
                  />
                )}
                {result.cmhc_premium != null && result.cmhc_premium > 0 && (
                  <Row
                    label={`CMHC premium (${((result.cmhc_premium_rate ?? 0) * 100).toFixed(2)}%)`}
                    value={money.format(result.cmhc_premium)}
                  />
                )}
                {result.total_mortgage != null && result.total_mortgage !== result.max_mortgage && (
                  <Row label="Mortgage + premium" value={money.format(result.total_mortgage)} />
                )}
                {result.min_down_payment != null && (
                  <Row label="Min. down for this price" value={money.format(result.min_down_payment)} />
                )}
                {result.credit_band != null && (
                  <Row
                    label="Credit (self-reported)"
                    value={`${result.credit_score} · ${result.credit_band}`}
                    extra={
                      <Badge variant="outline" className="text-[10px]">
                        soft
                      </Badge>
                    }
                  />
                )}
                <Row label="Qualifying (stress) rate" value={`${(result.qualifying_rate * 100).toFixed(2)}%`} />
                {result.counted_rental_income != null && (
                  <Row
                    label={`Rental income counted (${Math.round((result.rental_offset_rate ?? 0) * 100)}%)`}
                    value={`+${money.format(result.counted_rental_income)}/mo`}
                  />
                )}
                <Row label="Max monthly payment" value={money.format(result.max_monthly_payment)} />
                <Row label="Rule version" value={result.rules_version} muted />
              </dl>

              {result.cash_to_close != null && (
                <div className="flex flex-col gap-2 border-t pt-3">
                  <p className="text-sm font-semibold">Cash needed to close</p>
                  <dl className="flex flex-col gap-2 text-sm">
                    <Row
                      label="Land transfer tax"
                      value={money.format(result.land_transfer_tax ?? 0)}
                    />
                    {result.ltt_rebate != null && result.ltt_rebate > 0 && (
                      <Row
                        label="First-time home buyer rebate"
                        value={`− ${money.format(result.ltt_rebate)}`}
                      />
                    )}
                    {result.closing_costs &&
                      Object.entries(result.closing_costs).map(([k, v]) => (
                        <Row
                          key={k}
                          label={k.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}
                          value={money.format(v)}
                        />
                      ))}
                    <div className="border-t pt-2">
                      <Row
                        label="Cash to close (incl. down payment)"
                        value={money.format(result.cash_to_close)}
                      />
                    </div>
                  </dl>
                </div>
              )}

              <div className="text-muted-foreground flex flex-col gap-1 border-t pt-3 text-xs">
                {result.notes.map((n, i) => (
                  <p key={i} className="flex gap-1.5">
                    <Info className="mt-0.5 h-3 w-3 shrink-0" />
                    {n}
                  </p>
                ))}
              </div>
            </CardContent>
          </Card>
        ) : (
          <Card className="text-muted-foreground flex h-full items-center justify-center border-dashed p-10 text-center text-sm">
            Enter details and hit Estimate to see the maximum mortgage.
          </Card>
        )}
      </div>
    </div>
  );
}

function Row({
  label,
  value,
  muted,
  extra,
}: {
  label: string;
  value: string;
  muted?: boolean;
  extra?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="flex items-center gap-2">
        {extra}
        <span className={muted ? "text-muted-foreground font-mono text-xs" : "font-medium"}>
          {value}
        </span>
      </dd>
    </div>
  );
}
