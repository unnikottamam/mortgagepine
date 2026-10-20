import type { MetadataRoute } from "next";
import { IS_PROD, ROOT_DOMAIN } from "@/lib/config";

const base = `${IS_PROD ? "https" : "http"}://${ROOT_DOMAIN}`;

// Public marketing + tenant sites are crawlable; the agent app is private
// (behind auth and marked noindex per-page). Robots rules are host-agnostic.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/api/"] }],
    sitemap: `${base}/sitemap.xml`,
  };
}
