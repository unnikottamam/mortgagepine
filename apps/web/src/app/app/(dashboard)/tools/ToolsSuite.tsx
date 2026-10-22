"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { toast } from "sonner";
import type {
  AmortizationResult,
  BridgeResult,
  ClosingCostsResult,
  DscrResult,
  GstRebateResult,
  RentalCashflowResult,
  LandTransferResult,
  LtvResult,
  MortgageSegment,
  PaymentInput,
  PaymentResult,
  PrepaymentPenaltyResult,
  RefinanceResult,
  RenewalResult,
  RentVsBuyResult,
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
  { key: "refinance", label: "Refinance" },
  { key: "renewal", label: "Renewal" },
  { key: "rentbuy", label: "Rent vs buy" },
  { key: "rental", label: "Rental cash flow" },
  { key: "prepayment", label: "Prepayment penalty" },
  { key: "ltt", label: "Land transfer tax" },
  { key: "gst", label: "GST/HST rebate" },
  { key: "closing", label: "Closing costs" },
  { key: "dscr", label: "Commercial (DSCR)" },
  { key: "ltv", label: "Equity / LTV" },
  { key: "bridge", label: "Bridge" },
] as const;

// Which calculator tab fits a segment's qualifying method. Income-qualified
// methods (gds_tds/rental/cashflow) route to the Affordability Estimator instead.
function tabForMethod(method: string): string | null {
  if (method === "dscr") return "dscr";
  if (method === "equity") return "ltv";
  return null; // gds_tds | rental | cashflow => Estimator
}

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
  dscr,
  ltv,
  refinance,
  renewal,
  rentVsBuy,
  closingCosts,
  bridge,
  rentalCashflow,
  gstRebate,
  segments,
  initialSegment,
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
  dscr: (i: {
    noi: number; annual_rate: number; amortization_years: number;
    loan_amount?: number | null; min_dscr: number;
  }) => Promise<DscrResult | null>;
  ltv: (i: { property_value: number; max_ltv: number; existing_debt?: number }) => Promise<LtvResult | null>;
  refinance: (i: {
    balance: number; current_rate: number; remaining_amortization_years: number;
    new_rate: number; new_amortization_years: number; extra_funds?: number;
    penalty?: number; costs?: number; property_value?: number;
  }) => Promise<RefinanceResult | null>;
  renewal: (i: {
    balance: number; remaining_amortization_years: number; term_years: number;
    offer_rate: number; market_rate?: number;
  }) => Promise<RenewalResult | null>;
  rentVsBuy: (i: {
    monthly_rent: number; home_price: number; down_payment: number;
    horizon_years: number; mortgage_rate?: number; appreciation?: number;
    investment_return?: number; rent_growth?: number; property_tax_monthly?: number;
    maintenance_monthly?: number; condo_fees_monthly?: number; closing_costs?: number;
    selling_cost_pct?: number;
  }) => Promise<RentVsBuyResult | null>;
  closingCosts: (i: {
    price: number; down_payment: number; province?: string;
    first_time_buyer?: boolean; toronto?: boolean; amortization_years?: number;
  }) => Promise<ClosingCostsResult | null>;
  bridge: (i: { amount: number; annual_rate: number; days: number; admin_fee?: number }) => Promise<BridgeResult | null>;
  rentalCashflow: (i: {
    purchase_price: number; down_payment: number; monthly_rent: number;
    mortgage_rate?: number; amortization_years?: number; vacancy_rate?: number;
    operating_costs_monthly?: number; closing_costs?: number;
  }) => Promise<RentalCashflowResult | null>;
  gstRebate: (i: { price: number; province?: string; first_time_buyer?: boolean }) => Promise<GstRebateResult | null>;
  segments: MortgageSegment[];
  initialSegment?: string;
}) {
  const initialSeg = segments.find((s) => s.code === initialSegment);
  const segment = initialSeg?.code ?? "";
  const [tab, setTab] = useState<string>(
    initialSeg ? (tabForMethod(initialSeg.qualifying_method) ?? "payment") : "payment",
  );
  const seg = initialSeg;
  const incomeQualified = seg != null && tabForMethod(seg.qualifying_method) === null;
  // Seed the DSCR/LTV tools from a deal's segment (when deep-linked from a deal).
  const seedMinDscr = seg?.insurable ? "1.10" : "1.20";
  const seedMaxLtv = seg?.max_ltv != null ? String(Math.round(seg.max_ltv * 100)) : "65";
  const routedTabLabel = TABS.find((t) => t.key === tabForMethod(seg?.qualifying_method ?? ""))?.label;

  return (
    <div className="flex flex-col gap-4">
      {/* Context note only when arriving from a deal (?segment=…). */}
      {seg && !incomeQualified && routedTabLabel && (
        <div className="bg-muted/40 rounded-lg border px-3 py-2 text-xs">
          Showing the <strong>{routedTabLabel}</strong> calculator for <strong>{seg.label}</strong>.
          <span className="text-muted-foreground">
            {" "}Down {seg.min_down_label}
            {seg.max_ltv != null && ` · max LTV ${Math.round(seg.max_ltv * 100)}%`}
            {` · qualifies on ${seg.qualifying_method}`}
          </span>
        </div>
      )}

      {incomeQualified && (
        <div className="rounded-md border border-sky-300 bg-sky-50 px-3 py-2 text-sm text-sky-900 dark:border-sky-500/40 dark:bg-sky-500/10 dark:text-sky-200">
          <strong>{seg?.label}</strong> qualifies on income ({seg?.qualifying_method}). Size it in
          the{" "}
          <Link href={`/qualify?segment=${seg?.code ?? ""}`} className="font-medium underline">Affordability Estimator</Link>
          {seg?.qualifying_method === "rental" && " (add the property's rental income)"} — the
          calculators below cover payment, penalty and tax math for any mortgage.
        </div>
      )}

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
      {tab === "refinance" && <RefinanceTool run={refinance} />}
      {tab === "renewal" && <RenewalTool run={renewal} />}
      {tab === "rentbuy" && <RentVsBuyTool run={rentVsBuy} />}
      {tab === "rental" && <RentalTool run={rentalCashflow} />}
      {tab === "prepayment" && <PrepaymentTool run={prepayment} />}
      {tab === "ltt" && <LttTool run={landTransfer} />}
      {tab === "gst" && <GstRebateTool run={gstRebate} />}
      {tab === "closing" && <ClosingTool run={closingCosts} />}
      {tab === "dscr" && <DscrTool key={`dscr-${segment}`} run={dscr} initialMinDscr={seedMinDscr} />}
      {tab === "ltv" && <LtvTool key={`ltv-${segment}`} run={ltv} initialMaxLtv={seedMaxLtv} />}
      {tab === "bridge" && <BridgeTool run={bridge} />}
    </div>
  );
}

