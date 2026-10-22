import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { IS_PROD } from "@/lib/config";

// Host-aware sitemap: each broker/marketing host advertises its own pages.
// (Single public page today; add blog-post URLs here when the blog ships.)
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const host = (await headers()).get("host") ?? "";
  if (!host) return [];
  const base = `${IS_PROD ? "https" : "http"}://${host}`;
  return [
    { url: base, lastModified: new Date(), changeFrequency: "weekly", priority: 1 },
  ];
}
