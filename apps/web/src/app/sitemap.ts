import type { MetadataRoute } from "next";
import { IS_PROD, ROOT_DOMAIN } from "@/lib/config";

const base = `${IS_PROD ? "https" : "http"}://${ROOT_DOMAIN}`;

// Marketing site sitemap. Per-broker tenant sites are single landing pages
// served on their own hostnames; their SEO is driven by per-page metadata.
export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: `${base}/`, changeFrequency: "weekly", priority: 1 }];
}
