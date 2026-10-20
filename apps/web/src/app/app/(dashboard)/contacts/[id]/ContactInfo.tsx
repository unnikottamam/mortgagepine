"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Mail, Phone, MapPin, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PhoneInput } from "@/components/phone-input";
import { FieldError } from "@/components/field-error";
import { formatPhoneCA, isValidEmail, isValidPhoneCA } from "@/lib/format";

type Errors = { first_name?: string; email?: string; phone?: string; address?: string };

export type ContactFields = {
  first_name: string;
  last_name: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
};

export default function ContactInfo({
  contact,
  save,
}: {
  contact: ContactFields;
  save: (data: {
    first_name: string;
    last_name?: string;
    email: string;
    phone: string;
    address: string;
  }) => Promise<boolean>;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [pending, start] = useTransition();
  const [form, setForm] = useState({
    first_name: contact.first_name ?? "",
    last_name: contact.last_name ?? "",
    email: contact.email ?? "",
    phone: formatPhoneCA(contact.phone ?? ""),
    address: contact.address ?? "",
  });
  const [errors, setErrors] = useState<Errors>({});

  const missing = !contact.email || !contact.phone || !contact.address;

  function set<K extends keyof typeof form>(k: K, v: string) {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  }

  function onSave() {
    const e: Errors = {};
    if (!form.first_name.trim()) e.first_name = "Required.";
    if (!form.email.trim()) e.email = "Required.";
    else if (!isValidEmail(form.email)) e.email = "Enter a valid email address.";
    if (!form.phone.trim()) e.phone = "Required.";
    else if (!isValidPhoneCA(form.phone)) e.phone = "Enter a valid 10-digit phone number.";
    if (!form.address.trim()) e.address = "Required.";
    setErrors(e);
    if (Object.keys(e).length > 0) return;
    start(async () => {
      const ok = await save({
        first_name: form.first_name.trim(),
        last_name: form.last_name.trim() || undefined,
        email: form.email.trim(),
        phone: form.phone.trim(),
        address: form.address.trim(),
      });
      if (ok) {
        toast.success("Contact updated");
        setEditing(false);
        router.refresh();
      } else {
        toast.error("Could not save. Check the required fields.");
      }
    });
  }

  if (!editing) {
    return (
      <div className="flex flex-col gap-3">
        <div className="text-muted-foreground flex flex-col gap-2 text-sm">
          <Row icon={<Mail className="h-4 w-4" />} value={contact.email} required />
          <Row
            icon={<Phone className="h-4 w-4" />}
            value={contact.phone ? formatPhoneCA(contact.phone) : null}
            required
          />
          <Row icon={<MapPin className="h-4 w-4" />} value={contact.address} required />
        </div>
        <Button variant="outline" size="sm" className="w-fit" onClick={() => setEditing(true)}>
          <Pencil className="h-3.5 w-3.5" />
          {missing ? "Complete contact" : "Edit"}
        </Button>
      </div>
    );
  }

  const field = (key: keyof typeof form, label: string, type = "text", required = true) => {
    const err = (errors as Record<string, string | undefined>)[key];
    return (
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={key}>
          {label} {required && <span className="text-destructive">*</span>}
        </Label>
        <Input
          id={key}
          type={type}
          value={form[key]}
          onChange={(e) => set(key, e.target.value)}
          aria-invalid={!!err}
          aria-describedby={err ? `${key}-err` : undefined}
        />
        <FieldError id={`${key}-err`} message={err} />
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        {field("first_name", "First name")}
        {field("last_name", "Last name", "text", false)}
        {field("email", "Email", "email")}
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="phone">
            Phone <span className="text-destructive">*</span>
          </Label>
          <PhoneInput
            id="phone"
            value={form.phone}
            onChange={(v) => set("phone", v)}
            aria-invalid={!!errors.phone}
            aria-describedby={errors.phone ? "phone-err" : undefined}
          />
          <FieldError id="phone-err" message={errors.phone} />
        </div>
      </div>
      {field("address", "Address")}
      <div className="flex gap-2">
        <Button size="sm" onClick={onSave} disabled={pending}>
          Save
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setEditing(false)} disabled={pending}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

function Row({
  icon,
  value,
  required,
}: {
  icon: React.ReactNode;
  value: string | null;
  required?: boolean;
}) {
  return (
    <span className="flex items-center gap-2">
      {icon}
      {value ? (
        <span className="text-foreground">{value}</span>
      ) : (
        <span className="text-destructive text-xs">
          {required ? "Required — missing" : "—"}
        </span>
      )}
    </span>
  );
}
