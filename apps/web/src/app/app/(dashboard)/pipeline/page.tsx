import { revalidatePath } from "next/cache";
import { api, type DealCreateInput } from "@/lib/api";
import { getCurrentUser } from "@/lib/session";
import PipelineBoard from "./PipelineBoard";

export const dynamic = "force-dynamic";

export default async function PipelinePage() {
  const user = await getCurrentUser();
  const orgId = user?.organizationId ?? "";
  const [deals, contacts, catalog, lenderList, productList] = await Promise.all([
    api.getDeals(orgId),
    api.getContacts(orgId),
    api.getSegments(),
    api.getLenders(orgId),
    api.getOptions(orgId, "deal_product"),
  ]);
  const lenderNames = lenderList.map((l) => l.name);
  const productNames = productList.map((p) => p.name);
  const contactOpts = contacts.map((c) => ({
    id: c.id,
    name: [c.first_name, c.last_name].filter(Boolean).join(" "),
  }));

  async function moveDeal(dealId: string, stage: string): Promise<boolean> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return false;
    const updated = await api.updateDealStage(u.organizationId, dealId, stage);
    revalidatePath("/pipeline");
    return updated !== null;
  }

  async function createDeal(data: DealCreateInput): Promise<boolean> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return false;
    const created = await api.createDeal(u.organizationId, data);
    revalidatePath("/pipeline");
    return created !== null;
  }

  async function createContact(
    data: { first_name: string; last_name?: string; email?: string; phone?: string },
  ): Promise<{ id: string; name: string } | null> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return null;
    const c = await api.createContact(u.organizationId, data);
    if (!c) return null;
    revalidatePath("/pipeline");
    return { id: c.id, name: [c.first_name, c.last_name].filter(Boolean).join(" ") };
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Deals</h1>
        <p className="text-muted-foreground text-sm">
          Drag a deal between stages to update it. {deals.length} active deal
          {deals.length === 1 ? "" : "s"}.
        </p>
      </div>
      <PipelineBoard
        initialDeals={deals}
        moveDeal={moveDeal}
        createDeal={createDeal}
        contacts={contactOpts}
        createContact={createContact}
        segments={catalog.segments}
        lenders={lenderNames}
        products={productNames}
      />
    </div>
  );
}
