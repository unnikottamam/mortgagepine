import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { TreePine } from "lucide-react";
import { api } from "@/lib/api";
import { dealStageLabel } from "@/lib/labels";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import PortalChecklist from "./PortalChecklist";
import PortalGate from "./PortalGate";

export const dynamic = "force-dynamic";

const PORTAL_COOKIE = "mg_portal";

export default async function PortalPage({
  params,
  searchParams,
}: PageProps<"/app/portal/[token]">) {
  const { token } = await params;
  const sp = await searchParams;
  const session = (await cookies()).get(PORTAL_COOKIE)?.value;
  const view = session ? await api.getPortalMe(session) : null;

  // Not verified (no/expired session) → show the email sign-in gate.
  if (!view) {
    const info = await api.getPortalInfo(token);
    async function requestLink(): Promise<boolean> {
      "use server";
      return api.requestPortalLink(token);
    }
    return (
      <PortalGate
        orgName={info?.org_name ?? ""}
        emailMasked={info?.email_masked ?? null}
        hasEmail={info?.has_email ?? false}
        expired={sp?.expired !== undefined}
        requestLink={requestLink}
      />
    );
  }

  async function upload(itemId: string, formData: FormData): Promise<boolean> {
    "use server";
    const s = (await cookies()).get(PORTAL_COOKIE)?.value;
    if (!s) return false;
    const res = await api.portalUpload(s, itemId, formData);
    revalidatePath(`/app/portal/${token}`);
    return res !== null;
  }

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

      {view.deals.length === 0 ? (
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

      <footer className="text-muted-foreground text-center text-xs">Powered by MortgagePine</footer>
    </main>
  );
}
