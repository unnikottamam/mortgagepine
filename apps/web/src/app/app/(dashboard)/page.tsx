import Link from "next/link";
import { Inbox, Users, Columns3, CheckSquare, ArrowRight } from "lucide-react";
import { api } from "@/lib/api";
import { getCurrentUser } from "@/lib/session";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const user = await getCurrentUser();
  const stats = await api.getDashboardStats(user?.organizationId ?? "");

  const tiles = [
    { label: "New leads", value: stats.leads, icon: Inbox, href: "/leads?status=NEW" },
    { label: "Contacts", value: stats.contacts, icon: Users, href: "/contacts" },
    { label: "Open deals", value: stats.open_deals, icon: Columns3, href: "/pipeline" },
    { label: "Open tasks", value: stats.open_tasks, icon: CheckSquare, href: "/tasks" },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          Welcome back{user?.name ? `, ${user.name.split(" ")[0]}` : ""}
        </h1>
        <p className="text-muted-foreground text-sm">
          Here&apos;s what&apos;s happening in your pipeline.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {tiles.map(({ label, value, icon: Icon, href }) => (
          <Link key={label} href={href} className="group">
            <Card className="transition-colors hover:border-primary/40">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-muted-foreground text-sm font-medium">
                  {label}
                </CardTitle>
                <Icon className="text-muted-foreground group-hover:text-primary h-4 w-4 transition-colors" />
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold">{value}</div>
                <div className="text-muted-foreground mt-1 flex items-center gap-1 text-xs opacity-0 transition-opacity group-hover:opacity-100">
                  View <ArrowRight className="h-3 w-3" />
                </div>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Getting started</CardTitle>
        </CardHeader>
        <CardContent className="text-muted-foreground flex flex-col gap-2 text-sm">
          <p>• Work incoming inquiries in the <Link href="/leads" className="text-primary underline-offset-4 hover:underline">Leads inbox</Link>.</p>
          <p>• Move deals through stages on the <Link href="/pipeline" className="text-primary underline-offset-4 hover:underline">Pipeline board</Link>.</p>
          <p>• Track conversations on each <Link href="/contacts" className="text-primary underline-offset-4 hover:underline">Contact&apos;s timeline</Link>.</p>
        </CardContent>
      </Card>
    </div>
  );
}
