import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { api } from "@/lib/api";
import { getTenantByKey } from "@/lib/tenant";
import { Card, CardContent } from "@/components/ui/card";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: PageProps<"/sites/[domain]/team">): Promise<Metadata> {
  const { domain } = await params;
  const tenant = await getTenantByKey(decodeURIComponent(domain));
  if (!tenant) return { title: "Not found", robots: { index: false, follow: false } };
  return { title: `Our team — ${tenant.name}`, robots: { index: true, follow: true } };
}

export default async function TeamIndex({ params }: PageProps<"/sites/[domain]/team">) {
  const { domain } = await params;
  const key = decodeURIComponent(domain);
  const tenant = await getTenantByKey(key);
  if (!tenant) notFound();
  const team = await api.getTenantTeam(key);

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-4 py-16">
      <div className="flex flex-col gap-1">
        <Link href="/" className="text-primary text-sm hover:underline">← {tenant.name}</Link>
        <h1 className="text-3xl font-bold tracking-tight">Our team</h1>
      </div>
      {team.length === 0 ? (
        <p className="text-muted-foreground">No agent pages yet.</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {team.map((a) => (
            <Link key={a.user_id} href={`/team/${a.slug}`}>
              <Card className="transition-colors hover:border-primary/40">
                <CardContent className="flex items-center gap-3">
                  {a.has_photo && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={`/api/agent-photo/${a.user_id}`} alt={a.name}
                      className="h-12 w-12 rounded-full border object-cover" />
                  )}
                  <div>
                    <p className="font-semibold">{a.name}</p>
                    {a.title && <p className="text-muted-foreground text-sm">{a.title}</p>}
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </main>
  );
}
