import Link from "next/link";
import { revalidatePath } from "next/cache";
import { api } from "@/lib/api";
import { getCurrentUser } from "@/lib/session";
import { cn } from "@/lib/utils";
import CalendarView from "./CalendarView";

export const dynamic = "force-dynamic";

const SCOPES = [
  { key: "upcoming", label: "Upcoming" },
  { key: "past", label: "Past" },
];

export default async function CalendarPage({ searchParams }: PageProps<"/app/calendar">) {
  const user = await getCurrentUser();
  const orgId = user?.organizationId ?? "";
  const sp = await searchParams;
  const view = typeof sp?.view === "string" && sp.view === "month" ? "month" : "agenda";
  const scope = typeof sp?.scope === "string" && sp.scope === "past" ? "past" : "upcoming";

  const [meetings, contacts, feed] = await Promise.all([
    api.getOrgMeetings(orgId, view === "month" ? "all" : scope),
    api.getContacts(orgId),
    api.getCalendarFeed(orgId),
  ]);
  const contactOpts = contacts.map((c) => ({
    id: c.id,
    first_name: c.first_name,
    last_name: c.last_name,
  }));

  async function schedule(
    contactId: string,
    data: { title: string; start_at: string; duration_minutes: number; location?: string },
  ): Promise<boolean> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return false;
    const res = await api.createMeeting(u.organizationId, contactId, data);
    revalidatePath("/calendar");
    return res !== null;
  }

  async function reschedule(
    id: string,
    data: { start_at: string; duration_minutes: number },
  ): Promise<boolean> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return false;
    const res = await api.updateMeeting(u.organizationId, id, data);
    revalidatePath("/calendar");
    return res !== null;
  }

  async function remove(id: string): Promise<boolean> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return false;
    const ok = await api.deleteMeeting(u.organizationId, id);
    revalidatePath("/calendar");
    return ok;
  }

  return (
    <div className="flex max-w-7xl flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Calendar</h1>
        <p className="text-muted-foreground text-sm">Your team&apos;s appointments.</p>
      </div>

      {view === "agenda" && (
        <div className="bg-muted/50 flex w-fit gap-1 rounded-lg p-1">
          {SCOPES.map((s) => (
            <Link
              key={s.key}
              href={`/calendar?scope=${s.key}`}
              className={cn(
                "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                s.key === scope
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {s.label}
            </Link>
          ))}
        </div>
      )}

      <CalendarView
        view={view}
        timezone={feed.timezone}
        meetings={meetings}
        contacts={contactOpts}
        feedUrl={feed.url}
        schedule={schedule}
        reschedule={reschedule}
        remove={remove}
      />
    </div>
  );
}
