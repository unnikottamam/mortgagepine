import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { api } from "@/lib/api";
import { getTenantByKey } from "@/lib/tenant";
import AgentSiteBody from "../../AgentSiteBody";

export const dynamic = "force-dynamic";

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

  return (
    <AgentSiteBody
      site={site}
      builtPage={builtPage}
      navPages={navPages}
      orgId={tenant.id}
      base={`/team/${agentSlug}`}
      childSegment=""
      activeSlug="home"
      brokerageBackHref="/team"
    />
  );
}
