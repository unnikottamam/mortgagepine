"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import type {
  AmortizationResult,
  LandTransferResult,
  PaymentInput,
  PaymentResult,
  PrepaymentPenaltyResult,
} from "@/lib/api";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";

const money = new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD", maximumFractionDigits: 0 });
const money2 = new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD", maximumFractionDigits: 2 });

const FREQUENCIES = [
  { v: "monthly", l: "Monthly" },
  { v: "semimonthly", l: "Semi-monthly" },
  { v: "biweekly", l: "Bi-weekly" },
  { v: "accelerated_biweekly", l: "Accelerated bi-weekly" },
  { v: "weekly", l: "Weekly" },
  { v: "accelerated_weekly", l: "Accelerated weekly" },
];

const PROVINCES = [
  ["ON", "Ontario"], ["BC", "British Columbia"], ["AB", "Alberta"], ["QC", "Quebec"],
  ["MB", "Manitoba"], ["SK", "Saskatchewan"], ["NB", "New Brunswick"], ["NS", "Nova Scotia"],
  ["PE", "Prince Edward Island"], ["NL", "Newfoundland & Labrador"],
] as const;

const TABS = [
  { key: "payment", label: "Payment" },
  { key: "amortization", label: "Amortization" },
  { key: "prepayment", label: "Prepayment penalty" },
  { key: "ltt", label: "Land transfer tax" },
] as const;

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="bg-muted/40 flex flex-col gap-0.5 rounded-lg border p-3">
      <span className="text-muted-foreground text-xs">{label}</span>
      <span className="text-lg font-semibold tabular-nums">{value}</span>
      {sub && <span className="text-muted-foreground text-xs">{sub}</span>}
    </div>
  );
}

function months(n: number) {
  const y = Math.floor(n / 12);
  const m = n % 12;
  return `${y}y${m ? ` ${m}m` : ""}`;
}

export default function ToolsSuite({
  payment,
  amortization,
  prepayment,
  landTransfer,
}: {
  payment: (i: PaymentInput) => Promise<PaymentResult | null>;
  amortization: (i: PaymentInput & { extra_payment?: number }) => Promise<AmortizationResult | null>;
  prepayment: (i: {
    balance: number; annual_rate: number; months_remaining: number;
    rate_type: string; comparison_rate?: number | null;
  }) => Promise<PrepaymentPenaltyResult | null>;
  landTransfer: (i: {
    price: number; province?: string; first_time_buyer?: boolean; toronto?: boolean;
  }) => Promise<LandTransferResult | null>;
}) {
  const [tab, setTab] = useState<string>("payment");

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-4 border-b text-sm">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={cn(
              "-mb-px border-b-2 px-1 pb-2 font-medium transition-colors",
              t.key === tab
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "payment" && <PaymentTool run={payment} />}
      {tab === "amortization" && <AmortizationTool run={amortization} />}
      {tab === "prepayment" && <PrepaymentTool run={prepayment} />}
      {tab === "ltt" && <LttTool run={landTransfer} />}
    </div>
  );
}