function RefinanceTool({
  run,
}: {
  run: (i: {
    balance: number; current_rate: number; remaining_amortization_years: number;
    new_rate: number; new_amortization_years: number; extra_funds?: number;
    penalty?: number; costs?: number; property_value?: number;
  }) => Promise<RefinanceResult | null>;
}) {
  const [pending, start] = useTransition();
  const [f, setF] = useState({
    balance: "400000", crate: "5.5", camort: "22", nrate: "4.5", namort: "22",
    extra: "0", penalty: "6000", costs: "1500", value: "700000",
  });
  const [res, setRes] = useState<RefinanceResult | null>(null);

  function go() {
    start(async () => {
      const r = await run({
        balance: Number(f.balance),
        current_rate: Number(f.crate) / 100,
        remaining_amortization_years: Number(f.camort),
        new_rate: Number(f.nrate) / 100,
        new_amortization_years: Number(f.namort),
        extra_funds: Number(f.extra) || 0,
        penalty: Number(f.penalty) || 0,
        costs: Number(f.costs) || 0,
        property_value: Number(f.value) || 0,
      });
      if (r) setRes(r);
      else toast.error("Check your inputs.");
    });
  }

  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <p className="text-muted-foreground text-sm">
          Compare your current mortgage with a refinance — new rate/amortization, optional equity
          take-out — netting the penalty and costs. Refinances are capped at 80% LTV.
        </p>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Current balance" value={f.balance} onChange={(v) => setF({ ...f, balance: v })} />
          <Field label="Current rate (%)" value={f.crate} onChange={(v) => setF({ ...f, crate: v })} />
          <Field label="Remaining amort (yrs)" value={f.camort} onChange={(v) => setF({ ...f, camort: v })} />
          <Field label="New rate (%)" value={f.nrate} onChange={(v) => setF({ ...f, nrate: v })} />
          <Field label="New amort (yrs)" value={f.namort} onChange={(v) => setF({ ...f, namort: v })} />
          <Field label="Equity take-out" value={f.extra} onChange={(v) => setF({ ...f, extra: v })} hint="cash out / debt to roll in (added to the new loan)" />
          <Field label="Prepayment penalty" value={f.penalty} onChange={(v) => setF({ ...f, penalty: v })} hint="use the Prepayment penalty tab to estimate" />
          <Field label="Other costs" value={f.costs} onChange={(v) => setF({ ...f, costs: v })} hint="legal, appraisal, discharge" />
          <Field label="Property value" value={f.value} onChange={(v) => setF({ ...f, value: v })} hint="to check the 80% refinance cap" />
        </div>
        <Button className="w-fit" onClick={go} disabled={pending}>Compare</Button>
        {res && (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              <Stat label="New payment" value={money2.format(res.new_payment)} sub={`was ${money2.format(res.current_payment)}`} />
              <Stat
                label={res.monthly_change >= 0 ? "Monthly saving" : "Monthly increase"}
                value={money2.format(Math.abs(res.monthly_change))}
              />
              <Stat
                label="Break-even"
                value={res.break_even_months != null ? months(res.break_even_months) : "—"}
                sub={`upfront ${money.format(res.upfront_cost)}`}
              />
            </div>
            {res.over_ltv_limit && (
              <div className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
                New loan {money.format(res.new_loan)} exceeds the 80% refinance cap
                {res.max_refinance_loan != null && ` (~${money.format(res.max_refinance_loan)})`}.
              </div>
            )}
            {res.notes.map((n, i) => <p key={i} className="text-muted-foreground text-xs">{n}</p>)}
          </>
        )}
      </CardContent>
    </Card>
  );
}

