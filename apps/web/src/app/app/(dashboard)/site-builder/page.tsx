import { redirect } from "next/navigation";
import type { Data } from "@puckeditor/core";
import { api } from "@/lib/api";
import { getCurrentUser } from "@/lib/session";
import SiteBuilder from "./SiteBuilder";

export const dynamic = "force-dynamic";

export default async function SiteBuilderPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const [pages, home] = await Promise.all([
    api.listSitePages(user.organizationId),
    api.getSitePage(user.organizationId, "home"),
  ]);

  async function loadPage(slug: string) {
    "use server";
    const u = await getCurrentUser();
    if (!u) return null;
    return api.getSitePage(u.organizationId, slug);
  }
  async function savePage(slug: string, data: Data): Promise<boolean> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return false;
    return (await api.saveSitePage(u.organizationId, slug, { data, published: true })) !== null;
  }
  async function createPage(title: string) {
    "use server";
    const u = await getCurrentUser();
    if (!u) return null;
    const res = await api.createSitePage(u.organizationId, { title });
    return res ? { id: res.id, slug: res.slug, title: res.title, published: res.published } : null;
  }
  async function deletePage(id: string): Promise<boolean> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return false;
    return api.deleteSitePage(u.organizationId, id);
  }

  return (
    <SiteBuilder
      initialPages={pages}
      home={home}
      loadPage={loadPage}
      savePage={savePage}
      createPage={createPage}
      deletePage={deletePage}
    />
  );
}
