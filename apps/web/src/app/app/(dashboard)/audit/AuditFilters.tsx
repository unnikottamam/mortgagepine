"use client";

import { useRouter, useSearchParams } from "next/navigation";
import type { OrgUser } from "@/lib/api";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";

const ALL = "__all__";

function prettyAction(a: string) {
  return a.replace(/[._]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function AuditFilters({
  actions,
  users,
  action,
  actorId,
}: {
  actions: string[];
  users: OrgUser[];
  action: string;
  actorId: string;
}) {
  const router = useRouter();
  const params = useSearchParams();

  function set(key: string, value: string) {
    const next = new URLSearchParams(params.toString());
    if (value === ALL) next.delete(key);
    else next.set(key, value);
    next.delete("page"); // reset paging when filters change
    router.push(`/audit?${next.toString()}`);
  }

  return (
    <div className="flex flex-wrap gap-4">
      <div className="flex flex-col gap-1.5">
        <Label>Action</Label>
        <Select value={action || ALL} onValueChange={(v) => v && set("action", String(v))}>
          <SelectTrigger className="w-56"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All actions</SelectItem>
            {actions.map((a) => (
              <SelectItem key={a} value={a}>{prettyAction(a)}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label>User</Label>
        <Select value={actorId || ALL} onValueChange={(v) => v && set("actor_id", String(v))}>
          <SelectTrigger className="w-56"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All users</SelectItem>
            {users.map((u) => (
              <SelectItem key={u.id} value={u.id}>{u.name || u.email}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}
