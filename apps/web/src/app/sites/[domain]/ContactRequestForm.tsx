"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { PhoneInput } from "@/components/phone-input";
import { isValidEmail, isValidPhoneCA } from "@/lib/format";

type Lead = { name: string; email?: string; phone?: string; message?: string };

export default function ContactRequestForm({
  submit,
}: {
  submit: (lead: Lead) => Promise<boolean>;
}) {
  const [form, setForm] = useState({ name: "", email: "", phone: "", message: "" });
  const [sent, setSent] = useState(false);
  const [pending, start] = useTransition();

  function set<K extends keyof typeof form>(k: K, v: string) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  function onSubmit() {
    if (!form.name.trim() || (!form.email.trim() && !form.phone.trim())) {
      toast.error("Add your name and an email or phone.");
      return;
    }
    if (form.email.trim() && !isValidEmail(form.email)) {
      toast.error("Enter a valid email address.");
      return;
    }
    if (form.phone.trim() && !isValidPhoneCA(form.phone)) {
      toast.error("Enter a valid 10-digit phone number.");
      return;
    }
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
      <div className="flex items-center gap-2 rounded-lg bg-emerald-500/10 px-3 py-3 text-sm text-emerald-700 dark:text-emerald-400">
        <CheckCircle2 className="h-4 w-4" />
        Thanks! We&apos;ll be in touch shortly.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <Input
        placeholder="Your name"
        value={form.name}
        onChange={(e) => set("name", e.target.value)}
      />
      <Input
        type="email"
        placeholder="Email"
        value={form.email}
        onChange={(e) => set("email", e.target.value)}
      />
      <PhoneInput value={form.phone} onChange={(v) => set("phone", v)} />
      <Textarea
        rows={3}
        placeholder="What are you looking for?"
        value={form.message}
        onChange={(e) => set("message", e.target.value)}
      />
      <Button type="button" size="lg" onClick={onSubmit} disabled={pending}>
        Request a call back
      </Button>
    </div>
  );
}
