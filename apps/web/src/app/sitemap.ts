import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { api } from "@/lib/api";
import { IS_PROD, ROOT_DOMAIN } from "@/lib/config";

// Host-aware sitemap: each broker host advertises its home, blog index and
// published posts. The marketing/app hosts just list the home.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const host = (await headers()).get("host") ?? "";
  if (!host) return [];
  const base = `${IS_PROD ? "https" : "http"}://${host}`;
  const entries: MetadataRoute.Sitemap = [
    { url: base, lastModified: new Date(), changeFrequency: "weekly", priority: 1 },
  ];

  // Resolve the tenant key from the host (subdomain slug or custom domain).
  const hostname = host.split(":")[0].toLowerCase();
  const root = ROOT_DOMAIN.split(":")[0];
  const key = hostname.endsWith(`.${root}`) ? hostname.slice(0, -(root.length + 1)) : hostname;
  if (key && key !== "app" && key !== "www") {
    try {
      const posts = await api.getTenantBlog(key);
      if (posts.length) {
        entries.push({ url: `${base}/blog`, changeFrequency: "weekly", priority: 0.6 });
        for (const p of posts) {
          entries.push({
            url: `${base}/blog/${p.slug}`,
            lastModified: p.published_at ? new Date(p.published_at) : new Date(),
            changeFrequency: "monthly",
            priority: 0.5,
          });
        }
      }
    } catch {
      // ignore — sitemap still lists the home page
    }
  }
  return entries;
}
