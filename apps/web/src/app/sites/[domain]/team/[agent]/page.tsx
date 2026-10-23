import type { CSSProperties } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { api } from "@/lib/api";
import { getTenantByKey } from "@/lib/tenant";
import PublicBlocks from "../../PublicBlocks";
import PuckRender from "../../PuckRender";
import SiteNav from "../../SiteNav";
import * as pub from "../../public-actions";

export const dynamic = "force-dynamic";

function accentStyle(theme: Record<string, unknown> | null): CSSProperties | undefined {
  const accent = theme && typeof theme.accent === "string" ? theme.accent : null;
  return accent ? ({ ["--primary"]: accent } as CSSProperties) : undefined;
}

export async function generateMetadata({
  params,
}: PageProps<"/sites/[domain]/team/[agent]">): Promise<Metadata> {
  const { domain, agent } = await params;
  const key = decodeURIComponent(domain);
  const [tenant, site] = await Promise.all([
    getTenantByKey(key),
    api.getTenantAgentSite(key, decodeURIComponent(agent)),
  ]);
  if (!tenant || !site) return { title: "Not found", robots: { index: false, follow: false } };
  return {
    title: `${site.name}${site.title ? `, ${site.title}` : ""} — ${tenant.name}`,
    description: site.headline ?? site.about ?? `${site.name} at ${tenant.name}.`,
    robots: { index: true, follow: true },
  };
}

export default async function AgentSitePage({ params }: PageProps<"/sites/[domain]/team/[agent]">) {
  const { domain, agent } = await params;
  const key = decodeURIComponent(domain);
  const agentSlug = decodeURIComponent(agent);
  const [tenant, site, builtPage, navPages] = await Promise.all([
    getTenantByKey(key),
    api.getTenantAgentSite(key, agentSlug),
    api.getTenantAgentPage(key, agentSlug),
    api.listTenantAgentPages(key, agentSlug),
  ]);
  if (!site || !tenant) notFound();
  const base = `/team/${agentSlug}`;
  const calc = {
    orgName: site.name,
    payment: pub.calcPayment,
    landTransfer: pub.calcLandTransfer,
    gstRebate: pub.calcGstRebate,
    estimate: pub.estimate,
    capture: pub.captureLead.bind(null, tenant.id, "calculator"),
  };

  return (
    <main style={accentStyle(site.theme)} className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-8 px-4 py-16">
      <div className="flex flex-col gap-3">
        <Link href="/team" className="text-primary text-sm hover:underline">← {site.brokerage_name}</Link>
        <SiteNav pages={navPages} base={base} childSegment="" activeSlug="home" />
      </div>
      <header className="flex items-start gap-4">
        {site.has_photo && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`/api/agent-photo/${site.user_id}`} alt={site.name}
            className="h-20 w-20 shrink-0 rounded-full border object-cover" />
        )}
        <div className="flex flex-col gap-1">
          <h1 className="text-3xl font-bold tracking-tight">{site.name}</h1>
          {site.title && <p className="text-primary font-medium">{site.title}</p>}
          {site.headline && <p className="text-muted-foreground text-lg">{site.headline}</p>}
        </div>
      </header>
      {site.about && <p className="text-muted-foreground whitespace-pre-wrap">{site.about}</p>}

      {builtPage ? <PuckRender data={builtPage.data} linkBase={base} calc={calc} /> : <PublicBlocks blocks={site.blocks} />}

      <footer className="text-muted-foreground flex flex-col gap-1 border-t pt-6 text-center text-xs">
        <p>
          {site.name}
          {site.nmls_id && ` · Licence #${site.nmls_id}`}
          {" · "}{site.brokerage_name}
          {site.brokerage_license && ` (Licence #${site.brokerage_license})`}
          {site.province && ` · ${site.province}`}
        </p>
        <p>Estimates are not an offer of credit or a lender approval. Powered by MortgagePine.</p>
      </footer>
    </main>
  );
}
