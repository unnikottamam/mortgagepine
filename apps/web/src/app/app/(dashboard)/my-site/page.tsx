import { redirect } from "next/navigation";
import type { Data } from "@puckeditor/core";
import { api } from "@/lib/api";
import { getCurrentUser } from "@/lib/session";
import SiteBuilder from "../site-builder/SiteBuilder";

export const dynamic = "force-dynamic";

export default async function MySiteBuilderPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const profile = await api.getMyProfile();
  if (!profile?.branding_enabled) {
    return (
      <div className="max-w-xl">
        <h1 className="text-2xl font-bold tracking-tight">My website</h1>
        <p className="text-muted-foreground mt-2 text-sm">
          Your brokerage hasn&apos;t enabled individual agent sites yet. An admin can turn this on
          in Brokerage settings.
        </p>
      </div>
    );
  }
  const [pages, home] = await Promise.all([api.listMySitePages(), api.getMySitePage("home")]);

  async function loadPage(slug: string) {
    "use server";
    return api.getMySitePage(slug);
  }
  async function savePage(slug: string, data: Data): Promise<boolean> {
    "use server";
    return (await api.saveMySitePage(slug, { data, published: true })) !== null;
  }
  async function createPage(title: string) {
    "use server";
    const res = await api.createMySitePage({ title });
    return res ? { id: res.id, slug: res.slug, title: res.title, published: res.published } : null;
  }
  async function deletePage(id: string): Promise<boolean> {
    "use server";
    return api.deleteMySitePage(id);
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
