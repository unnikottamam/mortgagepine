import type { Tenant } from "@/lib/api";

// Emit schema.org JSON-LD for the broker so search engines can show rich
// results (a FinancialService / local business with licence + social links).
export default function StructuredData({ tenant, url }: { tenant: Tenant; url?: string }) {
  const sameAs = [
    tenant.social_website,
    tenant.social_linkedin,
    tenant.social_facebook,
    tenant.social_instagram,
    tenant.social_twitter,
  ].filter((v): v is string => !!v);

  const data: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "FinancialService",
    name: tenant.legal_name || tenant.name,
    description:
      tenant.site_subheadline ||
      `Mortgage brokerage services from ${tenant.name}.`,
    ...(url ? { url } : {}),
    ...(url && tenant.has_logo ? { image: `${url}/api/org-logo/${tenant.id}` } : {}),
    ...(tenant.province ? { areaServed: { "@type": "AdministrativeArea", name: tenant.province } } : {}),
    ...(sameAs.length ? { sameAs } : {}),
    ...(tenant.license_number
      ? {
          identifier: {
            "@type": "PropertyValue",
            name: "Brokerage licence",
            value: tenant.license_number,
          },
        }
      : {}),
  };

  return (
    <script
      type="application/ld+json"
      // JSON.stringify output is safe to inline; no user HTML.
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
    />
  );
}
