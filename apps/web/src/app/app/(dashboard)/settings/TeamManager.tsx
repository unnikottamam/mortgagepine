"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, Shield, User as UserIcon } from "lucide-react";
import type { OrgUser } from "@/lib/api";
import { isValidEmail } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { FieldError } from "@/components/field-error";

type Errors = { name?: string; email?: string; password?: string };

export default function TeamManager({
  users,
  create,
}: {
  users: OrgUser[];
  create: (data: {
    name: string;
    email: string;
    password: string;
    role: string;
    nmls_id?: string;
  }) => Promise<boolean>;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [form, setForm] = useState({ name: "", email: "", password: "", role: "AGENT", nmls_id: "" });
  const [errors, setErrors] = useState<Errors>({});

  function set<K extends keyof typeof form>(k: K, v: string) {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  }

  function submit() {
    const e: Errors = {};
    if (!form.name.trim()) e.name = "Required.";
    if (!form.email.trim() || !isValidEmail(form.email)) e.email = "Enter a valid email.";
    if (form.password.length < 8) e.password = "At least 8 characters.";
    setErrors(e);
    if (Object.keys(e).length > 0) return;
    start(async () => {
      const ok = await create({
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
        role: form.role,
        nmls_id: form.nmls_id.trim() || undefined,
      });
      if (ok) {
        toast.success("Agent added");
        setForm({ name: "", email: "", password: "", role: "AGENT", nmls_id: "" });
        setOpen(false);
        router.refresh();
      } else toast.error("Could not add — the email may already be in use.");
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-muted-foreground text-sm">
          People in your brokerage. Admins can add agents and other admins.
        </p>
        <Button size="sm" onClick={() => setOpen(true)}>
          <Plus className="h-4 w-4" /> Add agent
        </Button>
      </div>

      <ul className="flex flex-col gap-2">
        {users.map((u) => (
          <li key={u.id} className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm">
            <div className="flex min-w-0 items-center gap-2">
              {u.role === "OWNER" || u.role === "ADMIN" ? (
                <Shield className="text-primary h-4 w-4 shrink-0" />
              ) : (
                <UserIcon className="text-muted-foreground h-4 w-4 shrink-0" />
              )}
              <span className="truncate font-medium">{u.name ?? u.email}</span>
              <span className="text-muted-foreground truncate text-xs">{u.email}</span>
              {u.nmls_id && <span className="text-muted-foreground text-xs">· #{u.nmls_id}</span>}
            </div>
            <Badge variant={u.role === "AGENT" ? "secondary" : "default"} className="shrink-0">
              {u.role.toLowerCase()}
            </Badge>
          </li>
        ))}
      </ul>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add agent</DialogTitle>
            <DialogDescription>
              Create a login for a teammate. Share the password with them to sign in.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="ag-name">Full name</Label>
              <Input id="ag-name" value={form.name} onChange={(e) => set("name", e.target.value)} aria-invalid={!!errors.name} />
              <FieldError message={errors.name} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="ag-email">Email</Label>
              <Input id="ag-email" type="email" value={form.email} onChange={(e) => set("email", e.target.value)} aria-invalid={!!errors.email} />
              <FieldError message={errors.email} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="ag-password">Temporary password</Label>
                <Input id="ag-password" type="text" value={form.password} onChange={(e) => set("password", e.target.value)} aria-invalid={!!errors.password} />
                <FieldError message={errors.password} />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label>Role</Label>
                <Select value={form.role} onValueChange={(v) => v && set("role", String(v))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="AGENT">Agent</SelectItem>
                    <SelectItem value="ADMIN">Admin</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="ag-nmls">Agent licence # (optional)</Label>
              <Input id="ag-nmls" value={form.nmls_id} onChange={(e) => set("nmls_id", e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button size="sm" variant="ghost" onClick={() => setOpen(false)} disabled={pending}>Cancel</Button>
            <Button size="sm" onClick={submit} disabled={pending}>Add agent</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
