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
  const [tenant, page] = await Promise.all([
    getTenantByKey(key),
    api.getTenantPageBySlug(key, decodeURIComponent(slug)),
  ]);
  if (!tenant || !page) return { title: "Not found", robots: { index: false, follow: false } };
  return { title: `${page.title || page.slug} — ${tenant.name}`, robots: { index: true, follow: true } };
}

export default async function BrokeragePage({ params }: PageProps<"/sites/[domain]/p/[slug]">) {
  const { domain, slug } = await params;
  const key = decodeURIComponent(domain);
  const [tenant, page, pages, blogPosts] = await Promise.all([
    getTenantByKey(key),
    api.getTenantPageBySlug(key, decodeURIComponent(slug)),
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