function RenewalTool({
  run,
}: {
  run: (i: {
    balance: number; remaining_amortization_years: number; term_years: number;
    offer_rate: number; market_rate?: number;
  }) => Promise<RenewalResult | null>;
}) {
  const [pending, start] = useTransition();
  const [f, setF] = useState({ balance: "350000", amort: "20", term: "5", offer: "5.5", market: "4.5" });
  const [res, setRes] = useState<RenewalResult | null>(null);

  function go() {
    start(async () => {
      const r = await run({
        balance: Number(f.balance),
        remaining_amortization_years: Number(f.amort),
        term_years: Number(f.term),
        offer_rate: Number(f.offer) / 100,
        market_rate: f.market.trim() ? Number(f.market) / 100 : undefined,
      });
      if (r) setRes(r);
      else toast.error("Check your inputs.");
    });
  }

  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <p className="text-muted-foreground text-sm">
          Compare your lender&apos;s renewal offer with switching to a better rate, over the next
          term. A straight switch is exempt from the stress test (since Nov 2024).
        </p>
        <div className="grid gap-3 sm:grid-cols-5">
          <Field label="Balance" value={f.balance} onChange={(v) => setF({ ...f, balance: v })} />
          <Field label="Amort left (yrs)" value={f.amort} onChange={(v) => setF({ ...f, amort: v })} />
          <Field label="Term (yrs)" value={f.term} onChange={(v) => setF({ ...f, term: v })} />
          <Field label="Offer rate (%)" value={f.offer} onChange={(v) => setF({ ...f, offer: v })} />
          <Field label="Switch rate (%)" value={f.market} onChange={(v) => setF({ ...f, market: v })} />
        </div>
        <Button className="w-fit" onClick={go} disabled={pending}>Compare</Button>
        {res && (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              <Stat label="Payment at offer" value={money2.format(res.payment_offer)} />
              <Stat label="Payment if you switch" value={money2.format(res.payment_market)} />
              <Stat label="Monthly saving" value={money2.format(res.monthly_savings)} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Stat
                label={`Interest saved over ${res.term_years}yr term`}
                value={money.format(res.interest_saved_over_term)}
              />
              <Stat label="Balance at term end (offer)" value={money.format(res.balance_end_offer)} />
            </div>
            {res.notes.map((n, i) => <p key={i} className="text-muted-foreground text-xs">{n}</p>)}
          </>
        )}
      </CardContent>
    </Card>
  );
}

