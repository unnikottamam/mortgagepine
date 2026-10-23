"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { DealCreateInput, MortgageSegment } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FieldError } from "@/components/field-error";
import { DatePicker } from "@/components/date-picker";
import ContactPicker, { type NewContactInput, type PickerContact } from "@/components/contact-picker";
import LenderPicker from "@/components/lender-picker";
import OptionPicker from "@/components/option-picker";
import {
  Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { SearchableSelect } from "@/components/ui/searchable-select";

// Stages an agent can start a deal in (active lifecycle; LOST/POST_CLOSE excluded).
const STAGES: { v: string; l: string }[] = [
  { v: "INQUIRY", l: "Inquiry" },
  { v: "PRE_QUAL", l: "Pre-Qual" },
  { v: "PRE_APPROVAL", l: "Pre-Approval" },
  { v: "APPLICATION", l: "Application" },
  { v: "PROCESSING", l: "Processing" },
  { v: "UNDERWRITING", l: "Underwriting" },
  { v: "CONDITIONAL_APPROVAL", l: "Conditional" },
  { v: "CLEAR_TO_CLOSE", l: "Clear to Close" },
  { v: "FUNDED", l: "Funded" },
];

type Errors = { contact_id?: string; loan_amount?: string; interest_rate?: string; commission_rate?: string };

export function NewDealForm({
  create,
  onDone,
  contacts,
  contactId,
  createContact,
  segments = [],
  lenders = [],
  products = [],
}: {
  create: (data: DealCreateInput) => Promise<boolean>;
  onDone: () => void;
  // Provide `contacts` to show a picker (pipeline), or `contactId` for a fixed
  // contact (the contact page).
  contacts?: { id: string; name: string }[];
  contactId?: string;
  // When provided alongside `contacts`, the picker can also create a new contact.
  createContact?: (data: NewContactInput) => Promise<PickerContact | null>;
  // Mortgage-segment catalog (residential/commercial/farm/…); enables the picker.
  segments?: MortgageSegment[];
  // The brokerage's lender list (Settings → Brokerage); drives the lender picker.
  lenders?: string[];
  // The brokerage's deal-product list; drives the product picker.
  products?: string[];
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [form, setForm] = useState({
    contact_id: contactId ?? "",
    stage: "INQUIRY",
    segment: "",
    product: "",
    loan_amount: "",
    interest_rate: "",
    lender: "",
    closing_date: "",
  });
  const selectedSegment = segments.find((s) => s.code === form.segment);
  const [override, setOverride] = useState(false);
  const [commission, setCommission] = useState("");
  const [errors, setErrors] = useState<Errors>({});

  function set<K extends keyof typeof form>(k: K, v: string) {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  }

  function submit() {
    const e: Errors = {};
    if (!form.contact_id) e.contact_id = "Pick a contact.";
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

    const data: DealCreateInput = {
      contact_id: form.contact_id,
      stage: form.stage,
      segment: form.segment || null,
      product: form.product.trim() || null,
      loan_amount: loan,
      interest_rate: rate != null ? rate / 100 : null,
      lender: form.lender.trim() || null,
      closing_date: form.closing_date ? `${form.closing_date}T00:00:00Z` : null,
      commission_rate: override && comm != null ? comm / 100 : null,
    };
    start(async () => {
      const ok = await create(data);
      if (ok) {
        toast.success("Deal created");
        onDone();
        router.refresh();
      } else {
        toast.error("Could not create the deal.");
      }
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        {contacts && (
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <Label>Contact</Label>
            {createContact ? (
              <ContactPicker
                contacts={contacts}
                value={form.contact_id}
                onChange={(id) => set("contact_id", id)}
                createContact={createContact}
                invalid={!!errors.contact_id}
                errorId={errors.contact_id ? "new-deal-contact-err" : undefined}
              />
            ) : (
              <SearchableSelect
                options={contacts.map((c) => ({ value: c.id, label: c.name }))}
                value={form.contact_id}
                onValueChange={(v) => set("contact_id", v)}
                placeholder="Pick a contact"
                searchPlaceholder="Search contacts…"
                invalid={!!errors.contact_id}
                describedById={errors.contact_id ? "new-deal-contact-err" : undefined}
              />
            )}
            <FieldError id="new-deal-contact-err" message={errors.contact_id} />
          </div>
        )}
        {segments.length > 0 && (
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <Label>Mortgage type</Label>
            <Select value={form.segment} onValueChange={(v) => v && set("segment", String(v))}>
              <SelectTrigger><SelectValue placeholder="Select a segment (optional)" /></SelectTrigger>
              <SelectContent>
                {Object.entries(
                  segments.reduce<Record<string, typeof segments>>((acc, s) => {
                    (acc[s.category] ??= []).push(s);
                    return acc;
                  }, {}),
                ).map(([cat, items]) => (
                  <SelectGroup key={cat}>
                    <SelectLabel className="capitalize">{cat.replace(/_/g, " ")}</SelectLabel>
                    {items.map((s) => (
                      <SelectItem key={s.code} value={s.code}>{s.label}</SelectItem>
                    ))}
                  </SelectGroup>
                ))}
              </SelectContent>
            </Select>
            {selectedSegment && (
              <div className="bg-muted/40 mt-1 flex flex-col gap-1 rounded-md border p-2.5 text-xs">
                <p className="text-muted-foreground">{selectedSegment.description}</p>
                <div className="text-muted-foreground flex flex-wrap gap-x-3 gap-y-0.5">
                  <span>Down: <strong className="text-foreground">{selectedSegment.min_down_label}</strong></span>
                  {selectedSegment.max_ltv != null && (
                    <span>Max LTV: <strong className="text-foreground">{Math.round(selectedSegment.max_ltv * 100)}%</strong></span>
                  )}
                  {selectedSegment.max_amortization_years != null && (
                    <span>Max amort: <strong className="text-foreground">{selectedSegment.max_amortization_years}yr</strong></span>
                  )}
                  <span>Qualifies on: <strong className="text-foreground">{selectedSegment.qualifying_method}</strong></span>
                  <span>Insurable: <strong className="text-foreground">{selectedSegment.insurable ? "yes" : "no"}</strong></span>
                </div>
                {selectedSegment.highlights.length > 0 && (
                  <ul className="text-muted-foreground mt-0.5 list-disc pl-4">
                    {selectedSegment.highlights.map((h, i) => <li key={i}>{h}</li>)}
                  </ul>
                )}
              </div>
            )}
          </div>
        )}
        <div className="flex flex-col gap-1.5">
          <Label>Stage</Label>
          <Select value={form.stage} onValueChange={(v) => v && set("stage", String(v))}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              {STAGES.map((s) => <SelectItem key={s.v} value={s.v}>{s.l}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="nd-loan">Loan amount (CAD)</Label>
          <Input
            id="nd-loan"
            inputMode="decimal"
            placeholder="420000"
            value={form.loan_amount}
            onChange={(e) => set("loan_amount", e.target.value)}
            aria-invalid={!!errors.loan_amount}
            aria-describedby={errors.loan_amount ? "nd-loan-err" : undefined}
          />
          <FieldError id="nd-loan-err" message={errors.loan_amount} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="nd-product">Product</Label>
          <OptionPicker
            id="nd-product"
            options={products}
            value={form.product}
            onChange={(v) => set("product", v)}
            placeholder="Select a product"
            searchPlaceholder="Search products…"
            otherInputPlaceholder="Product (e.g. 5yr fixed · 25yr amort)"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="nd-rate">Interest rate (%)</Label>
          <Input
            id="nd-rate"
            inputMode="decimal"
            placeholder="4.99"
            value={form.interest_rate}
            onChange={(e) => set("interest_rate", e.target.value)}
            aria-invalid={!!errors.interest_rate}
            aria-describedby={errors.interest_rate ? "nd-rate-err" : undefined}
          />
          <FieldError id="nd-rate-err" message={errors.interest_rate} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="nd-lender">Lender</Label>
          <LenderPicker
            id="nd-lender"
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
          <Label htmlFor="nd-commission">Commission rate (%)</Label>
          <label className="flex items-center gap-2 text-xs">
            <Checkbox
              checked={override}
              onCheckedChange={(c) => {
                setOverride(c === true);
                setErrors((x) => ({ ...x, commission_rate: undefined }));
              }}
            />
            Override org default
          </label>
          <Input
            id="nd-commission"
            inputMode="decimal"
            placeholder="1.00"
            value={commission}
            disabled={!override}
            onChange={(e) => {
              setCommission(e.target.value);
              setErrors((x) => ({ ...x, commission_rate: undefined }));
            }}
            aria-invalid={!!errors.commission_rate}
            aria-describedby={errors.commission_rate ? "nd-commission-err" : undefined}
          />
          <FieldError id="nd-commission-err" message={errors.commission_rate} />
        </div>
      </div>
      <div className="flex gap-2">
        <Button size="sm" onClick={submit} disabled={pending}>
          Create deal
        </Button>
        <Button size="sm" variant="ghost" onClick={onDone} disabled={pending}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
