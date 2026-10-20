"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { CheckCircle2, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PhoneInput } from "@/components/phone-input";
import { FieldError } from "@/components/field-error";
import { isValidEmail, isValidPhoneCA } from "@/lib/format";

type CoApplicant = { name: string; email: string; phone: string };
type Lead = {
  name: string;
  email?: string;
  phone?: string;
  message?: string;
  co_applicants?: { name: string; email?: string; phone?: string }[];
};
type Errors = { name?: string; email?: string; phone?: string };
type CoError = { name?: string; email?: string; phone?: string };

export default function ContactRequestForm({
  submit,
  ctaLabel,
}: {
  submit: (lead: Lead) => Promise<boolean>;
  ctaLabel?: string;
}) {
  const [form, setForm] = useState({ name: "", email: "", phone: "", message: "" });
  const [cos, setCos] = useState<CoApplicant[]>([]);
  const [errors, setErrors] = useState<Errors>({});
  const [coErrors, setCoErrors] = useState<Record<number, CoError>>({});
  const [sent, setSent] = useState(false);
  const [pending, start] = useTransition();

  function set<K extends keyof typeof form>(k: K, v: string) {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  }

  function setCo(i: number, k: keyof CoApplicant, v: string) {
    setCos((list) => list.map((c, idx) => (idx === i ? { ...c, [k]: v } : c)));
    setCoErrors((e) => ({ ...e, [i]: { ...e[i], [k]: undefined } }));
  }

  function addCo() {
    setCos((list) => [...list, { name: "", email: "", phone: "" }]);
  }

  function removeCo(i: number) {
    setCos((list) => list.filter((_, idx) => idx !== i));
    setCoErrors((e) => {
      const next = { ...e };
      delete next[i];
      return next;
    });
  }

  function onSubmit() {
    const e: Errors = {};
    if (!form.name.trim()) e.name = "Please enter your name.";
    if (!form.email.trim() && !form.phone.trim())
      e.email = "Add an email or a phone number so we can reach you.";
    else if (form.email.trim() && !isValidEmail(form.email))
      e.email = "Enter a valid email address.";
    if (form.phone.trim() && !isValidPhoneCA(form.phone))
      e.phone = "Enter a valid 10-digit phone number.";

    // Co-applicants mirror the primary's mandatory fields: a name is required,
    // email/phone are validated when provided.
    const ce: Record<number, CoError> = {};
    cos.forEach((c, i) => {
      const err: CoError = {};
      if (!c.name.trim()) err.name = "Enter their name, or remove this co-applicant.";
      if (c.email.trim() && !isValidEmail(c.email)) err.email = "Enter a valid email address.";
      if (c.phone.trim() && !isValidPhoneCA(c.phone)) err.phone = "Enter a valid phone number.";
      if (Object.keys(err).length) ce[i] = err;
    });

    setErrors(e);
    setCoErrors(ce);
    if (Object.keys(e).length > 0 || Object.keys(ce).length > 0) return;

    start(async () => {
      const ok = await submit({
        name: form.name.trim(),
        email: form.email.trim() || undefined,
        phone: form.phone.trim() || undefined,
        message: form.message.trim() || undefined,
        co_applicants: cos
          .filter((c) => c.name.trim())
          .map((c) => ({
            name: c.name.trim(),
            email: c.email.trim() || undefined,
            phone: c.phone.trim() || undefined,
          })),
      });
      if (ok) setSent(true);
      else toast.error("Could not send. Please try again.");
    });
  }

  if (sent) {
    return (
      <div
        role="status"
        className="flex items-center gap-2 rounded-lg bg-emerald-500/10 px-3 py-3 text-sm text-emerald-700 dark:text-emerald-400"
      >
        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
        Thanks! We&apos;ll be in touch shortly.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="cr-name">Your name</Label>
        <Input
          id="cr-name"
          placeholder="Jane Doe"
          value={form.name}
          onChange={(e) => set("name", e.target.value)}
          aria-invalid={!!errors.name}
          aria-describedby={errors.name ? "cr-name-err" : undefined}
        />
        <FieldError id="cr-name-err" message={errors.name} />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="cr-email">Email</Label>
        <Input
          id="cr-email"
          type="email"
          placeholder="you@example.com"
          value={form.email}
          onChange={(e) => set("email", e.target.value)}
          aria-invalid={!!errors.email}
          aria-describedby={errors.email ? "cr-email-err" : undefined}
        />
        <FieldError id="cr-email-err" message={errors.email} />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="cr-phone">Phone</Label>
        <PhoneInput
          id="cr-phone"
          value={form.phone}
          onChange={(v) => set("phone", v)}
          aria-invalid={!!errors.phone}
          aria-describedby={errors.phone ? "cr-phone-err" : undefined}
        />
        <FieldError id="cr-phone-err" message={errors.phone} />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="cr-msg">What are you looking for?</Label>
        <Textarea
          id="cr-msg"
          rows={3}
          placeholder="e.g. pre-approval for a first home"
          value={form.message}
          onChange={(e) => set("message", e.target.value)}
        />
      </div>

      {cos.map((c, i) => (
        <div key={i} className="border-border flex flex-col gap-2 rounded-lg border p-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium">Co-applicant {i + 1}</span>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`Remove co-applicant ${i + 1}`}
              onClick={() => removeCo(i)}
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`co-name-${i}`}>Full name</Label>
            <Input
              id={`co-name-${i}`}
              placeholder="Their full name"
              value={c.name}
              onChange={(e) => setCo(i, "name", e.target.value)}
              aria-invalid={!!coErrors[i]?.name}
            />
            <FieldError message={coErrors[i]?.name} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`co-email-${i}`}>Email</Label>
            <Input
              id={`co-email-${i}`}
              type="email"
              placeholder="their@email.com"
              value={c.email}
              onChange={(e) => setCo(i, "email", e.target.value)}
              aria-invalid={!!coErrors[i]?.email}
            />
            <FieldError message={coErrors[i]?.email} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`co-phone-${i}`}>Phone</Label>
            <PhoneInput
              id={`co-phone-${i}`}
              value={c.phone}
              onChange={(v) => setCo(i, "phone", v)}
              aria-invalid={!!coErrors[i]?.phone}
            />
            <FieldError message={coErrors[i]?.phone} />
          </div>
        </div>
      ))}

      <Button type="button" variant="outline" size="sm" className="w-fit" onClick={addCo}>
        <Plus className="h-4 w-4" />
        {cos.length === 0 ? "I'm applying with someone" : "Add another co-applicant"}
      </Button>

      <Button type="button" size="lg" onClick={onSubmit} disabled={pending}>
        {ctaLabel || "Request a call back"}
      </Button>
    </div>
  );
}
