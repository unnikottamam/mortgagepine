import Link from "next/link";
import {
  Inbox,
  Users,
  Columns3,
  CheckSquare,
  ArrowRight,
  CalendarClock,
  CircleDot,
  TrendingUp,
  DollarSign,
  Banknote,
  MapPin,
} from "lucide-react";
import { api } from "@/lib/api";
import { formatPhoneCA } from "@/lib/format";
import { activityTypeLabel } from "@/lib/labels";
import { getCurrentUser } from "@/lib/session";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const dynamic = "force-dynamic";

const money = new Intl.NumberFormat("en-CA", {
  style: "currency",
  currency: "CAD",
  maximumFractionDigits: 0,
});

function dueMeta(iso: string | null) {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const day = new Date(d);
  day.setHours(0, 0, 0, 0);
  const label = d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  if (day < today) return { label: `${label} · overdue`, tone: "text-destructive" };
  if (day.getTime() === today.getTime())
    return { label: `${label} · today`, tone: "text-amber-600 dark:text-amber-400" };
  return { label, tone: "text-muted-foreground" };
}

function timeAgo(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const diff = Date.now() - d.getTime();
  const days = Math.floor(diff / 86400000);
  if (days <= 0) return "today";
  if (days === 1) return "1d ago";
  if (days < 30) return `${days}d ago`;
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function whenShort(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const day = new Date(d);
  day.setHours(0, 0, 0, 0);
  const diffDays = Math.round((day.getTime() - today.getTime()) / 86400000);
  const time = d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  if (diffDays === 0) return `Today · ${time}`;
  if (diffDays === 1) return `Tomorrow · ${time}`;
  return `${d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })} · ${time}`;
}

export default async function DashboardPage() {
  const user = await getCurrentUser();
  const orgId = user?.organizationId ?? "";
  const [stats, reports, openTasks, newLeads, meetings, activities] = await Promise.all([
    api.getDashboardStats(orgId),
    api.getReports(orgId),
    api.getTasks(orgId, "open"),
    api.getLeads(orgId, "NEW"),
    api.getOrgMeetings(orgId, "upcoming"),
    api.getRecentActivities(orgId, 6),
  ]);

  const tiles = [
    { label: "New leads", value: stats.leads, icon: Inbox, href: "/leads?status=NEW" },
    { label: "Contacts", value: stats.contacts, icon: Users, href: "/contacts" },
    { label: "Open deals", value: stats.open_deals, icon: Columns3, href: "/pipeline" },
    { label: "Open tasks", value: stats.open_tasks, icon: CheckSquare, href: "/tasks" },
  ];

  const pipeline = [
    {
      label: "Open pipeline",
      value: money.format(reports.open_pipeline_value),
      sub: `~${money.format(reports.pipeline_commission)} commission`,
      icon: TrendingUp,
      href: "/pipeline",
    },
    {
      label: "Funded commission",
      value: money.format(reports.estimated_commission),
      sub: `${money.format(reports.funded_volume)} funded · ${reports.funded_count} deals`,
      icon: DollarSign,
      href: "/reports",
    },
    {
      label: "Conversion",
      value: `${Math.round(reports.conversion_rate * 100)}%`,
      sub: `${reports.converted_count}/${reports.lead_count} leads converted`,
      icon: Banknote,
      href: "/reports",
    },
  ];

  const topTasks = openTasks.slice(0, 6);
  const topLeads = newLeads.slice(0, 6);
  const topMeetings = meetings.slice(0, 5);

  return (
    <div className="flex max-w-7xl flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          Welcome back{user?.name ? `, ${user.name.split(" ")[0]}` : ""}
        </h1>
        <p className="text-muted-foreground text-sm">
          Here&apos;s what needs your attention today.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {tiles.map(({ label, value, icon: Icon, href }) => (
          <Link key={label} href={href} className="group">
            <Card className="hover:border-primary/40 transition-colors">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-muted-foreground text-sm font-medium">{label}</CardTitle>
                <Icon className="text-muted-foreground group-hover:text-primary h-4 w-4 transition-colors" />
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold">{value}</div>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      {/* Pipeline & commission snapshot */}
      <div className="grid gap-4 sm:grid-cols-3">
        {pipeline.map(({ label, value, sub, icon: Icon, href }) => (
          <Link key={label} href={href} className="group">
            <Card className="hover:border-primary/40 h-full transition-colors">
              <CardContent className="flex flex-col gap-1 py-4">
                <span className="text-muted-foreground flex items-center gap-1.5 text-xs font-medium">
                  <Icon className="h-3.5 w-3.5" /> {label}
                </span>
                <span className="text-2xl font-bold tracking-tight">{value}</span>
                <span className="text-muted-foreground text-xs">{sub}</span>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Tasks needing attention */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">Needs attention</CardTitle>
            <Link href="/tasks" className="text-primary text-xs hover:underline">
              All tasks
            </Link>
          </CardHeader>
          <CardContent>
            {topTasks.length === 0 ? (
              <p className="text-muted-foreground text-sm">You&apos;re all caught up. 🎉</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {topTasks.map((t) => {
                  const meta = dueMeta(t.due_at);
                  return (
                    <li key={t.id} className="flex items-start gap-2 text-sm">
                      <CircleDot className="text-muted-foreground mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate">{t.title}</p>
                        <div className="mt-0.5 flex items-center gap-2 text-xs">
                          {meta && (
                            <span className={cn("flex items-center gap-1", meta.tone)}>
                              <CalendarClock className="h-3 w-3" />
                              {meta.label}
                            </span>
                          )}
                          {t.contact_name && (
                            <span className="text-muted-foreground">{t.contact_name}</span>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        {/* Upcoming appointments */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">Upcoming appointments</CardTitle>
            <Link href="/calendar" className="text-primary text-xs hover:underline">
              Calendar
            </Link>
          </CardHeader>
          <CardContent>
            {topMeetings.length === 0 ? (
              <p className="text-muted-foreground text-sm">No appointments scheduled.</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {topMeetings.map((m) => (
                  <li key={m.id} className="flex items-start gap-2 text-sm">
                    <CalendarClock className="text-muted-foreground mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{m.title}</p>
                      <div className="text-muted-foreground mt-0.5 flex flex-wrap items-center gap-x-2 text-xs">
                        <span>{whenShort(m.start_at)}</span>
                        <Link href={`/contacts/${m.contact_id}`} className="hover:text-primary">
                          {m.contact_name}
                        </Link>
                        {m.location && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3 w-3" />
                            {m.location}
                          </span>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* New leads */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">New leads</CardTitle>
            <Link href="/leads" className="text-primary text-xs hover:underline">
              Inbox
            </Link>
          </CardHeader>
          <CardContent>
            {topLeads.length === 0 ? (
              <p className="text-muted-foreground text-sm">No new leads right now.</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {topLeads.map((l) => (
                  <li key={l.id} className="flex items-center justify-between gap-2 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{l.name ?? "Unknown"}</p>
                      <p className="text-muted-foreground truncate text-xs">
                        {l.email ?? (l.phone ? formatPhoneCA(l.phone) : "—")}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {l.source && <Badge variant="secondary">{l.source}</Badge>}
                      <span className="text-muted-foreground text-xs">{timeAgo(l.created_at)}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {topLeads.length > 0 && (
              <Link
                href="/leads?status=NEW"
                className="text-primary mt-4 inline-flex items-center gap-1 text-xs hover:underline"
              >
                Work the inbox <ArrowRight className="h-3 w-3" />
              </Link>
            )}
          </CardContent>
        </Card>

        {/* Recent activity */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Recent activity</CardTitle>
          </CardHeader>
          <CardContent>
            {activities.length === 0 ? (
              <p className="text-muted-foreground text-sm">No activity logged yet.</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {activities.map((a) => (
                  <li key={a.id} className="flex items-start justify-between gap-2 text-sm">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="shrink-0">
                          {activityTypeLabel(a.type)}
                        </Badge>
                        <Link
                          href={`/contacts/${a.contact_id}`}
                          className="truncate font-medium hover:text-primary"
                        >
                          {a.contact_name}
                        </Link>
                      </div>
                      {a.body && <p className="text-muted-foreground mt-0.5 line-clamp-2">{a.body}</p>}
                    </div>
                    <span className="text-muted-foreground shrink-0 text-xs">
                      {timeAgo(a.created_at)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
