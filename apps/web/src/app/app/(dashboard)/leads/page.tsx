import Link from "next/link";
import { revalidatePath } from "next/cache";
import { api } from "@/lib/api";
import { getCurrentUser } from "@/lib/session";
import { cn } from "@/lib/utils";
import LeadsInbox from "./LeadsInbox";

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
  const sp = await searchParams;
  const status = typeof sp?.status === "string" ? sp.status : "";
  const [leads, users] = await Promise.all([
    api.getLeads(orgId, status || undefined),
    api.getUsers(orgId),
  ]);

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
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Leads</h1>
        <p className="text-muted-foreground text-sm">
          Work incoming inquiries from your websites.
        </p>
      </div>

      <div className="bg-muted/50 flex w-fit flex-wrap gap-1 rounded-lg p-1">
        {FILTERS.map((f) => {
          const active = f.key === status;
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

      <LeadsInbox
        leads={leads}
        users={users}
        setStatus={setStatus}
        convert={convert}
        assign={assign}
      />
    </div>
  );
}
