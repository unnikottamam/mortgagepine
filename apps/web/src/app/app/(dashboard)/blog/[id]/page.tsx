import { notFound, redirect } from "next/navigation";
import type { Data } from "@puckeditor/core";
import { api } from "@/lib/api";
import { getCurrentUser } from "@/lib/session";
import PostBuilder from "./PostBuilder";

export const dynamic = "force-dynamic";

export default async function BlogPostBuilderPage({ params }: PageProps<"/app/blog/[id]">) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const post = await api.getBlogPost(user.organizationId, id);
  if (!post) notFound();

  async function save(data: Data): Promise<boolean> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return false;
    return (await api.updateBlogPost(u.organizationId, id, { data })) !== null;
  }

  return (
    <PostBuilder
      title={post.title}
      initialData={(post.data as Data) ?? null}
      save={save}
    />
  );
}
