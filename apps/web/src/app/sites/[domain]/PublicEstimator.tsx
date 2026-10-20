"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Calculator, ArrowRight, CheckCircle2 } from "lucide-react";
import type { QualificationInput, QualificationResult } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PhoneInput } from "@/components/phone-input";
import { FieldError } from "@/components/field-error";
import { isValidEmail, isValidPhoneCA } from "@/lib/format";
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

type Lead = {
  name: string;
  email?: string;
  phone?: string;
  message?: string;
  co_name?: string;
  co_email?: string;
  co_phone?: string;
};

const FIELDS: { key: keyof Form; label: string; suffix: string }[] = [
  { key: "income", label: "Annual household income", suffix: "$/yr" },
  { key: "down", label: "Down payment saved", suffix: "$" },
  { key: "debts", label: "Other monthly debts", suffix: "$/mo" },
  { key: "housing", label: "Est. property tax + heating", suffix: "$/mo" },
];

type Form = { income: string; down: string; debts: string; housing: string };
const DEFAULTS: Form = { income: "110000", down: "60000", debts: "400", housing: "450" };

export default function PublicEstimator({
  orgName,
  estimate,
  capture,
}: {
  orgName: string;
  estimate: (input: QualificationInput) => Promise<QualificationResult | null>;
  capture: (lead: Lead) => Promise<boolean>;
}) {
  const [form, setForm] = useState<Form>(DEFAULTS);
  const [province, setProvince] = useState("ON");
  const [firstTime, setFirstTime] = useState(false);
  const [toronto, setToronto] = useState(false);
  const [result, setResult] = useState<QualificationResult | null>(null);
  const [lead, setLead] = useState({ name: "", email: "", phone: "" });
  const [leadErrors, setLeadErrors] = useState<{ name?: string; email?: string; phone?: string }>({});
  const [withCo, setWithCo] = useState(false);
  const [co, setCo] = useState({ name: "", email: "", phone: "" });
  const [sent, setSent] = useState(false);

  function setLeadField(k: "name" | "email" | "phone", v: string) {
    setLead((l) => ({ ...l, [k]: v }));
    setLeadErrors((e) => ({ ...e, [k]: undefined }));
  }
  const [pending, start] = useTransition();

  const num = (v: string) => (v.trim() === "" ? 0 : Number(v));

  function calculate() {
    if (num(form.income) <= 0) {
      toast.error("Enter your annual income.");
      return;
    }
    start(async () => {
      const res = await estimate({
        annual_income: num(form.income),
        down_payment: num(form.down),
        monthly_debts: num(form.debts),
        property_taxes_monthly: num(form.housing),
        heating_monthly: 0,
        condo_fees_monthly: 0,
        contract_rate: 0.05,
        amortization_years: 25,
        credit_score: null,
        province,
        first_time_buyer: firstTime,
        toronto: province === "ON" ? toronto : false,
      });
      if (res) setResult(res);
      else toast.error("Could not calculate. Please try again.");
    });
  }

  function submitLead() {
    const e: { name?: string; email?: string; phone?: string } = {};
    if (!lead.name.trim()) e.name = "Please enter your name.";
    if (!lead.email.trim() && !lead.phone.trim())
      e.email = "Add an email or a phone number so we can reach you.";
    else if (lead.email.trim() && !isValidEmail(lead.email))
      e.email = "Enter a valid email address.";
    if (lead.phone.trim() && !isValidPhoneCA(lead.phone))
      e.phone = "Enter a valid 10-digit phone number.";
    setLeadErrors(e);
    if (Object.keys(e).length > 0) return;
    const summary = result
      ? `Estimator: income ${money.format(num(form.income))}, down ${money.format(
          num(form.down),
        )} → up to ~${money.format(result.purchase_price ?? result.max_mortgage)} ` +
        `(${result.insured ? "insured" : "conventional"}). Requesting a personalized quote.`
      : "Requesting a personalized quote.";
    const coName = withCo ? co.name.trim() : "";
    start(async () => {
      const ok = await capture({
        name: lead.name.trim(),
        email: lead.email.trim() || undefined,
        phone: lead.phone.trim() || undefined,
        message: summary,
        co_name: coName || undefined,
        co_email: coName ? co.email.trim() || undefined : undefined,
        co_phone: coName ? co.phone.trim() || undefined : undefined,
      });
      if (ok) setSent(true);
      else toast.error("Could not send. Please try again.");
    });
  }

  return (
    <Card className="border-primary/30">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Calculator className="text-primary h-5 w-5" />
          How much can you afford?
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <div className="grid gap-4 sm:grid-cols-2">
          {FIELDS.map((f) => (
            <div key={f.key} className="flex flex-col gap-1.5">
              <Label htmlFor={f.key}>
                {f.label} <span className="text-muted-foreground">({f.suffix})</span>
              </Label>
              <Input
                id={f.key}
                inputMode="decimal"
                value={form[f.key]}
                onChange={(e) => setForm((s) => ({ ...s, [f.key]: e.target.value }))}
              />
            </div>
          ))}
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:gap-6">
          <div className="flex flex-col gap-1.5">
            <Label>Province</Label>
            <Select value={province} onValueChange={(v) => v && setProvince(String(v))}>
              <SelectTrigger className="w-full sm:w-48">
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
          {province === "ON" && (
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={toronto} onCheckedChange={(c) => setToronto(c === true)} />
              In Toronto
            </label>
          )}
        </div>

        <Button onClick={calculate} disabled={pending} size="lg" className="w-full sm:w-auto">
          <Calculator className="h-4 w-4" />
          {pending && !result ? "Calculating…" : "Estimate my budget"}
        </Button>

        {result && (
          <div className="border-primary/20 bg-primary/5 flex flex-col gap-3 rounded-xl border p-4">
            <div>
              <p className="text-muted-foreground text-sm">You could afford a home up to</p>
              <p className="text-primary text-3xl font-bold">
                {money.format(result.purchase_price ?? result.max_mortgage)}
              </p>
              <p className="text-muted-foreground text-xs">
                Estimate only — stress-tested at {(result.qualifying_rate * 100).toFixed(2)}%.
                A verified quote from {orgName} may differ.
              </p>
            </div>

            {result.cash_to_close != null && (
              <div className="border-primary/20 flex items-center justify-between border-t pt-3 text-sm">
                <span className="text-muted-foreground">
                  Est. cash to close
                  <span className="block text-xs">down + land transfer tax + closing costs</span>
                </span>
                <span className="font-semibold">{money.format(result.cash_to_close)}</span>
              </div>
            )}

            {sent ? (
              <div className="flex items-center gap-2 rounded-lg bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="h-4 w-4" />
                Thanks! {orgName} will reach out with a personalized quote.
              </div>
            ) : (
              <div className="border-primary/20 flex flex-col gap-2 border-t pt-3">
                <p className="text-sm font-medium">Get a personalized quote</p>
                <div className="grid gap-2 sm:grid-cols-3">
                  <div className="flex flex-col gap-1.5">
                    <Input
                      aria-label="Your name"
                      placeholder="Your name"
                      value={lead.name}
                      onChange={(e) => setLeadField("name", e.target.value)}
                      aria-invalid={!!leadErrors.name}
                      aria-describedby={leadErrors.name ? "est-name-err" : undefined}
                    />
                    <FieldError id="est-name-err" message={leadErrors.name} />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Input
                      aria-label="Email"
                      type="email"
                      placeholder="Email"
                      value={lead.email}
                      onChange={(e) => setLeadField("email", e.target.value)}
                      aria-invalid={!!leadErrors.email}
                      aria-describedby={leadErrors.email ? "est-email-err" : undefined}
                    />
                    <FieldError id="est-email-err" message={leadErrors.email} />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <PhoneInput
                      aria-label="Phone"
                      placeholder="Phone"
                      value={lead.phone}
                      onChange={(v) => setLeadField("phone", v)}
                      aria-invalid={!!leadErrors.phone}
                      aria-describedby={leadErrors.phone ? "est-phone-err" : undefined}
                    />
                    <FieldError id="est-phone-err" message={leadErrors.phone} />
                  </div>
                </div>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="accent-primary h-4 w-4"
                    checked={withCo}
                    onChange={(e) => setWithCo(e.target.checked)}
                  />
                  I&apos;m applying with someone (co-applicant)
                </label>
                {withCo && (
                  <div className="grid gap-2 sm:grid-cols-3">
                    <Input aria-label="Co-applicant name" placeholder="Co-applicant name" value={co.name} onChange={(e) => setCo({ ...co, name: e.target.value })} />
                    <Input aria-label="Co-applicant email" type="email" placeholder="Co-applicant email" value={co.email} onChange={(e) => setCo({ ...co, email: e.target.value })} />
                    <PhoneInput aria-label="Co-applicant phone" placeholder="Co-applicant phone" value={co.phone} onChange={(v) => setCo({ ...co, phone: v })} />
                  </div>
                )}
                <Button onClick={submitLead} disabled={pending} className="w-full sm:w-fit">
                  Request my quote <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