function PaymentTool({ run }: { run: (i: PaymentInput) => Promise<PaymentResult | null> }) {
  const [pending, start] = useTransition();
  const [f, setF] = useState({ principal: "500000", rate: "4.99", amort: "25", freq: "monthly" });
  const [res, setRes] = useState<PaymentResult | null>(null);

  function go() {
    start(async () => {
      const r = await run({
        principal: Number(f.principal),
        annual_rate: Number(f.rate) / 100,
        amortization_years: Number(f.amort),
        frequency: f.freq,
      });
      if (r) setRes(r);
      else toast.error("Check your inputs.");
    });
  }

  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <div className="grid gap-3 sm:grid-cols-4">
          <Field label="Mortgage amount (CAD)" value={f.principal} onChange={(v) => setF({ ...f, principal: v })} />
          <Field label="Interest rate (%)" value={f.rate} onChange={(v) => setF({ ...f, rate: v })} />
          <Field label="Amortization (yrs)" value={f.amort} onChange={(v) => setF({ ...f, amort: v })} />
          <div className="flex flex-col gap-1.5">
            <Label>Frequency</Label>
            <Select value={f.freq} onValueChange={(v) => v && setF({ ...f, freq: String(v) })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {FREQUENCIES.map((x) => <SelectItem key={x.v} value={x.v}>{x.l}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>
        <Button className="w-fit" onClick={go} disabled={pending}>Calculate</Button>
        {res && (
          <div className="grid gap-3 sm:grid-cols-3">
            <Stat label="Payment" value={money2.format(res.payment)} sub={`${res.payments_per_year}×/yr`} />
            <Stat label="Total interest" value={money.format(res.total_interest)} />
            <Stat label="Payoff" value={months(res.effective_amortization_months)} sub={`${res.n_payments} payments`} />
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function AmortizationTool({
  run,
}: {
  run: (i: PaymentInput & { extra_payment?: number }) => Promise<AmortizationResult | null>;
}) {
  const [pending, start] = useTransition();
  const [f, setF] = useState({ principal: "500000", rate: "4.99", amort: "25", freq: "monthly", extra: "0" });
  const [res, setRes] = useState<AmortizationResult | null>(null);

  function go() {
    start(async () => {
      const r = await run({
        principal: Number(f.principal),
        annual_rate: Number(f.rate) / 100,
        amortization_years: Number(f.amort),
        frequency: f.freq,
        extra_payment: Number(f.extra) || 0,
      });
      if (r) setRes(r);
      else toast.error("Check your inputs.");
    });
  }

  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <div className="grid gap-3 sm:grid-cols-5">
          <Field label="Amount (CAD)" value={f.principal} onChange={(v) => setF({ ...f, principal: v })} />
          <Field label="Rate (%)" value={f.rate} onChange={(v) => setF({ ...f, rate: v })} />
          <Field label="Amort (yrs)" value={f.amort} onChange={(v) => setF({ ...f, amort: v })} />
          <div className="flex flex-col gap-1.5">
            <Label>Frequency</Label>
            <Select value={f.freq} onValueChange={(v) => v && setF({ ...f, freq: String(v) })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {FREQUENCIES.map((x) => <SelectItem key={x.v} value={x.v}>{x.l}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <Field label="Extra / period" value={f.extra} onChange={(v) => setF({ ...f, extra: v })} />
        </div>
        <Button className="w-fit" onClick={go} disabled={pending}>Build schedule</Button>
        {res && (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              <Stat label="Payment" value={money2.format(res.payment)} />
              <Stat label="Total interest" value={money.format(res.total_interest)} />
              <Stat label="Payoff" value={months(res.payoff_months)} />
            </div>
            {res.interest_saved != null && res.interest_saved > 0 && (
              <div className="rounded-md border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-900 dark:border-emerald-500/40 dark:bg-emerald-500/10 dark:text-emerald-200">
                Extra payments save <strong>{money.format(res.interest_saved)}</strong> in interest
                and <strong>{months(res.months_saved ?? 0)}</strong> off the amortization.
              </div>
            )}
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-muted-foreground border-b text-left text-xs">
                  <tr>
                    <th className="px-3 py-2 font-medium">Year</th>
                    <th className="px-3 py-2 text-right font-medium">Interest</th>
                    <th className="px-3 py-2 text-right font-medium">Principal</th>
                    <th className="px-3 py-2 text-right font-medium">Balance</th>
                  </tr>
                </thead>
                <tbody>
                  {res.years.map((y) => (
                    <tr key={y.year} className="border-b last:border-0">
                      <td className="px-3 py-1.5">{y.year}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{money.format(y.interest)}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{money.format(y.principal)}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{money.format(y.balance)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function PrepaymentTool({
  run,
}: {
  run: (i: {
    balance: number; annual_rate: number; months_remaining: number;
    rate_type: string; comparison_rate?: number | null;
  }) => Promise<PrepaymentPenaltyResult | null>;
}) {
  const [pending, start] = useTransition();
  const [f, setF] = useState({ balance: "400000", rate: "4.99", months: "36", type: "fixed", cmp: "3.50" });
  const [res, setRes] = useState<PrepaymentPenaltyResult | null>(null);

  function go() {
    start(async () => {
      const r = await run({
        balance: Number(f.balance),
        annual_rate: Number(f.rate) / 100,
        months_remaining: Number(f.months),
        rate_type: f.type,
        comparison_rate: f.type === "fixed" ? Number(f.cmp) / 100 : null,
      });
      if (r) setRes(r);
      else toast.error("Check your inputs.");
    });
  }

  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <div className="grid gap-3 sm:grid-cols-5">
          <Field label="Balance (CAD)" value={f.balance} onChange={(v) => setF({ ...f, balance: v })} />
          <Field label="Your rate (%)" value={f.rate} onChange={(v) => setF({ ...f, rate: v })} />
          <Field label="Months left" value={f.months} onChange={(v) => setF({ ...f, months: v })} />
          <div className="flex flex-col gap-1.5">
            <Label>Rate type</Label>
            <Select value={f.type} onValueChange={(v) => v && setF({ ...f, type: String(v) })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="fixed">Fixed</SelectItem>
                <SelectItem value="variable">Variable</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Field
            label="Current rate (%)"
            value={f.cmp}
            onChange={(v) => setF({ ...f, cmp: v })}
            disabled={f.type !== "fixed"}
          />
        </div>
        <Button className="w-fit" onClick={go} disabled={pending}>Estimate penalty</Button>
        {res && (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              <Stat label="3-month interest" value={money2.format(res.three_month_interest)} />
              <Stat label="IRD" value={money2.format(res.ird)} sub={res.rate_type === "variable" ? "n/a for variable" : undefined} />
              <Stat label="Estimated penalty" value={money2.format(res.penalty)} sub={res.method === "ird" ? "IRD applies" : "3-month interest"} />
            </div>
            {res.notes.map((n, i) => (
              <p key={i} className="text-muted-foreground text-xs">{n}</p>
            ))}
          </>
        )}
      </CardContent>
    </Card>
  );
}

function LttTool({
  run,
}: {
  run: (i: {
    price: number; province?: string; first_time_buyer?: boolean; toronto?: boolean;
  }) => Promise<LandTransferResult | null>;
}) {
  const [pending, start] = useTransition();
  const [f, setF] = useState({ price: "800000", province: "ON", ftb: false, toronto: false });
  const [res, setRes] = useState<LandTransferResult | null>(null);

  function go() {
    start(async () => {
      const r = await run({
        price: Number(f.price),
        province: f.province,
        first_time_buyer: f.ftb,
        toronto: f.province === "ON" && f.toronto,
      });
      if (r) setRes(r);
      else toast.error("Check your inputs.");
    });
  }

  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Purchase price (CAD)" value={f.price} onChange={(v) => setF({ ...f, price: v })} />
          <div className="flex flex-col gap-1.5">
            <Label>Province</Label>
            <Select value={f.province} onValueChange={(v) => v && setF({ ...f, province: String(v) })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {PROVINCES.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col justify-end gap-2 pb-1">
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={f.ftb} onCheckedChange={(c) => setF({ ...f, ftb: c === true })} />
              First-time buyer
            </label>
            {f.province === "ON" && (
              <label className="flex items-center gap-2 text-sm">
                <Checkbox checked={f.toronto} onCheckedChange={(c) => setF({ ...f, toronto: c === true })} />
                In Toronto (municipal LTT)
              </label>
            )}
          </div>
        </div>
        <Button className="w-fit" onClick={go} disabled={pending}>Calculate</Button>
        {res && (
          <div className="grid gap-3 sm:grid-cols-3">
            <Stat label="Gross LTT" value={money2.format(res.gross_ltt)} />
            <Stat label="First-time rebate" value={money2.format(res.rebate)} />
            <Stat label="Net land transfer tax" value={money2.format(res.net_ltt)} />
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function Field({
  label, value, onChange, disabled,
}: {
  label: string; value: string; onChange: (v: string) => void; disabled?: boolean;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label>{label}</Label>
      <Input inputMode="decimal" value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}
