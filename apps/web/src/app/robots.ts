import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { IS_PROD } from "@/lib/config";

// Host-aware: public broker/marketing sites are indexable; the agent workspace
// (/app) and login are not. Points crawlers at this host's sitemap.
export default async function robots(): Promise<MetadataRoute.Robots> {
  const host = (await headers()).get("host") ?? "";
  const base = host ? `${IS_PROD ? "https" : "http"}://${host}` : "";
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/app", "/login"] },
    ...(base ? { sitemap: `${base}/sitemap.xml` } : {}),
  };
}
