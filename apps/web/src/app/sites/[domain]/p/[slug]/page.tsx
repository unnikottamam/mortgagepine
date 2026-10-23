import type { CSSProperties } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { api } from "@/lib/api";
import { getTenantByKey } from "@/lib/tenant";
import PuckRender from "../../PuckRender";
import SiteNav from "../../SiteNav";
import * as pub from "../../public-actions";

export const dynamic = "force-dynamic";

function accentStyle(theme: Record<string, unknown> | null): CSSProperties | undefined {
  const a = theme && typeof theme.accent === "string" ? theme.accent : null;
  return a ? ({ ["--primary"]: a } as CSSProperties) : undefined;
}

export async function generateMetadata({ params }: PageProps<"/sites/[domain]/p/[slug]">): Promise<Metadata> {
  const { domain, slug } = await params;
  const key = decodeURIComponent(domain);
  const pageSlug = decodeURIComponent(slug);
  const resolved = await api.resolveHost(key);
  if (resolved?.agent_slug) {
    const page = await api.getTenantAgentPageBySlug(resolved.org_key, resolved.agent_slug, pageSlug);
    if (!page) return { title: "Not found", robots: { index: false, follow: false } };
    return { title: page.title || page.slug, robots: { index: true, follow: true } };
  }
  const [tenant, page] = await Promise.all([
    getTenantByKey(key),
    api.getTenantPageBySlug(key, pageSlug),
  ]);
  if (!tenant || !page) return { title: "Not found", robots: { index: false, follow: false } };
  return { title: `${page.title || page.slug} — ${tenant.name}`, robots: { index: true, follow: true } };
}

export default async function BrokeragePage({ params }: PageProps<"/sites/[domain]/p/[slug]">) {
  const { domain, slug } = await params;
  const key = decodeURIComponent(domain);
  const pageSlug = decodeURIComponent(slug);

  // Agent's own custom domain: /p/<slug> is the agent's extra page.
  const resolved = await api.resolveHost(key);
  if (resolved?.agent_slug) {
    const [site, page, navPages, org] = await Promise.all([
      api.getTenantAgentSite(resolved.org_key, resolved.agent_slug),
      api.getTenantAgentPageBySlug(resolved.org_key, resolved.agent_slug, pageSlug),
      api.listTenantAgentPages(resolved.org_key, resolved.agent_slug),
      getTenantByKey(resolved.org_key),
    ]);
    if (!site || !page || !org) notFound();
    return (
      <main style={accentStyle(site.theme)} className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-4 py-12">
        <div className="flex flex-col gap-3">
          <Link href="/" className="text-primary text-sm hover:underline">← {site.name}</Link>
          <SiteNav pages={navPages} base="" childSegment="/p" activeSlug={pageSlug} />
        </div>
        <PuckRender
          data={page.data}
          linkBase="/p"
          calc={{
            orgName: site.name,
            payment: pub.calcPayment,
            landTransfer: pub.calcLandTransfer,
            gstRebate: pub.calcGstRebate,
            estimate: pub.estimate,
            capture: pub.captureLead.bind(null, org.id, "calculator"),
          }}
        />
        <footer className="text-muted-foreground border-t pt-6 text-center text-xs">
          {site.name}{site.brokerage_name && ` · ${site.brokerage_name}`} · Powered by MortgagePine
        </footer>
      </main>
    );
  }

  const [tenant, page, pages, blogPosts] = await Promise.all([
    getTenantByKey(key),
    api.getTenantPageBySlug(key, pageSlug),
    api.listTenantPages(key),
    api.getTenantBlog(key),
  ]);
  if (!tenant || !page) notFound();

  return (
    <main style={accentStyle(tenant.theme)} className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-4 py-12">
      <div className="flex flex-col gap-3">
        <Link href="/" className="text-primary text-sm hover:underline">← {tenant.name}</Link>
        <SiteNav pages={pages} base="" activeSlug={decodeURIComponent(slug)} blogHref={blogPosts.length ? "/blog" : undefined} />
      </div>
      <PuckRender
        data={page.data}
        linkBase="/p"
        calc={{
          orgName: tenant.name,
          payment: pub.calcPayment,
          landTransfer: pub.calcLandTransfer,
          gstRebate: pub.calcGstRebate,
          estimate: pub.estimate,
          capture: pub.captureLead.bind(null, tenant.id, "calculator"),
        }}
      />
      <footer className="text-muted-foreground border-t pt-6 text-center text-xs">
        {tenant.legal_name || tenant.name}
        {tenant.license_number && ` · Licence #${tenant.license_number}`} · Powered by MortgagePine
      </footer>
    </main>
  );
}
