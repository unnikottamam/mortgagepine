import type { CSSProperties } from "react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import type { QualificationInput, QualificationResult } from "@/lib/api";
import { api } from "@/lib/api";
import { IS_PROD } from "@/lib/config";
import { getTenantByKey } from "@/lib/tenant";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import PublicEstimator from "./PublicEstimator";
import PublicCalculators from "./PublicCalculators";
import PublicBlocks from "./PublicBlocks";
import PuckRender from "./PuckRender";
import StructuredData from "./StructuredData";
import SiteNav from "./SiteNav";
import ContactRequestForm from "./ContactRequestForm";
import BookingWidget from "./BookingWidget";
import AgentSiteBody from "./AgentSiteBody";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: PageProps<"/sites/[domain]">): Promise<Metadata> {
  const { domain } = await params;
  const key = decodeURIComponent(domain);
  const resolved = await api.resolveHost(key);
  if (resolved?.agent_slug) {
    const site = await api.getTenantAgentSite(resolved.org_key, resolved.agent_slug);
    if (!site) return { title: "Not found", robots: { index: false, follow: false } };
    return {
      title: `${site.name}${site.title ? `, ${site.title}` : ""}`,
      description: site.headline ?? site.about ?? `${site.name}, mortgage agent.`,
      robots: { index: true, follow: true },
    };
  }
  const tenant = await getTenantByKey(key);
  if (!tenant) return { title: "Not found", robots: { index: false, follow: false } };

  const host = (await headers()).get("host") ?? "";
  const url = host ? `${IS_PROD ? "https" : "http"}://${host}` : undefined;
  const title = `${tenant.name} — Mortgage broker`;
  const description =
    tenant.site_subheadline ||
    `Get a personalized mortgage quote and see what you can afford with ${tenant.name}.`;

  return {
    title,
    description,
    applicationName: tenant.name,
    alternates: url ? { canonical: url } : undefined,
    openGraph: {
      title: tenant.site_headline || title,
      description,
      url,
      siteName: tenant.name,
      type: "website",
      locale: "en_CA",
    },
    twitter: { card: "summary", title: tenant.site_headline || title, description },
    robots: { index: true, follow: true },
  };
}