function RentVsBuyTool({
  run,
}: {
  run: (i: {
    monthly_rent: number; home_price: number; down_payment: number;
    horizon_years: number; mortgage_rate?: number; appreciation?: number;
    investment_return?: number; rent_growth?: number; property_tax_monthly?: number;
    maintenance_monthly?: number; condo_fees_monthly?: number; closing_costs?: number;
    selling_cost_pct?: number;
  }) => Promise<RentVsBuyResult | null>;
}) {
  const [pending, start] = useTransition();
  const [f, setF] = useState({
    rent: "2500", price: "600000", down: "120000", horizon: "10", rate: "5.0",
    appr: "3.0", inv: "5.0", growth: "3.0", tax: "400", maint: "200", condo: "0",
    closing: "15000", sellpct: "5",
  });
  const [res, setRes] = useState<RentVsBuyResult | null>(null);

  function go() {
    start(async () => {
      const r = await run({
        monthly_rent: Number(f.rent),
        home_price: Number(f.price),
        down_payment: Number(f.down),
        horizon_years: Number(f.horizon),
        mortgage_rate: Number(f.rate) / 100,
        appreciation: Number(f.appr) / 100,
        investment_return: Number(f.inv) / 100,
        rent_growth: Number(f.growth) / 100,
        property_tax_monthly: Number(f.tax) || 0,
        maintenance_monthly: Number(f.maint) || 0,
        condo_fees_monthly: Number(f.condo) || 0,
        closing_costs: Number(f.closing) || 0,
        selling_cost_pct: (Number(f.sellpct) || 0) / 100,
      });
      if (r) setRes(r);
      else toast.error("Check your inputs.");
    });
  }

  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <p className="text-muted-foreground text-sm">
          Net-worth comparison over your horizon. Both paths spend the same each month; the
          cheaper one invests the difference (the renter also invests the down payment + closing).
          Very sensitive to the appreciation / return assumptions.
        </p>
        <div className="grid gap-3 sm:grid-cols-4">
          <Field label="Monthly rent" value={f.rent} onChange={(v) => setF({ ...f, rent: v })} />
          <Field label="Home price" value={f.price} onChange={(v) => setF({ ...f, price: v })} />
          <Field label="Down payment" value={f.down} onChange={(v) => setF({ ...f, down: v })} />
          <Field label="Horizon (yrs)" value={f.horizon} onChange={(v) => setF({ ...f, horizon: v })} />
          <Field label="Mortgage rate (%)" value={f.rate} onChange={(v) => setF({ ...f, rate: v })} />
          <Field label="Appreciation (%/yr)" value={f.appr} onChange={(v) => setF({ ...f, appr: v })} />
          <Field label="Investment return (%/yr)" value={f.inv} onChange={(v) => setF({ ...f, inv: v })} />
          <Field label="Rent growth (%/yr)" value={f.growth} onChange={(v) => setF({ ...f, growth: v })} />
          <Field label="Property tax ($/mo)" value={f.tax} onChange={(v) => setF({ ...f, tax: v })} />
          <Field label="Maintenance ($/mo)" value={f.maint} onChange={(v) => setF({ ...f, maint: v })} />
          <Field label="Condo fees ($/mo)" value={f.condo} onChange={(v) => setF({ ...f, condo: v })} />
          <Field label="Closing costs" value={f.closing} onChange={(v) => setF({ ...f, closing: v })} hint="LTT, legal, etc. — paid on purchase" />
          <Field label="Selling cost (%)" value={f.sellpct} onChange={(v) => setF({ ...f, sellpct: v })} hint="realtor + legal at the horizon" />
        </div>
        <Button className="w-fit" onClick={go} disabled={pending}>Compare</Button>
        {res && (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              <Stat label={`Buying net worth (${res.horizon_years}yr)`} value={money.format(res.buy_net_worth)} />
              <Stat label="Renting net worth" value={money.format(res.rent_net_worth)} />
              <Stat
                label={res.winner === "buy" ? "Buying ahead by" : "Renting ahead by"}
                value={money.format(Math.abs(res.advantage))}
                sub={res.breakeven_year != null ? `buying pulls ahead in yr ${res.breakeven_year}` : "renting wins over the horizon"}
              />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-muted-foreground border-b text-left text-xs">
                  <tr>
                    <th className="px-3 py-2 font-medium">Year</th>
                    <th className="px-3 py-2 text-right font-medium">Buy net worth</th>
                    <th className="px-3 py-2 text-right font-medium">Rent net worth</th>
                  </tr>
                </thead>
                <tbody>
                  {res.years.map((y) => (
                    <tr key={y.year} className="border-b last:border-0">
                      <td className="px-3 py-1.5">{y.year}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{money.format(y.buy_net)}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{money.format(y.rent_net)}</td>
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

function GstRebateTool({
  run,
}: {
  run: (i: { price: number; province?: string; first_time_buyer?: boolean }) => Promise<GstRebateResult | null>;
}) {
  const [pending, start] = useTransition();
  const [f, setF] = useState({ price: "750000", province: "ON", ftb: false });
  const [res, setRes] = useState<GstRebateResult | null>(null);

  function go() {
    start(async () => {
      const r = await run({
        price: Number(f.price),
        province: f.province,
        first_time_buyer: f.ftb,
      });
      if (r) setRes(r);
      else toast.error("Check your inputs.");
    });
  }

  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <p className="text-muted-foreground text-sm">
          GST/HST New Housing Rebate for a <strong>newly built or substantially renovated</strong>{" "}
          primary residence. Covers the federal 36% rebate, the 2025 first-time-buyer GST rebate
          (up to $50k, to a $1.5M ceiling), and the Ontario / Nova Scotia / Quebec provincial
          rebates. Enter the pre-tax price.
        </p>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Home price (pre-tax)" value={f.price} onChange={(v) => setF({ ...f, price: v })} />
          <div className="flex flex-col gap-1.5">
            <Label>Province</Label>
            <Select value={f.province} onValueChange={(v) => v && setF({ ...f, province: String(v) })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {PROVINCES.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col justify-end pb-1">
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={f.ftb} onCheckedChange={(c) => setF({ ...f, ftb: c === true })} />
              First-time buyer
            </label>
          </div>
        </div>
        <Button className="w-fit" onClick={go} disabled={pending}>Calculate</Button>
        {res && (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              <Stat
                label="Total rebate"
                value={money2.format(res.total_rebate)}
                sub={res.federal_rebate_type === "first_time_buyer" ? "incl. first-time-buyer GST rebate" : undefined}
              />
              <Stat label="Net GST/HST payable" value={money2.format(res.net_tax)} sub={`before rebate ${money.format(res.total_tax_before_rebate)}`} />
              <Stat label="Federal GST (5%)" value={money2.format(res.gst)} />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <tbody>
                  <tr className="border-b">
                    <td className="text-muted-foreground px-3 py-1.5">Federal GST rebate</td>
                    <td className="px-3 py-1.5 text-right tabular-nums">{money2.format(res.federal_rebate)}</td>
                  </tr>
                  {res.provincial_tax_label && (
                    <tr className="border-b">
                      <td className="text-muted-foreground px-3 py-1.5">{res.provincial_tax_label}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{money2.format(res.provincial_tax)}</td>
                    </tr>
                  )}
                  {res.provincial_rebate > 0 && (
                    <tr className="border-b">
                      <td className="text-muted-foreground px-3 py-1.5">Provincial rebate</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{money2.format(res.provincial_rebate)}</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            {res.notes.map((n, i) => <p key={i} className="text-muted-foreground text-xs">{n}</p>)}
          </>
        )}
      </CardContent>
    </Card>
  );
}

function ClosingTool({
  run,
}: {
  run: (i: {
    price: number; down_payment: number; province?: string;
    first_time_buyer?: boolean; toronto?: boolean; amortization_years?: number;
  }) => Promise<ClosingCostsResult | null>;
}) {
  const [pending, start] = useTransition();
  const [f, setF] = useState({ price: "700000", down: "140000", province: "ON", amort: "25", ftb: false, toronto: false });
  const [res, setRes] = useState<ClosingCostsResult | null>(null);

  function go() {
    start(async () => {
      const r = await run({
        price: Number(f.price),
        down_payment: Number(f.down),
        province: f.province,
        first_time_buyer: f.ftb,
        toronto: f.province === "ON" && f.toronto,
        amortization_years: Number(f.amort) || 25,
      });
      if (r) setRes(r);
      else toast.error("Check your inputs.");
    });
  }

  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <p className="text-muted-foreground text-sm">
          Total cash needed to close — down payment, land transfer tax (net of rebate), PST on the
          CMHC premium (if insured), and the usual legal/title/inspection/appraisal fees.
        </p>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Purchase price" value={f.price} onChange={(v) => setF({ ...f, price: v })} />
          <Field label="Down payment" value={f.down} onChange={(v) => setF({ ...f, down: v })} hint="under 20% → insured (CMHC premium applies)" />
          <div className="flex flex-col gap-1.5">
            <Label>Province</Label>
            <Select value={f.province} onValueChange={(v) => v && setF({ ...f, province: String(v) })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {PROVINCES.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>Amortization</Label>
            <Select value={f.amort} onValueChange={(v) => v && setF({ ...f, amort: String(v) })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="25">25 years</SelectItem>
                <SelectItem value="30">30 years (+0.20% insured premium)</SelectItem>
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
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              <Stat label="Cash to close" value={money2.format(res.cash_to_close)} sub={`incl. ${money.format(res.down_payment)} down`} />
              <Stat label="Land transfer tax" value={money2.format(res.land_transfer_tax)} sub={res.ltt_rebate > 0 ? `after ${money.format(res.ltt_rebate)} rebate` : undefined} />
              <Stat
                label="Total closing costs"
                value={money2.format(res.total_closing_costs)}
                sub={res.insured ? `insured · PST on premium ${money.format(res.pst_on_premium)}` : "conventional"}
              />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <tbody>
                  <tr className="border-b">
                    <td className="text-muted-foreground px-3 py-1.5">Land transfer tax (net)</td>
                    <td className="px-3 py-1.5 text-right tabular-nums">{money2.format(res.land_transfer_tax)}</td>
                  </tr>
                  {res.insured && (
                    <>
                      <tr className="border-b">
                        <td className="text-muted-foreground px-3 py-1.5">CMHC premium (financed into the mortgage)</td>
                        <td className="px-3 py-1.5 text-right tabular-nums">{money2.format(res.cmhc_premium)}</td>
                      </tr>
                      <tr className="border-b">
                        <td className="text-muted-foreground px-3 py-1.5">PST on CMHC premium (cash)</td>
                        <td className="px-3 py-1.5 text-right tabular-nums">{money2.format(res.pst_on_premium)}</td>
                      </tr>
                    </>
                  )}
                  {Object.entries(res.closing_items).map(([k, v]) => (
                    <tr key={k} className="border-b last:border-0">
                      <td className="text-muted-foreground px-3 py-1.5 capitalize">{k.replace(/_/g, " ")}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{money2.format(v)}</td>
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

function RentalTool({
  run,
}: {
  run: (i: {
    purchase_price: number; down_payment: number; monthly_rent: number;
    mortgage_rate?: number; amortization_years?: number; vacancy_rate?: number;
    operating_costs_monthly?: number; closing_costs?: number;
  }) => Promise<RentalCashflowResult | null>;
}) {
  const [pending, start] = useTransition();
  const [f, setF] = useState({
    price: "600000", down: "150000", rent: "3000", rate: "5.0", amort: "30",
    vac: "3", opex: "900", closing: "12000",
  });
  const [res, setRes] = useState<RentalCashflowResult | null>(null);

  function go() {
    start(async () => {
      const r = await run({
        purchase_price: Number(f.price),
        down_payment: Number(f.down),
        monthly_rent: Number(f.rent),
        mortgage_rate: Number(f.rate) / 100,
        amortization_years: Number(f.amort),
        vacancy_rate: Number(f.vac) / 100,
        operating_costs_monthly: Number(f.opex) || 0,
        closing_costs: Number(f.closing) || 0,
      });
      if (r) setRes(r);
      else toast.error("Check your inputs.");
    });
  }

  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <p className="text-muted-foreground text-sm">
          Investor view of a rental property — net operating income, cap rate, monthly cash flow
          after the mortgage, and cash-on-cash return. Operating costs = tax + insurance +
          maintenance + management + condo fees.
        </p>
        <div className="grid gap-3 sm:grid-cols-4">
          <Field label="Purchase price" value={f.price} onChange={(v) => setF({ ...f, price: v })} />
          <Field label="Down payment" value={f.down} onChange={(v) => setF({ ...f, down: v })} />
          <Field label="Monthly rent" value={f.rent} onChange={(v) => setF({ ...f, rent: v })} />
          <Field label="Mortgage rate (%)" value={f.rate} onChange={(v) => setF({ ...f, rate: v })} />
          <Field label="Amortization (yrs)" value={f.amort} onChange={(v) => setF({ ...f, amort: v })} />
          <Field label="Vacancy (%)" value={f.vac} onChange={(v) => setF({ ...f, vac: v })} hint="% of rent lost to vacancy" />
          <Field label="Operating costs ($/mo)" value={f.opex} onChange={(v) => setF({ ...f, opex: v })} hint="tax, insurance, maintenance, mgmt, condo" />
          <Field label="Closing costs" value={f.closing} onChange={(v) => setF({ ...f, closing: v })} />
        </div>
        <Button className="w-fit" onClick={go} disabled={pending}>Calculate</Button>
        {res && (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              <Stat
                label="Monthly cash flow"
                value={money2.format(res.monthly_cash_flow)}
                sub={res.monthly_cash_flow >= 0 ? "positive" : "negative"}
              />
              <Stat label="Cap rate" value={`${(res.cap_rate * 100).toFixed(2)}%`} sub={`NOI ${money.format(res.noi)}/yr`} />
              <Stat
                label="Cash-on-cash"
                value={res.cash_on_cash_return != null ? `${(res.cash_on_cash_return * 100).toFixed(2)}%` : "—"}
                sub={`on ${money.format(res.cash_invested)} invested`}
              />
            </div>
            {res.notes.map((n, i) => <p key={i} className="text-muted-foreground text-xs">{n}</p>)}
          </>
        )}
      </CardContent>
    </Card>
  );
}

function BridgeTool({
  run,
}: {
  run: (i: { amount: number; annual_rate: number; days: number; admin_fee?: number }) => Promise<BridgeResult | null>;
}) {
  const [pending, start] = useTransition();
  const [f, setF] = useState({ amount: "300000", rate: "9.0", days: "45", fee: "500" });
  const [res, setRes] = useState<BridgeResult | null>(null);

  function go() {
    start(async () => {
      const r = await run({
        amount: Number(f.amount),
        annual_rate: Number(f.rate) / 100,
        days: Number(f.days),
        admin_fee: Number(f.fee) || 0,
      });
      if (r) setRes(r);
      else toast.error("Check your inputs.");
    });
  }

  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <p className="text-muted-foreground text-sm">
          Cost of short-term bridge financing to cover a buy-before-sell closing gap — simple
          daily interest plus the lender&apos;s admin fee.
        </p>
        <div className="grid gap-3 sm:grid-cols-4">
          <Field label="Bridge amount" value={f.amount} onChange={(v) => setF({ ...f, amount: v })} hint="equity needed before your sale closes" />
          <Field label="Rate (%)" value={f.rate} onChange={(v) => setF({ ...f, rate: v })} />
          <Field label="Days" value={f.days} onChange={(v) => setF({ ...f, days: v })} hint="until your current home sale closes" />
          <Field label="Admin fee" value={f.fee} onChange={(v) => setF({ ...f, fee: v })} />
        </div>
        <Button className="w-fit" onClick={go} disabled={pending}>Calculate</Button>
        {res && (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              <Stat label="Interest" value={money2.format(res.interest)} sub={`${money2.format(res.daily_interest)}/day`} />
              <Stat label="Admin fee" value={money2.format(res.admin_fee)} />
              <Stat label="Total cost" value={money2.format(res.total_cost)} sub={`${res.days} days`} />
            </div>
            {res.notes.map((n, i) => <p key={i} className="text-muted-foreground text-xs">{n}</p>)}
          </>
        )}
      </CardContent>
    </Card>
  );
}

function DscrTool({
  run,
  initialMinDscr = "1.20",
}: {
  run: (i: {
    noi: number; annual_rate: number; amortization_years: number;
    loan_amount?: number | null; min_dscr: number;
  }) => Promise<DscrResult | null>;
  initialMinDscr?: string;
}) {
  const [pending, start] = useTransition();
  const [f, setF] = useState({ noi: "120000", rate: "6.0", amort: "25", mindscr: initialMinDscr, loan: "" });
  const [res, setRes] = useState<DscrResult | null>(null);

  function go() {
    start(async () => {
      const r = await run({
        noi: Number(f.noi),
        annual_rate: Number(f.rate) / 100,
        amortization_years: Number(f.amort),
        min_dscr: Number(f.mindscr),
        loan_amount: f.loan.trim() ? Number(f.loan) : null,
      });
      if (r) setRes(r);
      else toast.error("Check your inputs.");
    });
  }

  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <p className="text-muted-foreground text-sm">
          Commercial / multi-residential sizing on debt-service coverage (NOI ÷ debt service).
          Conventional lenders want ~1.20–1.30; CMHC-insured multi-family ~1.10.
        </p>
        <div className="grid gap-3 sm:grid-cols-5">
          <Field label="Annual NOI (CAD)" value={f.noi} onChange={(v) => setF({ ...f, noi: v })} hint="rent − vacancy − operating costs (before the mortgage)" />
          <Field label="Rate (%)" value={f.rate} onChange={(v) => setF({ ...f, rate: v })} />
          <Field label="Amort (yrs)" value={f.amort} onChange={(v) => setF({ ...f, amort: v })} />
          <Field label="Min DSCR" value={f.mindscr} onChange={(v) => setF({ ...f, mindscr: v })} hint="lender's required coverage" />
          <Field label="Loan to test (opt.)" value={f.loan} onChange={(v) => setF({ ...f, loan: v })} hint="check one loan's DSCR" />
        </div>
        <Button className="w-fit" onClick={go} disabled={pending}>Calculate</Button>
        {res && (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              <Stat label={`Max loan @ DSCR ${res.min_dscr.toFixed(2)}`} value={money.format(res.max_loan)} />
              <Stat label="Payment at max" value={money2.format(res.monthly_payment_at_max)} sub="per month" />
              {res.dscr != null && (
                <Stat
                  label="DSCR of your loan"
                  value={res.dscr.toFixed(2)}
                  sub={res.passes ? "meets minimum" : "below minimum"}
                />
              )}
            </div>
            {res.notes.map((n, i) => <p key={i} className="text-muted-foreground text-xs">{n}</p>)}
          </>
        )}
      </CardContent>
    </Card>
  );
}

function LtvTool({
  run,
  initialMaxLtv = "65",
}: {
  run: (i: { property_value: number; max_ltv: number; existing_debt?: number }) => Promise<LtvResult | null>;
  initialMaxLtv?: string;
}) {
  const [pending, start] = useTransition();
  const [f, setF] = useState({ value: "1000000", ltv: initialMaxLtv, debt: "400000" });
  const [res, setRes] = useState<LtvResult | null>(null);

  function go() {
    start(async () => {
      const r = await run({
        property_value: Number(f.value),
        max_ltv: Number(f.ltv) / 100,
        existing_debt: Number(f.debt) || 0,
      });
      if (r) setRes(r);
      else toast.error("Check your inputs.");
    });
  }

  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <p className="text-muted-foreground text-sm">
          Equity-driven sizing for products qualified on value, not income — private/alternative,
          bridge, land, HELOC (max 65%), reverse (~55%).
        </p>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Property value (CAD)" value={f.value} onChange={(v) => setF({ ...f, value: v })} />
          <Field label="Max LTV (%)" value={f.ltv} onChange={(v) => setF({ ...f, ltv: v })} />
          <Field label="Existing debt (CAD)" value={f.debt} onChange={(v) => setF({ ...f, debt: v })} />
        </div>
        <Button className="w-fit" onClick={go} disabled={pending}>Calculate</Button>
        {res && (
          <div className="grid gap-3 sm:grid-cols-3">
            <Stat label={`Max loan @ ${Math.round(res.max_ltv * 100)}% LTV`} value={money.format(res.gross_max_loan)} />
            <Stat label="Existing debt" value={money.format(res.existing_debt)} />
            <Stat label="Available to borrow" value={money.format(res.available)} />
          </div>
        )}
      </CardContent>
    </Card>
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
            hint="lender's rate for a term matching your time left (for IRD)"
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
  label, value, onChange, disabled, hint,
}: {
  label: string; value: string; onChange: (v: string) => void; disabled?: boolean; hint?: string;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label>{label}</Label>
      <Input inputMode="decimal" value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} />
      {hint && <span className="text-muted-foreground text-xs">{hint}</span>}
    </div>
  );
}
