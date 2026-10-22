"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Calculator, ArrowRight, CheckCircle2 } from "lucide-react";
import type { GstRebateResult, LandTransferResult, PaymentResult } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { PhoneInput } from "@/components/phone-input";
import { FieldError } from "@/components/field-error";
import { isValidEmail, isValidPhoneCA } from "@/lib/format";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";

const PROVINCES = [
  ["ON", "Ontario"], ["BC", "British Columbia"], ["AB", "Alberta"], ["QC", "Quebec"],
  ["MB", "Manitoba"], ["SK", "Saskatchewan"], ["NB", "New Brunswick"], ["NS", "Nova Scotia"],
  ["PE", "Prince Edward Island"], ["NL", "Newfoundland & Labrador"], ["OTHER", "Other"],
] as const;

const money = new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD", maximumFractionDigits: 0 });
const money2 = new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD", maximumFractionDigits: 2 });

const TOOLS = [
  { key: "payment", label: "Monthly payment" },
  { key: "ltt", label: "Land transfer tax" },
  { key: "gst", label: "First-time buyer GST rebate" },
] as const;

type Lead = { name: string; email?: string; phone?: string; message?: string };

export default function PublicCalculators({
  orgName,
  payment,
  landTransfer,
  gstRebate,
  capture,
}: {
  orgName: string;
  payment: (i: { principal: number; annual_rate: number; amortization_years: number; frequency: string }) => Promise<PaymentResult | null>;
  landTransfer: (i: { price: number; province?: string; first_time_buyer?: boolean; toronto?: boolean }) => Promise<LandTransferResult | null>;
  gstRebate: (i: { price: number; province?: string; first_time_buyer?: boolean }) => Promise<GstRebateResult | null>;
  capture: (lead: Lead) => Promise<boolean>;
}) {
  const [tool, setTool] = useState<string>("payment");
  const [pending, start] = useTransition();
  // Shared-ish inputs across the simple consumer tools.
  const [f, setF] = useState({
    amount: "500000", rate: "4.99", amort: "25",
    price: "700000", province: "ON", ftb: false, toronto: false,
  });
  const [headline, setHeadline] = useState<{ label: string; value: string; note?: string } | null>(null);
  const [summary, setSummary] = useState("");

  const [lead, setLead] = useState({ name: "", email: "", phone: "" });
  const [errs, setErrs] = useState<{ name?: string; email?: string; phone?: string }>({});
  const [sent, setSent] = useState(false);

  function set<K extends keyof typeof f>(k: K, v: (typeof f)[K]) {
    setF((s) => ({ ...s, [k]: v }));
  }
  function pickTool(k: string) {
    setTool(k);
    setHeadline(null);
    setSent(false);
  }

  function calculate() {
    start(async () => {
      if (tool === "payment") {
        const r = await payment({
          principal: Number(f.amount), annual_rate: Number(f.rate) / 100,
          amortization_years: Number(f.amort), frequency: "monthly",
        });
        if (!r) { toast.error("Check your inputs."); return; }
        setHeadline({ label: "Your estimated monthly payment", value: money2.format(r.payment),
          note: `${money.format(r.total_interest)} total interest over ${f.amort} years` });
        setSummary(`Payment calc: ${money.format(Number(f.amount))} @ ${f.rate}% / ${f.amort}yr → ${money2.format(r.payment)}/mo.`);
      } else if (tool === "ltt") {
        const r = await landTransfer({
          price: Number(f.price), province: f.province,
          first_time_buyer: f.ftb, toronto: f.province === "ON" && f.toronto,
        });
        if (!r) { toast.error("Check your inputs."); return; }
        setHeadline({ label: "Estimated land transfer tax", value: money2.format(r.net_ltt),
          note: r.rebate > 0 ? `after a ${money.format(r.rebate)} first-time-buyer rebate` : undefined });
        setSummary(`Land transfer tax: ${money.format(Number(f.price))} in ${f.province}${f.ftb ? " (first-time)" : ""} → ${money2.format(r.net_ltt)}.`);
      } else {
        const r = await gstRebate({ price: Number(f.price), province: f.province, first_time_buyer: f.ftb });
        if (!r) { toast.error("Check your inputs."); return; }
        setHeadline({ label: "Estimated GST/HST rebate", value: money2.format(r.total_rebate),
          note: `net GST/HST payable ${money.format(r.net_tax)}` });
        setSummary(`GST/HST rebate: new home ${money.format(Number(f.price))} in ${f.province}${f.ftb ? " (first-time)" : ""} → ${money2.format(r.total_rebate)} rebate.`);
      }
    });
  }

  function submitLead() {
    const e: typeof errs = {};
    if (!lead.name.trim()) e.name = "Please enter your name.";
    if (!lead.email.trim() && !lead.phone.trim()) e.email = "Add an email or phone so we can reach you.";
    else if (lead.email.trim() && !isValidEmail(lead.email)) e.email = "Enter a valid email address.";
    if (lead.phone.trim() && !isValidPhoneCA(lead.phone)) e.phone = "Enter a valid 10-digit phone number.";
    setErrs(e);
    if (Object.keys(e).length > 0) return;
    start(async () => {
      const ok = await capture({
        name: lead.name.trim(),
        email: lead.email.trim() || undefined,
        phone: lead.phone.trim() || undefined,
        message: `${summary} Requesting a personalized quote.`,
      });
      if (ok) setSent(true);
      else toast.error("Could not send. Please try again.");
    });
  }

  const showProvince = tool !== "payment";
  const showFtb = tool !== "payment";

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Calculator className="text-primary h-5 w-5" /> Mortgage calculators
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <div className="flex flex-wrap gap-2">
          {TOOLS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => pickTool(t.key)}
              className={`rounded-full border px-3 py-1.5 text-sm font-medium transition-colors ${
                t.key === tool ? "border-primary bg-primary/10 text-primary" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {tool === "payment" ? (
            <>
              <Field label="Mortgage amount ($)" value={f.amount} onChange={(v) => set("amount", v)} />
              <Field label="Interest rate (%)" value={f.rate} onChange={(v) => set("rate", v)} />
              <Field label="Amortization (years)" value={f.amort} onChange={(v) => set("amort", v)} />
            </>
          ) : (
            <Field label={tool === "gst" ? "New-home price ($)" : "Purchase price ($)"} value={f.price} onChange={(v) => set("price", v)} />
          )}
          {showProvince && (
            <div className="flex flex-col gap-1.5">
              <Label>Province</Label>
              <Select value={f.province} onValueChange={(v) => v && set("province", String(v))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {PROVINCES.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          )}
        </div>

        {showFtb && (
          <div className="flex flex-wrap gap-6">
            {showFtb && (
              <label className="flex items-center gap-2 text-sm">
                <Checkbox checked={f.ftb} onCheckedChange={(c) => set("ftb", c === true)} />
                First-time home buyer
              </label>
            )}
            {tool === "ltt" && f.province === "ON" && (
              <label className="flex items-center gap-2 text-sm">
                <Checkbox checked={f.toronto} onCheckedChange={(c) => set("toronto", c === true)} />
                In Toronto
              </label>
            )}
          </div>
        )}

        <Button onClick={calculate} disabled={pending} size="lg" className="w-full sm:w-auto">
          <Calculator className="h-4 w-4" /> Calculate
        </Button>

        {headline && (
          <div className="border-primary/20 bg-primary/5 flex flex-col gap-3 rounded-xl border p-4">
            <div>
              <p className="text-muted-foreground text-sm">{headline.label}</p>
              <p className="text-primary text-3xl font-bold">{headline.value}</p>
              {headline.note && <p className="text-muted-foreground text-xs">{headline.note}</p>}
              <p className="text-muted-foreground text-xs">Estimate only — a verified quote from {orgName} may differ.</p>
            </div>

            {sent ? (
              <div className="flex items-center gap-2 rounded-lg bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="h-4 w-4" /> Thanks! {orgName} will reach out with a personalized quote.
              </div>
            ) : (
              <div className="border-primary/20 flex flex-col gap-2 border-t pt-3">
                <p className="text-sm font-medium">Get a personalized quote</p>
                <div className="grid gap-2 sm:grid-cols-3">
                  <div className="flex flex-col gap-1.5">
                    <Input aria-label="Your name" placeholder="Your name" value={lead.name}
                      onChange={(e) => { setLead({ ...lead, name: e.target.value }); setErrs((x) => ({ ...x, name: undefined })); }}
                      aria-invalid={!!errs.name} aria-describedby={errs.name ? "calc-name-err" : undefined} />
                    <FieldError id="calc-name-err" message={errs.name} />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Input aria-label="Email" type="email" placeholder="Email" value={lead.email}
                      onChange={(e) => { setLead({ ...lead, email: e.target.value }); setErrs((x) => ({ ...x, email: undefined })); }}
                      aria-invalid={!!errs.email} aria-describedby={errs.email ? "calc-email-err" : undefined} />
                    <FieldError id="calc-email-err" message={errs.email} />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <PhoneInput aria-label="Phone" placeholder="Phone" value={lead.phone}
                      onChange={(v) => { setLead({ ...lead, phone: v }); setErrs((x) => ({ ...x, phone: undefined })); }}
                      aria-invalid={!!errs.phone} aria-describedby={errs.phone ? "calc-phone-err" : undefined} />
                    <FieldError id="calc-phone-err" message={errs.phone} />
                  </div>
                </div>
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

function Field({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label>{label}</Label>
      <Input inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}
