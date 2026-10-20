"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Star, Trash2, UserPlus } from "lucide-react";
import type { Applicant } from "@/lib/api";
import { dealStageLabel } from "@/lib/labels";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PhoneInput } from "@/components/phone-input";
import { FieldError } from "@/components/field-error";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";

const ROLE_LABEL: Record<string, string> = {
  PRIMARY: "Primary",
  CO_BORROWER: "Co-borrower",
  GUARANTOR: "Guarantor",
};

type ContactOpt = { id: string; first_name: string; last_name: string | null };
type AddData = {
  contact_id?: string;
  first_name?: string;
  last_name?: string;
  email?: string;
  phone?: string;
  role: string;
};
type Deal = { id: string; stage: string; product: string | null; applicants: Applicant[] };

export default function ApplicantsManager({
  deals,
  contacts,
  add,
  update,
  remove,
}: {
  deals: Deal[];
  contacts: ContactOpt[];
  add: (dealId: string, data: AddData) => Promise<boolean>;
  update: (dealId: string, applicantId: string, data: { role?: string; make_primary?: boolean }) => Promise<boolean>;
  remove: (dealId: string, applicantId: string) => Promise<boolean>;
}) {
  if (deals.length === 0) {
    return <p className="text-muted-foreground text-sm">Add a deal to manage its applicants.</p>;
  }
  return (
    <div className="flex flex-col gap-5">
      {deals.map((deal) => (
        <DealApplicants
          key={deal.id}
          deal={deal}
          contacts={contacts}
          add={add}
          update={update}
          remove={remove}
        />
      ))}
    </div>
  );
}

function DealApplicants({
  deal,
  contacts,
  add,
  update,
  remove,
}: {
  deal: Deal;
  contacts: ContactOpt[];
  add: (dealId: string, data: AddData) => Promise<boolean>;
  update: (dealId: string, applicantId: string, data: { role?: string; make_primary?: boolean }) => Promise<boolean>;
  remove: (dealId: string, applicantId: string) => Promise<boolean>;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [mode, setMode] = useState<"new" | "existing">("new");
  const [role, setRole] = useState("CO_BORROWER");
  const [form, setForm] = useState({ first_name: "", last_name: "", email: "", phone: "" });
  const [existingId, setExistingId] = useState("");
  const [errors, setErrors] = useState<{ first_name?: string; contact?: string }>({});

  const onDeal = new Set(deal.applicants.map((a) => a.contact_id));
  const pickable = contacts.filter((c) => !onDeal.has(c.id));

  function run(fn: () => Promise<boolean>, okMsg: string) {
    start(async () => {
      const ok = await fn();
      if (ok) {
        toast.success(okMsg);
        router.refresh();
      } else toast.error("Something went wrong.");
    });
  }

  function addApplicant() {
    if (mode === "existing") {
      if (!existingId) {
        setErrors({ contact: "Pick a contact." });
        return;
      }
      setErrors({});
      run(() => add(deal.id, { contact_id: existingId, role }), "Applicant added");
      setExistingId("");
    } else {
      if (!form.first_name.trim()) {
        setErrors({ first_name: "Enter at least a first name." });
        return;
      }
      setErrors({});
      run(
        () =>
          add(deal.id, {
            first_name: form.first_name.trim(),
            last_name: form.last_name.trim() || undefined,
            email: form.email.trim() || undefined,
            phone: form.phone.trim() || undefined,
            role,
          }),
        "Applicant added",
      );
      setForm({ first_name: "", last_name: "", email: "", phone: "" });
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded-lg border p-3">
      <span className="text-sm font-medium">
        {deal.product ?? "Deal"} ·{" "}
        <span className="text-muted-foreground">{dealStageLabel(deal.stage)}</span>
      </span>

      <ul className="flex flex-col gap-1.5">
        {deal.applicants.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="flex min-w-0 items-center gap-2">
              {a.is_primary && <Star className="h-3.5 w-3.5 shrink-0 text-amber-500" aria-label="Primary" />}
              <span className="truncate font-medium">{a.name}</span>
              <Badge variant={a.is_primary ? "default" : "secondary"} className="shrink-0 text-[10px]">
                {ROLE_LABEL[a.role] ?? a.role}
              </Badge>
            </span>
            <span className="flex shrink-0 items-center gap-1">
              {!a.is_primary && (
                <>
                  <Select
                    value={a.role}
                    onValueChange={(v) => v && run(() => update(deal.id, a.id, { role: String(v) }), "Role updated")}
                  >
                    <SelectTrigger size="sm" className="w-32"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="CO_BORROWER">Co-borrower</SelectItem>
                      <SelectItem value="GUARANTOR">Guarantor</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={pending}
                    onClick={() => run(() => update(deal.id, a.id, { make_primary: true }), "Primary updated")}
                  >
                    Make primary
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Remove ${a.name}`}
                    disabled={pending}
                    onClick={() => run(() => remove(deal.id, a.id), "Applicant removed")}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </>
              )}
            </span>
          </li>
        ))}
      </ul>

      <div className="flex flex-col gap-2 border-t pt-3">
        <div className="flex gap-1">
          <Button size="sm" variant={mode === "new" ? "default" : "outline"} onClick={() => { setMode("new"); setErrors({}); }}>
            New person
          </Button>
          <Button
            size="sm"
            variant={mode === "existing" ? "default" : "outline"}
            onClick={() => { setMode("existing"); setErrors({}); }}
          >
            Existing contact
          </Button>
        </div>

        {mode === "new" ? (
          <div className="grid gap-2 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Input
                placeholder="First name"
                value={form.first_name}
                onChange={(e) => { setForm({ ...form, first_name: e.target.value }); setErrors((x) => ({ ...x, first_name: undefined })); }}
                aria-invalid={!!errors.first_name}
              />
              <FieldError message={errors.first_name} />
            </div>
            <Input placeholder="Last name" value={form.last_name} onChange={(e) => setForm({ ...form, last_name: e.target.value })} />
            <Input type="email" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            <PhoneInput value={form.phone} onChange={(v) => setForm({ ...form, phone: v })} />
          </div>
        ) : (
          <div className="flex flex-col gap-1.5">
            <Label>Contact</Label>
            <Select value={existingId} onValueChange={(v) => { if (v) setExistingId(String(v)); setErrors((x) => ({ ...x, contact: undefined })); }}>
              <SelectTrigger aria-invalid={!!errors.contact}><SelectValue placeholder={pickable.length ? "Pick a contact" : "No other contacts"} /></SelectTrigger>
              <SelectContent>
                {pickable.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {[c.first_name, c.last_name].filter(Boolean).join(" ")}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FieldError message={errors.contact} />
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <Select value={role} onValueChange={(v) => v && setRole(String(v))}>
            <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="CO_BORROWER">Co-borrower</SelectItem>
              <SelectItem value="GUARANTOR">Guarantor</SelectItem>
            </SelectContent>
          </Select>
          <Button disabled={pending} onClick={addApplicant}>
            <UserPlus className="h-4 w-4" /> Add applicant
          </Button>
        </div>
      </div>
    </div>
  );
}
