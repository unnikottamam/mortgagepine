import { notFound } from "next/navigation";
import { revalidatePath } from "next/cache";
import { TreePine } from "lucide-react";
import { api } from "@/lib/api";
import { dealStageLabel } from "@/lib/labels";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import PortalChecklist from "./PortalChecklist";

export const dynamic = "force-dynamic";

export default async function PortalPage({ params }: PageProps<"/app/portal/[token]">) {
  const { token } = await params;
  const view = await api.getPortalView(token);
  if (!view) notFound();

  async function upload(itemId: string, formData: FormData): Promise<boolean> {
    "use server";
    const res = await api.portalUpload(token, itemId, formData);
    revalidatePath(`/app/portal/${token}`);
    return res !== null;
  }

  const hasDeals = view.deals.length > 0;

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-4 py-10">
      <header className="flex flex-col gap-2">
        <span className="text-primary flex items-center gap-1.5 text-sm font-semibold">
          <TreePine className="h-4 w-4" /> {view.org_name}
        </span>
        <h1 className="text-2xl font-bold tracking-tight">
          Welcome{view.contact_first_name ? `, ${view.contact_first_name}` : ""}
        </h1>
        <p className="text-muted-foreground text-sm">
          Track your application and upload the documents your broker needs. Your files are sent
          securely.
        </p>
      </header>

      {!hasDeals ? (
        <Card>
          <CardContent className="text-muted-foreground py-8 text-center text-sm">
            There&apos;s nothing to do here yet. Your broker will add your application and document
            requests soon.
          </CardContent>
        </Card>
      ) : (
        view.deals.map((deal, i) => (
          <Card key={deal.deal_id}>
            <CardHeader className="flex-row items-center justify-between gap-2 space-y-0">
              <CardTitle className="text-base">
                {view.deals.length > 1 ? `Application ${i + 1}` : "Your application"}
                {deal.product ? ` · ${deal.product}` : ""}
              </CardTitle>
              <Badge variant="secondary">{dealStageLabel(deal.stage)}</Badge>
            </CardHeader>
            <CardContent>
              {deal.items.length === 0 ? (
                <p className="text-muted-foreground text-sm">No documents requested yet.</p>
              ) : (
                <PortalChecklist items={deal.items} upload={upload} />
              )}
            </CardContent>
          </Card>
        ))
      )}

      <footer className="text-muted-foreground text-center text-xs">
        Powered by MortgagePine
      </footer>
    </main>
  );
}
