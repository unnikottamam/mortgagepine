import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { api } from "@/lib/api";
import { getTenantByKey } from "@/lib/tenant";
import PuckRender from "../../PuckRender";

export const dynamic = "force-dynamic";

function hasBlocks(data: Record<string, unknown> | null | undefined): boolean {
  return Array.isArray(data?.content) && (data.content as unknown[]).length > 0;
}

export async function generateMetadata({
  params,
}: PageProps<"/sites/[domain]/blog/[slug]">): Promise<Metadata> {
  const { domain, slug } = await params;
  const key = decodeURIComponent(domain);
  const [tenant, post] = await Promise.all([
    getTenantByKey(key),
    api.getTenantBlogPost(key, decodeURIComponent(slug)),
  ]);
  if (!tenant || !post) return { title: "Not found", robots: { index: false, follow: false } };
  return {
    title: `${post.title} — ${tenant.name}`,
    description: post.excerpt ?? `A post from ${tenant.name}.`,
    openGraph: { title: post.title, description: post.excerpt ?? undefined, type: "article" },
    robots: { index: true, follow: true },
  };
}

export default async function BlogPostPage({ params }: PageProps<"/sites/[domain]/blog/[slug]">) {
  const { domain, slug } = await params;
  const key = decodeURIComponent(domain);
  const post = await api.getTenantBlogPost(key, decodeURIComponent(slug));
  if (!post) notFound();

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-4 py-16">
      <Link href="/blog" className="text-primary text-sm hover:underline">← Blog</Link>
      <article className="flex flex-col gap-4">
        <header className="flex flex-col gap-1">
          <h1 className="text-3xl font-bold tracking-tight">{post.title}</h1>
          {post.published_at && (
            <p className="text-muted-foreground text-sm">
              {new Date(post.published_at).toLocaleDateString("en-CA", { year: "numeric", month: "long", day: "numeric" })}
            </p>
          )}
        </header>
        {hasBlocks(post.data) ? (
          <PuckRender data={post.data as Record<string, unknown>} linkBase="/p" />
        ) : (
          post.body.split(/\n{2,}/).map((para, i) => (
            <p key={i} className="whitespace-pre-wrap leading-relaxed">{para}</p>
          ))
        )}
      </article>
    </main>
  );
}
