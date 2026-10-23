import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { api } from "@/lib/api";
import { getTenantByKey } from "@/lib/tenant";
import PuckRender from "../../../PuckRender";
import SiteNav from "../../../SiteNav";
import * as pub from "../../../public-actions";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/sites/[domain]/team/[agent]/[slug]">): Promise<Metadata> {
  const { domain, agent, slug } = await params;
  const key = decodeURIComponent(domain);
  const [tenant, page] = await Promise.all([
    getTenantByKey(key),
    api.getTenantAgentPageBySlug(key, decodeURIComponent(agent), decodeURIComponent(slug)),
  ]);
  if (!tenant || !page) return { title: "Not found", robots: { index: false, follow: false } };
  return { title: `${page.title || page.slug} — ${tenant.name}`, robots: { index: true, follow: true } };
}

export default async function AgentExtraPage({ params }: PageProps<"/sites/[domain]/team/[agent]/[slug]">) {
  const { domain, agent, slug } = await params;
  const key = decodeURIComponent(domain);
  const agentSlug = decodeURIComponent(agent);
  const [tenant, page, agentSite, navPages] = await Promise.all([
    getTenantByKey(key),
    api.getTenantAgentPageBySlug(key, agentSlug, decodeURIComponent(slug)),
    api.getTenantAgentSite(key, agentSlug),
    api.listTenantAgentPages(key, agentSlug),
  ]);
  if (!tenant || !page || !agentSite) notFound();
  const base = `/team/${agentSlug}`;

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-4 py-12">
      <div className="flex flex-col gap-3">
        <Link href={base} className="text-primary text-sm hover:underline">
          ← {agentSite.name}
        </Link>
        <SiteNav pages={navPages} base={base} childSegment="" activeSlug={decodeURIComponent(slug)} />
      </div>
      <PuckRender
        data={page.data}
        linkBase={base}
        calc={{
          orgName: agentSite.name,
          payment: pub.calcPayment,
          landTransfer: pub.calcLandTransfer,
          gstRebate: pub.calcGstRebate,
          estimate: pub.estimate,
          capture: pub.captureLead.bind(null, tenant.id, "calculator"),
        }}
      />
      <footer className="text-muted-foreground border-t pt-6 text-center text-xs">
        {agentSite.name} · {agentSite.brokerage_name} · Powered by MortgagePine
      </footer>
    </main>
  );
}
