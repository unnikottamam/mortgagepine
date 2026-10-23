import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { api } from "@/lib/api";
import { getTenantByKey } from "@/lib/tenant";
import { Card, CardContent } from "@/components/ui/card";
import SiteNav from "../SiteNav";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: PageProps<"/sites/[domain]/blog">): Promise<Metadata> {
  const { domain } = await params;
  const tenant = await getTenantByKey(decodeURIComponent(domain));
  if (!tenant) return { title: "Not found", robots: { index: false, follow: false } };
  return {
    title: `Blog — ${tenant.name}`,
    description: `Mortgage tips and updates from ${tenant.name}.`,
    robots: { index: true, follow: true },
  };
}

export default async function BlogIndex({ params }: PageProps<"/sites/[domain]/blog">) {
  const { domain } = await params;
  const key = decodeURIComponent(domain);
  const [tenant, posts, navPages] = await Promise.all([
    getTenantByKey(key),
    api.getTenantBlog(key),
    api.listTenantPages(key),
  ]);
  if (!tenant) notFound();

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-4 py-16">
      <div className="flex flex-col gap-3">
        <Link href="/" className="text-primary text-sm hover:underline">← {tenant.name}</Link>
        <SiteNav pages={navPages} base="" activeSlug="blog" blogHref="/blog" />
        <h1 className="text-3xl font-bold tracking-tight">Blog</h1>
      </div>
      {posts.length === 0 ? (
        <p className="text-muted-foreground">No posts yet.</p>
      ) : (
        <div className="flex flex-col gap-4">
          {posts.map((p) => (
            <Link key={p.id} href={`/blog/${p.slug}`}>
              <Card className="transition-colors hover:border-primary/40">
                <CardContent className="flex flex-col gap-1.5">
                  <h2 className="text-lg font-semibold">{p.title}</h2>
                  {p.excerpt && <p className="text-muted-foreground text-sm">{p.excerpt}</p>}
                  {p.published_at && (
                    <p className="text-muted-foreground text-xs">
                      {new Date(p.published_at).toLocaleDateString("en-CA", { year: "numeric", month: "long", day: "numeric" })}
                    </p>
                  )}
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </main>
  );
}
