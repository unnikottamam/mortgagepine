"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Building2, LogIn, Plus } from "lucide-react";
import type { PlatformOrg } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";

export default function PlatformConsole({
  orgs,
  createOrg,
  impersonate,
}: {
  orgs: PlatformOrg[];
  createOrg: (data: {
    name: string;
    owner_email?: string;
    owner_name?: string;
  }) => Promise<{ invite_link: string | null } | null>;
  impersonate: (orgId: string) => Promise<boolean>;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ name: "", owner_email: "", owner_name: "" });
  const [inviteLink, setInviteLink] = useState<string | null>(null);

  function submit() {
    if (!form.name.trim()) {
      toast.error("Brokerage name is required.");
      return;
    }
    start(async () => {
      const res = await createOrg({
        name: form.name.trim(),
        owner_email: form.owner_email.trim() || undefined,
        owner_name: form.owner_name.trim() || undefined,
      });
      if (res) {
        toast.success("Brokerage created");
        setForm({ name: "", owner_email: "", owner_name: "" });
        setInviteLink(res.invite_link);
        if (!res.invite_link) setCreating(false);
        router.refresh();
      } else {
        toast.error("Could not create the brokerage (name or owner email may be taken).");
      }
    });
  }

  function enter(orgId: string, name: string) {
    start(async () => {
      const ok = await impersonate(orgId);
      // On success the server redirects; only a failure returns here.
      if (!ok) toast.error(`Couldn't enter ${name} — it may have no active admin.`);
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end">
        <Button size="sm" onClick={() => { setInviteLink(null); setCreating(true); }}>
          <Plus className="h-4 w-4" /> New brokerage
        </Button>
      </div>

      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New brokerage</DialogTitle>
            <DialogDescription>
              Provision a brokerage. Add an owner email to send them a set-password invite.
            </DialogDescription>
          </DialogHeader>
          {inviteLink ? (
            <div className="flex flex-col gap-2">
              <p className="text-sm">Brokerage created. Share this owner invite link:</p>
              <Input readOnly value={inviteLink} onFocus={(e) => e.currentTarget.select()} />
              <Button size="sm" className="w-fit" onClick={() => setCreating(false)}>Done</Button>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="bk-name">Brokerage name</Label>
                <Input
                  id="bk-name"
                  placeholder="e.g. Maple Leaf Mortgages"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="bk-owner-email">Owner email (optional)</Label>
                  <Input
                    id="bk-owner-email"
                    type="email"
                    placeholder="owner@brokerage.ca"
                    value={form.owner_email}
                    onChange={(e) => setForm({ ...form, owner_email: e.target.value })}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="bk-owner-name">Owner name (optional)</Label>
                  <Input
                    id="bk-owner-name"
                    value={form.owner_name}
                    onChange={(e) => setForm({ ...form, owner_name: e.target.value })}
                  />
                </div>
              </div>
              <div className="flex gap-2">
                <Button size="sm" onClick={submit} disabled={pending}>Create brokerage</Button>
                <Button size="sm" variant="ghost" onClick={() => setCreating(false)} disabled={pending}>
                  Cancel
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-muted-foreground border-b text-left text-xs">
                <tr>
                  <th className="px-4 py-2 font-medium">Brokerage</th>
                  <th className="px-4 py-2 font-medium">Province</th>
                  <th className="px-4 py-2 text-right font-medium">Users</th>
                  <th className="px-4 py-2 text-right font-medium">Leads</th>
                  <th className="px-4 py-2 text-right font-medium">Contacts</th>
                  <th className="px-4 py-2 text-right font-medium">Deals</th>
                  <th className="px-4 py-2" />
                </tr>
              </thead>
              <tbody>
                {orgs.map((o) => (
                  <tr key={o.id} className="border-b last:border-0">
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <Building2 className="text-muted-foreground h-4 w-4 shrink-0" />
                        <div>
                          <div className="font-medium">{o.name}</div>
                          <div className="text-muted-foreground text-xs">/{o.slug}</div>
                        </div>
                      </div>
                    </td>
                    <td className="text-muted-foreground px-4 py-2.5">{o.province ?? "—"}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{o.users}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{o.leads}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{o.contacts}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{o.deals}</td>
                    <td className="px-4 py-2.5 text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={pending}
                        onClick={() => enter(o.id, o.name)}
                      >
                        <LogIn className="mr-1.5 h-3.5 w-3.5" /> Enter
                      </Button>
                    </td>
                  </tr>
                ))}
                {orgs.length === 0 && (
                  <tr>
                    <td colSpan={7} className="text-muted-foreground px-4 py-8 text-center">
                      No brokerages yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
