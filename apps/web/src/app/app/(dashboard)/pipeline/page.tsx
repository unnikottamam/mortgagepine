import { revalidatePath } from "next/cache";
import { api } from "@/lib/api";
import { getCurrentUser } from "@/lib/session";
import PipelineBoard from "./PipelineBoard";

export const dynamic = "force-dynamic";

export default async function PipelinePage() {
  const user = await getCurrentUser();
  const orgId = user?.organizationId ?? "";
  const deals = await api.getDeals(orgId);

  async function moveDeal(dealId: string, stage: string): Promise<boolean> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return false;
    const updated = await api.updateDealStage(u.organizationId, dealId, stage);
    revalidatePath("/pipeline");
    return updated !== null;
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Pipeline</h1>
        <p className="text-muted-foreground text-sm">
          Drag a deal between stages to update it. {deals.length} active deal
          {deals.length === 1 ? "" : "s"}.
        </p>
      </div>
      <PipelineBoard initialDeals={deals} moveDeal={moveDeal} />
    </div>
  );
}
