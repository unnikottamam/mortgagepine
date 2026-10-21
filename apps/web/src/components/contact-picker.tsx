"use client";

import { useState, useTransition } from "react";
import { UserPlus, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";

export type PickerContact = { id: string; name: string };

export type NewContactInput = {
  first_name: string;
  last_name?: string;
  email?: string;
  phone?: string;
};

/**
 * Pick an existing contact OR create a new one inline. On create it calls
 * `createContact`, selects the result, and adds it to the dropdown — so the lead,
 * appointment and deal forms can all attach a brand-new person without leaving.
 */
export default function ContactPicker({
  contacts,
  value,
  onChange,
  createContact,
  invalid,
  errorId,
}: {
  contacts: PickerContact[];
  value: string;
  onChange: (id: string) => void;
  createContact: (data: NewContactInput) => Promise<PickerContact | null>;
  invalid?: boolean;
  errorId?: string;
}) {
  const [extra, setExtra] = useState<PickerContact[]>([]);
  const [mode, setMode] = useState<"pick" | "new">("pick");
  const [pending, start] = useTransition();
  const [draft, setDraft] = useState({ first_name: "", last_name: "", email: "", phone: "" });
  const [err, setErr] = useState<string | null>(null);

  const all = [...contacts, ...extra];

  function add() {
    if (!draft.first_name.trim()) {
      setErr("First name is required.");
      return;
    }
    start(async () => {
      const created = await createContact({
        first_name: draft.first_name.trim(),
        last_name: draft.last_name.trim() || undefined,
        email: draft.email.trim() || undefined,
        phone: draft.phone.trim() || undefined,
      });
      if (created) {
        setExtra((x) => [...x, created]);
        onChange(created.id);
        setDraft({ first_name: "", last_name: "", email: "", phone: "" });
        setErr(null);
        setMode("pick");
        toast.success("Contact created");
      } else {
        setErr("Could not create the contact. Check the email/phone format.");
      }
    });
  }

  if (mode === "new") {
    return (
      <div className="border-input flex flex-col gap-2 rounded-md border p-3">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium">New contact</span>
          <button
            type="button"
            onClick={() => { setMode("pick"); setErr(null); }}
            className="text-muted-foreground hover:text-foreground"
            aria-label="Cancel new contact"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <Input
            placeholder="First name *"
            value={draft.first_name}
            onChange={(e) => { setDraft({ ...draft, first_name: e.target.value }); setErr(null); }}
            aria-invalid={!!err}
          />
          <Input
            placeholder="Last name"
            value={draft.last_name}
            onChange={(e) => setDraft({ ...draft, last_name: e.target.value })}
          />
          <Input
            type="email"
            placeholder="Email"
            value={draft.email}
            onChange={(e) => setDraft({ ...draft, email: e.target.value })}
          />
          <Input
            placeholder="Phone"
            value={draft.phone}
            onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
          />
        </div>
        {err && <p className="text-destructive text-xs">{err}</p>}
        <div className="flex gap-2">
          <Button type="button" size="sm" onClick={add} disabled={pending}>
            Add contact
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => { setMode("pick"); setErr(null); }}
            disabled={pending}
          >
            Cancel
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <div className="flex-1">
        <Select value={value} onValueChange={(v) => v && onChange(String(v))}>
          <SelectTrigger aria-invalid={!!invalid} aria-describedby={errorId}>
            <SelectValue placeholder="Pick a contact" />
          </SelectTrigger>
          <SelectContent>
            {all.map((c) => (
              <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="shrink-0"
        onClick={() => setMode("new")}
      >
        <UserPlus className="mr-1.5 h-3.5 w-3.5" /> New
      </Button>
    </div>
  );
}
