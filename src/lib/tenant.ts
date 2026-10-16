import "server-only";
import { db } from "@/lib/db";
import { ROOT_DOMAIN } from "@/lib/config";

/**
 * Resolve the tenant identifier from a request host.
 *  - "acme.mgeneral.app"  -> { subdomain: "acme" }
 *  - "acmemortgage.com"   -> { customDomain: "acmemortgage.com" }
 *  - "mgeneral.app"/"www" -> null (platform marketing site)
 *  - "app.mgeneral.app"   -> null (handled as the app, not a tenant)
 */
export function parseHost(
  host: string | null,
): { subdomain?: string; customDomain?: string } | null {
  if (!host) return null;
  const hostname = host.split(":")[0]; // strip port
  const root = ROOT_DOMAIN.split(":")[0];

  if (hostname === root || hostname === `www.${root}`) return null;
  if (hostname === `app.${root}`) return null;

  if (hostname.endsWith(`.${root}`)) {
    const subdomain = hostname.slice(0, -1 * (root.length + 1));
    if (!subdomain || subdomain === "www") return null;
    return { subdomain };
  }

  // Anything else is treated as a customer-mapped custom domain.
  return { customDomain: hostname };
}

export type Tenant = {
  id: string;
  name: string;
  slug: string;
  customDomain: string | null;
};

/**
 * Look up the organization by a tenant key (a subdomain slug or a custom-domain
 * host — what middleware puts in the /_sites/[domain] segment).
 * Resilient: returns null on any error (e.g. DB not yet configured).
 */
export async function getTenantByKey(key: string): Promise<Tenant | null> {
  try {
    const org = await db.organization.findFirst({
      where: { OR: [{ slug: key }, { customDomain: key }] },
      select: { id: true, name: true, slug: true, customDomain: true },
    });
    return org;
  } catch {
    return null;
  }
}

/** Look up the organization directly from a request host. */
export async function getTenantByHost(host: string | null): Promise<Tenant | null> {
  const parsed = parseHost(host);
  if (!parsed) return null;
  return getTenantByKey(parsed.subdomain ?? parsed.customDomain!);
}
