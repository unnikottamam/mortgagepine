"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PhoneInput } from "@/components/phone-input";
import { FieldError } from "@/components/field-error";
import { isValidEmail, isValidPhoneCA } from "@/lib/format";

type Lead = { name: string; email?: string; phone?: string; message?: string };
type Errors = { name?: string; email?: string; phone?: string };

export default function ContactRequestForm({
  submit,
  ctaLabel,
}: {
  submit: (lead: Lead) => Promise<boolean>;
  ctaLabel?: string;
}) {
  const [form, setForm] = useState({ name: "", email: "", phone: "", message: "" });
  const [errors, setErrors] = useState<Errors>({});
  const [sent, setSent] = useState(false);
  const [pending, start] = useTransition();

  function set<K extends keyof typeof form>(k: K, v: string) {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  }

  function validate(): Errors {
    const e: Errors = {};
    if (!form.name.trim()) e.name = "Please enter your name.";
    if (!form.email.trim() && !form.phone.trim())
      e.email = "Add an email or a phone number so we can reach you.";
    else if (form.email.trim() && !isValidEmail(form.email))
      e.email = "Enter a valid email address.";
    if (form.phone.trim() && !isValidPhoneCA(form.phone))
      e.phone = "Enter a valid 10-digit phone number.";
    return e;
  }

  function onSubmit() {
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length > 0) return;
    start(async () => {
      const ok = await submit({
        name: form.name.trim(),
        email: form.email.trim() || undefined,
        phone: form.phone.trim() || undefined,
        message: form.message.trim() || undefined,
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
      <Button type="button" size="lg" onClick={onSubmit} disabled={pending}>
        {ctaLabel || "Request a call back"}
      </Button>
    </div>
  );
}
