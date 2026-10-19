import "server-only";
import { api, type Tenant } from "@/lib/api";
import { ROOT_DOMAIN } from "@/lib/config";

export type { Tenant };

/**
 * Resolve the tenant key from a request host.
 *  - "acme.mortgagepine.com"  -> "acme"       (subdomain)
 *  - "acmemortgage.com"   -> "acmemortgage.com" (custom domain)
 *  - "mortgagepine.com"/"www"/"app.*" -> null (platform / app, not a tenant)
 */
export function tenantKeyFromHost(host: string | null): string | null {
  if (!host) return null;
  const hostname = host.split(":")[0];
  const root = ROOT_DOMAIN.split(":")[0];

  if (hostname === root || hostname === `www.${root}`) return null;
  if (hostname === `app.${root}`) return null;

  if (hostname.endsWith(`.${root}`)) {
    const subdomain = hostname.slice(0, -1 * (root.length + 1));
    if (!subdomain || subdomain === "www") return null;
    return subdomain;
  }
  return hostname; // custom domain
}

/** Look up the organization by tenant key via the API. */
export function getTenantByKey(key: string): Promise<Tenant | null> {
  return api.getTenantByKey(key);
}

/** Look up the organization directly from a request host. */
export async function getTenantByHost(host: string | null): Promise<Tenant | null> {
  const key = tenantKeyFromHost(host);
  if (!key) return null;
  return getTenantByKey(key);
}
