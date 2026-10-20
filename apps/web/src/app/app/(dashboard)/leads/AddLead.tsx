"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { isValidEmail, isValidPhoneCA } from "@/lib/format";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PhoneInput } from "@/components/phone-input";
import { FieldError } from "@/components/field-error";

type Errors = { name?: string; email?: string; phone?: string };

export default function AddLead({
  create,
}: {
  create: (data: {
    name: string;
    email?: string;
    phone?: string;
    message?: string;
  }) => Promise<boolean>;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [form, setForm] = useState({ name: "", email: "", phone: "", message: "" });
  const [errors, setErrors] = useState<Errors>({});

  function set<K extends keyof typeof form>(k: K, v: string) {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  }

  function submit() {
    const e: Errors = {};
    if (!form.name.trim()) e.name = "Required.";
    if (!form.email.trim() && !form.phone.trim())
      e.email = "Add an email or a phone number.";
    else if (form.email.trim() && !isValidEmail(form.email))
      e.email = "Enter a valid email address.";
    if (form.phone.trim() && !isValidPhoneCA(form.phone))
      e.phone = "Enter a valid 10-digit phone number.";
    setErrors(e);
    if (Object.keys(e).length > 0) return;
    start(async () => {
      const ok = await create({
        name: form.name.trim(),
        email: form.email.trim() || undefined,
        phone: form.phone.trim() || undefined,
        message: form.message.trim() || undefined,
      });
      if (ok) {
        toast.success("Lead added");
        setForm({ name: "", email: "", phone: "", message: "" });
        setOpen(false);
        router.refresh();
      } else toast.error("Could not add the lead.");
    });
  }

  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        <Plus className="h-4 w-4" /> New lead
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New lead</DialogTitle>
            <DialogDescription>Add an inquiry manually — it&apos;s assigned to you.</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="al-name">Name</Label>
              <Input
                id="al-name"
                value={form.name}
                onChange={(e) => set("name", e.target.value)}
                aria-invalid={!!errors.name}
              />
              <FieldError message={errors.name} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="al-email">Email</Label>
              <Input
                id="al-email"
                type="email"
                value={form.email}
                onChange={(e) => set("email", e.target.value)}
                aria-invalid={!!errors.email}
              />
              <FieldError message={errors.email} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="al-phone">Phone</Label>
              <PhoneInput
                id="al-phone"
                value={form.phone}
                onChange={(v) => set("phone", v)}
                aria-invalid={!!errors.phone}
              />
              <FieldError message={errors.phone} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="al-message">Notes (optional)</Label>
              <Textarea
                id="al-message"
                rows={3}
                placeholder="What are they looking for?"
                value={form.message}
                onChange={(e) => set("message", e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button size="sm" variant="ghost" onClick={() => setOpen(false)} disabled={pending}>
              Cancel
            </Button>
            <Button size="sm" onClick={submit} disabled={pending}>
              Add lead
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