export default async function TenantSite({ params }: PageProps<"/sites/[domain]">) {
  const { domain } = await params;
  const resolveKey = decodeURIComponent(domain);

  // An agent's own custom domain serves that agent's site at the root.
  const resolved = await api.resolveHost(resolveKey);
  if (resolved?.agent_slug) {
    const [site, builtPage, navPages, org] = await Promise.all([
      api.getTenantAgentSite(resolved.org_key, resolved.agent_slug),
      api.getTenantAgentPage(resolved.org_key, resolved.agent_slug),
      api.listTenantAgentPages(resolved.org_key, resolved.agent_slug),
      getTenantByKey(resolved.org_key),
    ]);
    if (!site || !org) notFound();
    return (
      <AgentSiteBody
        site={site}
        builtPage={builtPage}
        navPages={navPages}
        orgId={org.id}
        base=""
        childSegment="/p"
        activeSlug="home"
        brokerageBackHref={null}
      />
    );
  }

  const tenant = await getTenantByKey(decodeURIComponent(domain));
  if (!tenant) notFound();
  const orgId = tenant.id;
  const blocks = await api.getTenantBlocks(decodeURIComponent(domain));
  const builtPage = await api.getTenantPage(decodeURIComponent(domain));
  const navPages = await api.listTenantPages(decodeURIComponent(domain));
  const blogPosts = await api.getTenantBlog(decodeURIComponent(domain));
  const host = (await headers()).get("host") ?? "";
  const siteUrl = host ? `${IS_PROD ? "https" : "http"}://${host}` : undefined;
  const accent = tenant.theme && typeof tenant.theme.accent === "string" ? tenant.theme.accent : null;
  const accentStyle = accent ? ({ ["--primary"]: accent } as CSSProperties) : undefined;

  async function estimate(input: QualificationInput): Promise<QualificationResult | null> {
    "use server";
    return api.qualify(input);
  }

  type LeadInput = {
    name: string;
    email?: string;
    phone?: string;
    message?: string;
    co_applicants?: { name: string; email?: string; phone?: string }[];
    co_name?: string;
    co_email?: string;
    co_phone?: string;
  };

  async function captureEstimatorLead(lead: LeadInput): Promise<boolean> {
    "use server";
    const res = await api.createLead(orgId, { ...lead, source: "estimator" });
    return res !== null;
  }

  async function requestCallback(lead: LeadInput): Promise<boolean> {
    "use server";
    if (!lead.name?.trim()) return false;
    const res = await api.createLead(orgId, { ...lead, source: "website" });
    return res !== null;
  }

  async function calcPayment(input: {
    principal: number; annual_rate: number; amortization_years: number; frequency: string;
  }) {
    "use server";
    return api.calcPayment(input);
  }
  async function calcLandTransfer(input: {
    price: number; province?: string; first_time_buyer?: boolean; toronto?: boolean;
  }) {
    "use server";
    return api.calcLandTransfer(input);
  }
  async function calcGstRebate(input: { price: number; province?: string; first_time_buyer?: boolean }) {
    "use server";
    return api.calcGstRebate(input);
  }
  async function captureCalcLead(lead: LeadInput): Promise<boolean> {
    "use server";
    if (!lead.name?.trim()) return false;
    const res = await api.createLead(orgId, { ...lead, source: "calculator" });
    return res !== null;
  }

  async function loadSlots() {
    "use server";
    return api.getBookingSlots(orgId, 10);
  }

  async function book(data: {
    name: string;
    email: string;
    phone?: string;
    start_at: string;
    co_name?: string;
    co_email?: string;
    co_phone?: string;
  }): Promise<boolean> {
    "use server";
    const res = await api.book(orgId, data);
    return res !== null;
  }

  return (
    <main style={accentStyle} className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-8 px-4 py-16">
      <StructuredData tenant={tenant} url={siteUrl} />
      <SiteNav pages={navPages} base="" activeSlug="home" blogHref={blogPosts.length ? "/blog" : undefined} />
      <header className="flex flex-col gap-3">
        {tenant.has_logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={`/api/org-logo/${tenant.id}`}
            alt={tenant.name}
            className="h-14 w-auto max-w-[220px] object-contain"
          />
        ) : (
          <span className="bg-primary/10 text-primary w-fit rounded-full px-3 py-1 text-xs font-semibold">
            {tenant.name}
          </span>
        )}
        <h1 className="text-4xl font-bold tracking-tight">
          {tenant.site_headline || "Your mortgage, handled with care."}
        </h1>
        <p className="text-muted-foreground text-lg">
          {tenant.site_subheadline ||
            `See what you can afford in seconds, then get a personalized quote from ${tenant.name}.`}
        </p>
        {tenant.site_about && (
          <div className="flex items-start gap-4">
            {tenant.has_person_image && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={`/api/org-photo/${tenant.id}`}
                alt={tenant.name}
                className="h-20 w-20 shrink-0 rounded-full border object-cover"
              />
            )}
            <p className="text-muted-foreground whitespace-pre-wrap">{tenant.site_about}</p>
          </div>
        )}
      </header>

      <PublicEstimator
        orgName={tenant.name}
        estimate={estimate}
        capture={captureEstimatorLead}
      />

      <PublicCalculators
        orgName={tenant.name}
        payment={calcPayment}
        landTransfer={calcLandTransfer}
        gstRebate={calcGstRebate}
        capture={captureCalcLead}
      />

      {builtPage ? (
        <PuckRender
          data={builtPage.data}
          linkBase="/p"
          calc={{
            orgName: tenant.name,
            payment: calcPayment,
            landTransfer: calcLandTransfer,
            gstRebate: calcGstRebate,
            estimate,
            capture: captureCalcLead,
          }}
        />
      ) : (
        <PublicBlocks blocks={blocks} />
      )}

      <BookingWidget orgName={tenant.name} loadSlots={loadSlots} book={book} />

      <Card>
        <CardHeader>
          <CardTitle>Prefer to just talk?</CardTitle>
        </CardHeader>
        <CardContent>
          <ContactRequestForm submit={requestCallback} ctaLabel={tenant.site_cta ?? undefined} />
        </CardContent>
      </Card>

      <div className="flex justify-center gap-4 text-center">
        <a href="/team" className="text-primary text-sm font-medium hover:underline">
          Meet the team →
        </a>
        <a href="/blog" className="text-primary text-sm font-medium hover:underline">
          Read the blog →
        </a>
      </div>

      <footer className="text-muted-foreground flex flex-col gap-1 border-t pt-6 text-center text-xs">
        {(tenant.legal_name || tenant.license_number) && (
          <p>
            {tenant.legal_name || tenant.name}
            {tenant.license_number && ` · Licence #${tenant.license_number}`}
            {tenant.province && ` · ${tenant.province}`}
          </p>
        )}
        <p>
          Calculators are estimates, not an offer of credit or a lender approval.
          {" "}Powered by MortgagePine.
        </p>
      </footer>
    </main>
  );
}
