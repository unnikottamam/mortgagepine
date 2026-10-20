"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowUpRight, UserPlus, Users } from "lucide-react";
import type { Lead, OrgUser } from "@/lib/api";
import { formatPhoneCA } from "@/lib/format";
import { leadStatusLabel } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const STATUSES = ["NEW", "CONTACTED", "QUALIFIED", "CONVERTED", "LOST"];

const DOT: Record<string, string> = {
  NEW: "bg-blue-500",
  CONTACTED: "bg-amber-500",
  QUALIFIED: "bg-violet-500",
  CONVERTED: "bg-emerald-500",
  LOST: "bg-muted-foreground",
};

function when(iso: string) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

const UNASSIGNED = "__unassigned__";

export default function LeadsInbox({
  leads,
  users,
  isAdmin,
  setStatus,
  convert,
  assign,
}: {
  leads: Lead[];
  users: OrgUser[];
  isAdmin: boolean;
  setStatus: (leadId: string, status: string) => Promise<boolean>;
  convert: (leadId: string) => Promise<boolean>;
  assign: (leadId: string, assigneeId: string | null) => Promise<boolean>;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [busyId, setBusyId] = useState<string | null>(null);

  function act(id: string, fn: () => Promise<boolean>, msg: string) {
    setBusyId(id);
    start(async () => {
      const ok = await fn();
      setBusyId(null);
      if (ok) toast.success(msg);
      else toast.error("Something went wrong.");
      router.refresh();
    });
  }

  if (leads.length === 0) {
    return (
      <Card className="text-muted-foreground border-dashed p-10 text-center text-sm">
        No leads here yet. New website inquiries land in this inbox.
      </Card>
    );
  }

  return (
    <Card className="overflow-hidden p-0">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>Contact</TableHead>
            <TableHead>Source</TableHead>
            <TableHead>Assigned</TableHead>
            <TableHead>Received</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">Action</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {leads.map((lead) => {
            const busy = pending && busyId === lead.id;
            return (
              <TableRow key={lead.id} className={busy ? "opacity-50" : ""}>
                <TableCell>
                  <div className="flex items-center gap-1.5 font-medium">
                    {lead.name ?? "—"}
                    {lead.co_applicants.length > 0 && (
                      <Popover>
                        <PopoverTrigger
                          render={
                            <Badge variant="secondary" className="cursor-pointer text-[10px] hover:bg-secondary/80" />
                          }
                        >
                          <Users className="mr-0.5 h-3 w-3" />
                          +{lead.co_applicants.length} co-applicant{lead.co_applicants.length === 1 ? "" : "s"}
                        </PopoverTrigger>
                        <PopoverContent align="start" className="w-64">
                          <p className="mb-1 text-xs font-semibold">Co-applicants</p>
                          <ul className="flex flex-col gap-2">
                            {lead.co_applicants.map((co, i) => (
                              <li key={i} className="text-sm">
                                <p className="font-medium">{co.name}</p>
                                {(co.email || co.phone) && (
                                  <p className="text-muted-foreground text-xs">
                                    {[co.email, co.phone ? formatPhoneCA(co.phone) : null]
                                      .filter(Boolean)
                                      .join(" · ")}
                                  </p>
                                )}
                              </li>
                            ))}
                          </ul>
                        </PopoverContent>
                      </Popover>
                    )}
                  </div>
                  {lead.message && (
                    <div
                      className="text-muted-foreground max-w-xs truncate text-xs"
                      title={lead.message}
                    >
                      {lead.message}
                    </div>
                  )}
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {lead.email && <div>{lead.email}</div>}
                  {lead.phone && <div className="text-xs">{formatPhoneCA(lead.phone)}</div>}
                  {!lead.email && !lead.phone && "—"}
                </TableCell>
                <TableCell className="text-muted-foreground capitalize">
                  {lead.source ?? "—"}
                </TableCell>
                <TableCell>
                  {isAdmin ? (
                    <Select
                      value={lead.assignee_id ?? UNASSIGNED}
                      disabled={busy}
                      onValueChange={(v) =>
                        act(
                          lead.id,
                          () => assign(lead.id, v === UNASSIGNED ? null : String(v)),
                          "Lead reassigned",
                        )
                      }
                    >
                      <SelectTrigger
                        size="sm"
                        className={cn("w-36", !lead.assignee_id && "border-amber-500 text-amber-700 dark:text-amber-400")}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={UNASSIGNED}>Unassigned</SelectItem>
                        {users.map((u) => (
                          <SelectItem key={u.id} value={u.id}>
                            {u.name ?? u.email}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <span className="text-muted-foreground text-sm">
                      {lead.assignee_name ?? "—"}
                    </span>
                  )}
                </TableCell>
                <TableCell className="text-muted-foreground">{when(lead.created_at)}</TableCell>
                <TableCell>
                  <Select
                    value={lead.status}
                    disabled={busy}
                    onValueChange={(v) =>
                      v && act(lead.id, () => setStatus(lead.id, String(v)), "Status updated")
                    }
                  >
                    <SelectTrigger size="sm" className="w-36">
                      <span className="flex items-center gap-2">
                        <span className={`h-2 w-2 rounded-full ${DOT[lead.status] ?? ""}`} />
                        <SelectValue />
                      </span>
                    </SelectTrigger>
                    <SelectContent>
                      {STATUSES.map((s) => (
                        <SelectItem key={s} value={s}>
                          {leadStatusLabel(s)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </TableCell>
                <TableCell className="text-right">
                  {lead.contact_id ? (
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-36 justify-center"
                      render={<Link href={`/contacts/${lead.contact_id}`} />}
                    >
                      View contact
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </Button>
                  ) : (
                    <Button
                      variant="default"
                      size="sm"
                      className="w-36 justify-center"
                      disabled={busy}
                      onClick={() =>
                        act(lead.id, () => convert(lead.id), "Contact created from lead")
                      }
                      title="Create a client contact from this lead and link them"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      Create contact
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </Card>
  );
}
