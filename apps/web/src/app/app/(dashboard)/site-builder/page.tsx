import { redirect } from "next/navigation";
import type { Data } from "@puckeditor/core";
import { api } from "@/lib/api";
import { getCurrentUser } from "@/lib/session";
import SiteBuilder from "./SiteBuilder";

export const dynamic = "force-dynamic";

export default async function SiteBuilderPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const page = await api.getSitePage(user.organizationId);

  async function save(data: Data): Promise<boolean> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return false;
    const res = await api.saveSitePage(u.organizationId, { data, published: true });
    return res !== null;
  }

  return <SiteBuilder initialData={(page?.data as Data) ?? null} save={save} />;
}
