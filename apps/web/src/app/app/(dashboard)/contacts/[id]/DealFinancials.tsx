"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Pencil, TrendingUp, Users } from "lucide-react";
import type { Deal, DealDetailsUpdate } from "@/lib/api";
import { dealStageLabel } from "@/lib/labels";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import LenderPicker from "@/components/lender-picker";
import OptionPicker from "@/components/option-picker";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FieldError } from "@/components/field-error";
import { DatePicker } from "@/components/date-picker";

const money = new Intl.NumberFormat("en-CA", {
  style: "currency",
  currency: "CAD",
  maximumFractionDigits: 0,
});

// Rate fractions (0.0125) are shown as percents (1.25) and parsed back.
const pct = (frac: number) => `${(frac * 100).toFixed(2).replace(/\.?0+$/, "")}%`;

type Errors = { loan_amount?: string; interest_rate?: string; commission_rate?: string };

export default function DealFinancials({
  deal,
  save,
  lenders = [],
  products = [],
}: {
  deal: Deal;
  save: (dealId: string, data: DealDetailsUpdate) => Promise<boolean>;
  lenders?: string[];
  products?: string[];
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [pending, start] = useTransition();
  const [form, setForm] = useState({
    loan_amount: deal.loan_amount != null ? String(deal.loan_amount) : "",
    interest_rate: deal.interest_rate != null ? String(deal.interest_rate * 100) : "",
    product: deal.product ?? "",
    lender: deal.lender ?? "",
    closing_date: deal.closing_date ? deal.closing_date.slice(0, 10) : "",
    renewal_date: deal.renewal_date ? deal.renewal_date.slice(0, 10) : "",
  });
  const [override, setOverride] = useState(deal.commission_rate_override != null);
  const [commission, setCommission] = useState(
    deal.commission_rate_override != null ? String(deal.commission_rate_override * 100) : "",
  );
  const [errors, setErrors] = useState<Errors>({});

  function set<K extends keyof typeof form>(k: K, v: string) {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  }

  function onSave() {
    const e: Errors = {};
    const loan = form.loan_amount.trim() ? Number(form.loan_amount) : null;
    if (loan != null && (Number.isNaN(loan) || loan < 0)) e.loan_amount = "Enter a valid amount.";
    const rate = form.interest_rate.trim() ? Number(form.interest_rate) : null;
    if (rate != null && (Number.isNaN(rate) || rate < 0 || rate > 100))
      e.interest_rate = "Enter a rate between 0 and 100.";
    let comm: number | null = null;
    if (override) {
      comm = Number(commission);
      if (!commission.trim() || Number.isNaN(comm) || comm < 0 || comm > 100)
        e.commission_rate = "Enter a rate between 0 and 100.";
    }
    setErrors(e);
    if (Object.keys(e).length > 0) return;

    const data: DealDetailsUpdate = {
      loan_amount: loan,
      interest_rate: rate != null ? rate / 100 : null,
      product: form.product.trim() || null,
      lender: form.lender.trim() || null,
      closing_date: form.closing_date ? `${form.closing_date}T00:00:00Z` : null,
      renewal_date: form.renewal_date || null,
      commission_rate: override && comm != null ? comm / 100 : null,
    };
    start(async () => {
      const ok = await save(deal.id, data);
      if (ok) {
        toast.success("Deal updated");
        setEditing(false);
        router.refresh();
      } else {
        toast.error("Could not save the deal.");
      }
    });
  }

  return (
    <>
      <div className="flex items-start justify-between gap-2 rounded-lg border px-3 py-2.5 text-sm">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">{dealStageLabel(deal.stage)}</Badge>
            {deal.product && <span className="text-muted-foreground">{deal.product}</span>}
            {deal.lender && <span className="text-muted-foreground">· {deal.lender}</span>}
          </div>
          {deal.applicant_names.length > 1 && (
            <div className="text-muted-foreground flex items-center gap-1 text-xs">
              <Users className="h-3 w-3 shrink-0" />
              {deal.applicant_names.join(" & ")}
            </div>
          )}
          <div className="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs">
            {deal.loan_amount != null && (
              <span className="text-foreground font-medium">{money.format(deal.loan_amount)}</span>
            )}
            {deal.interest_rate != null && <span>{pct(deal.interest_rate)} rate</span>}
            {deal.expected_commission != null && (
              <span className="inline-flex items-center gap-1">
                <TrendingUp className="h-3 w-3" />
                {money.format(deal.expected_commission)} commission
                <span className="opacity-70">
                  ({pct(deal.commission_rate)}
                  {deal.commission_rate_override == null ? " · org default" : ""})
                </span>
              </span>
            )}
          </div>
        </div>
        <Button variant="ghost" size="icon-sm" aria-label="Edit deal" onClick={() => setEditing(true)}>
          <Pencil className="h-4 w-4" />
        </Button>
      </div>

      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit deal</DialogTitle>
            <DialogDescription>{dealStageLabel(deal.stage)} deal details.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${deal.id}-loan`}>Loan amount (CAD)</Label>
          <Input
            id={`${deal.id}-loan`}
            inputMode="decimal"
            placeholder="420000"
            value={form.loan_amount}
            onChange={(e) => set("loan_amount", e.target.value)}
            aria-invalid={!!errors.loan_amount}
            aria-describedby={errors.loan_amount ? `${deal.id}-loan-err` : undefined}
          />
          <FieldError id={`${deal.id}-loan-err`} message={errors.loan_amount} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${deal.id}-rate`}>Interest rate (%)</Label>
          <Input
            id={`${deal.id}-rate`}
            inputMode="decimal"
            placeholder="4.99"
            value={form.interest_rate}
            onChange={(e) => set("interest_rate", e.target.value)}
            aria-invalid={!!errors.interest_rate}
            aria-describedby={errors.interest_rate ? `${deal.id}-rate-err` : undefined}
          />
          <FieldError id={`${deal.id}-rate-err`} message={errors.interest_rate} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${deal.id}-product`}>Product</Label>
          <OptionPicker
            id={`${deal.id}-product`}
            options={products}
            value={form.product}
            onChange={(v) => set("product", v)}
            placeholder="Select a product"
            searchPlaceholder="Search products…"
            otherInputPlaceholder="Product (e.g. 5yr fixed · 25yr amort)"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${deal.id}-lender`}>Lender</Label>
          <LenderPicker
            id={`${deal.id}-lender`}
            lenders={lenders}
            value={form.lender}
            onChange={(v) => set("lender", v)}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>Closing date</Label>
          <DatePicker
            className="w-full"
            value={form.closing_date}
            onChange={(v) => set("closing_date", v)}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>Renewal date</Label>
          <DatePicker
            className="w-full"
            value={form.renewal_date}
            onChange={(v) => set("renewal_date", v)}
          />
          <span className="text-muted-foreground text-xs">
            When the term matures. We&apos;ll nudge the client to review their rate ~120 days before.
          </span>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${deal.id}-commission`}>Commission rate (%)</Label>
          <label className="flex items-center gap-2 text-xs">
            <Checkbox
              checked={override}
              onCheckedChange={(c) => {
                setOverride(c === true);
                setErrors((x) => ({ ...x, commission_rate: undefined }));
              }}
            />
            Override org default ({pct(deal.commission_rate)})
          </label>
          <Input
            id={`${deal.id}-commission`}
            inputMode="decimal"
            placeholder="1.00"
            value={commission}
            disabled={!override}
            onChange={(e) => {
              setCommission(e.target.value);
              setErrors((x) => ({ ...x, commission_rate: undefined }));
            }}
            aria-invalid={!!errors.commission_rate}
            aria-describedby={errors.commission_rate ? `${deal.id}-commission-err` : undefined}
          />
          <FieldError id={`${deal.id}-commission-err`} message={errors.commission_rate} />
          </div>
          </div>
          <DialogFooter>
            <Button size="sm" variant="ghost" onClick={() => setEditing(false)} disabled={pending}>
              Cancel
            </Button>
            <Button size="sm" onClick={onSave} disabled={pending}>
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
