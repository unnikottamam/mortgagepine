import Link from "next/link";
import { revalidatePath } from "next/cache";
import { api } from "@/lib/api";
import { getCurrentUser } from "@/lib/session";
import { cn } from "@/lib/utils";
import LeadsInbox from "./LeadsInbox";
import AddLead from "./AddLead";

export const dynamic = "force-dynamic";

const FILTERS: { key: string; label: string }[] = [
  { key: "", label: "All" },
  { key: "NEW", label: "New" },
  { key: "CONTACTED", label: "Contacted" },
  { key: "QUALIFIED", label: "Qualified" },
  { key: "CONVERTED", label: "Converted" },
  { key: "LOST", label: "Lost" },
];

export default async function LeadsPage({ searchParams }: PageProps<"/app/leads">) {
  const user = await getCurrentUser();
  const orgId = user?.organizationId ?? "";
  const isAdmin = user?.role === "OWNER" || user?.role === "ADMIN";
  const sp = await searchParams;
  const status = typeof sp?.status === "string" ? sp.status : "";
  const unassigned = isAdmin && sp?.unassigned === "1";
  const [leads, users] = await Promise.all([
    api.getLeads(orgId, status || undefined, unassigned),
    api.getUsers(orgId),
  ]);

  async function createLead(data: {
    name: string;
    email?: string;
    phone?: string;
    message?: string;
  }): Promise<boolean> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return false;
    const res = await api.createLead(u.organizationId, { ...data, source: "manual" });
    // Default owner = the agent who added it.
    if (res?.id) await api.assignLead(u.organizationId, res.id, u.id);
    revalidatePath("/leads");
    return res !== null;
  }

  async function setStatus(leadId: string, next: string): Promise<boolean> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return false;
    const res = await api.updateLeadStatus(u.organizationId, leadId, next);
    revalidatePath("/leads");
    return res !== null;
  }

  async function convert(leadId: string): Promise<boolean> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return false;
    const res = await api.convertLead(u.organizationId, leadId);
    revalidatePath("/leads");
    return res !== null;
  }

  async function assign(leadId: string, assigneeId: string | null): Promise<boolean> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return false;
    const res = await api.assignLead(u.organizationId, leadId, assigneeId);
    revalidatePath("/leads");
    return res !== null;
  }

  return (
    <div className="flex max-w-7xl flex-col gap-6">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Leads</h1>
          <p className="text-muted-foreground text-sm">
            {isAdmin
              ? "All incoming inquiries across your team."
              : "Your assigned inquiries from your websites."}
          </p>
        </div>
        <AddLead create={createLead} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="bg-muted/50 flex w-fit flex-wrap gap-1 rounded-lg p-1">
          {FILTERS.map((f) => {
            const active = f.key === status && !unassigned;
            return (
              <Link
                key={f.key || "all"}
                href={f.key ? `/leads?status=${f.key}` : "/leads"}
                className={cn(
                  "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {f.label}
              </Link>
            );
          })}
        </div>
        {isAdmin && (
          <Link
            href="/leads?unassigned=1"
            className={cn(
              "rounded-md border px-3 py-1.5 text-sm font-medium transition-colors",
              unassigned
                ? "border-amber-500 bg-amber-500/10 text-amber-700 dark:text-amber-400"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            Unassigned
          </Link>
        )}
      </div>

      <LeadsInbox
        leads={leads}
        users={users}
        isAdmin={isAdmin}
        setStatus={setStatus}
        convert={convert}
        assign={assign}
      />
    </div>
  );
}
