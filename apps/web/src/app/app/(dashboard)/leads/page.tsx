import Link from "next/link";
import { revalidatePath } from "next/cache";
import { api } from "@/lib/api";
import { getCurrentUser } from "@/lib/session";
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

export default async function LeadsPage({
  searchParams,
}: PageProps<"/app/leads">) {
  const user = await getCurrentUser();
  const orgId = user?.organizationId ?? "";
  const sp = await searchParams;
  const status = typeof sp?.status === "string" ? sp.status : "";
  const leads = await api.getLeads(orgId, status || undefined);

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

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold">Leads</h1>
        <p className="text-sm text-gray-500">
          Work incoming leads from your websites. {leads.length} shown.
        </p>
      </div>

      <nav className="flex flex-wrap gap-1 text-sm">
        {FILTERS.map((f) => {
          const active = f.key === status;
          return (
            <Link
              key={f.key || "all"}
              href={f.key ? `/leads?status=${f.key}` : "/leads"}
              className={`rounded-full px-3 py-1 ${
                active
                  ? "bg-blue-600 text-white"
                  : "border border-gray-200 hover:bg-gray-100 dark:border-gray-800 dark:hover:bg-gray-800"
              }`}
            >
              {f.label}
            </Link>
          );
        })}
      </nav>

      <LeadsInbox leads={leads} setStatus={setStatus} convert={convert} />
    </div>
  );
}
