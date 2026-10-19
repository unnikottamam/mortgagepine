import Link from "next/link";
import { ShieldAlert, ChevronLeft, ChevronRight } from "lucide-react";
import { api } from "@/lib/api";
import { getCurrentUser, requireRole } from "@/lib/session";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import AuditFilters from "./AuditFilters";
import ExportButton from "./ExportButton";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 50;

function when(iso: string) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
      });
}
const prettyAction = (a: string) =>
  a.replace(/[._]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

export default async function AuditPage({ searchParams }: PageProps<"/app/audit">) {
  const admin = await requireRole("ADMIN");
  if (!admin) {
    const user = await getCurrentUser();
    return (
      <div className="flex max-w-xl flex-col gap-3">
        <h1 className="text-2xl font-bold tracking-tight">Audit log</h1>
        <Card className="border-amber-300/60">
          <CardContent className="text-muted-foreground flex items-center gap-3 py-6 text-sm">
            <ShieldAlert className="h-5 w-5 text-amber-500" />
            {user
              ? "The audit log is available to owners and admins only."
              : "Please sign in to view the audit log."}
          </CardContent>
        </Card>
      </div>
    );
  }

  const sp = await searchParams;
  const action = typeof sp?.action === "string" ? sp.action : "";
  const actorId = typeof sp?.actor_id === "string" ? sp.actor_id : "";
  const page = Math.max(0, Number(typeof sp?.page === "string" ? sp.page : 0) || 0);

  const [data, users] = await Promise.all([
    api.getAudit(admin.organizationId, {
      action: action || undefined,
      actorId: actorId || undefined,
      limit: PAGE_SIZE,
      offset: page * PAGE_SIZE,
    }),
    api.getUsers(admin.organizationId),
  ]);

  async function exportCsv(): Promise<string | null> {
    "use server";
    const u = await requireRole("ADMIN");
    if (!u) return null;
    return api.getAuditCsv(u.organizationId, {
      action: action || undefined,
      actorId: actorId || undefined,
    });
  }

  const from = data.total === 0 ? 0 : page * PAGE_SIZE + 1;
  const to = Math.min(data.total, page * PAGE_SIZE + data.items.length);
  const qs = (p: number) => {
    const next = new URLSearchParams();
    if (action) next.set("action", action);
    if (actorId) next.set("actor_id", actorId);
    if (p > 0) next.set("page", String(p));
    const s = next.toString();
    return s ? `/audit?${s}` : "/audit";
  };

  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Audit log</h1>
        <p className="text-muted-foreground text-sm">
          Who did what across your organization. Retained for compliance.
        </p>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-4">
        <AuditFilters actions={data.actions} users={users} action={action} actorId={actorId} />
        <ExportButton load={exportCsv} />
      </div>

      {data.items.length === 0 ? (
        <Card className="text-muted-foreground border-dashed p-10 text-center text-sm">
          No audit events match these filters.
        </Card>
      ) : (
        <Card className="divide-border divide-y p-0">
          {data.items.map((e) => (
            <div key={e.id} className="flex flex-col gap-1 px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline">{prettyAction(e.action)}</Badge>
                <span className="text-sm">{e.summary}</span>
              </div>
              <div className="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs">
                <span>{when(e.created_at)}</span>
                <span>· {e.actor_email ?? "system"}</span>
                {e.ip && <span>· {e.ip}</span>}
              </div>
            </div>
          ))}
        </Card>
      )}

      <div className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground text-xs">
          {from}–{to} of {data.total}
        </span>
        <div className="flex gap-1">
          {page === 0 ? (
            <Button variant="outline" size="sm" disabled>
              <ChevronLeft className="h-4 w-4" /> Prev
            </Button>
          ) : (
            <Button variant="outline" size="sm" render={<Link href={qs(page - 1)} />}>
              <ChevronLeft className="h-4 w-4" /> Prev
            </Button>
          )}
          {to >= data.total ? (
            <Button variant="outline" size="sm" disabled>
              Next <ChevronRight className="h-4 w-4" />
            </Button>
          ) : (
            <Button variant="outline" size="sm" render={<Link href={qs(page + 1)} />}>
              Next <ChevronRight className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
