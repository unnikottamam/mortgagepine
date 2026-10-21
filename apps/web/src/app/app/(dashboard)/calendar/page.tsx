import { revalidatePath } from "next/cache";
import { api } from "@/lib/api";
import { getCurrentUser } from "@/lib/session";
import CalendarView from "./CalendarView";

export const dynamic = "force-dynamic";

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

  async function createContact(
    data: { first_name: string; last_name?: string; email?: string; phone?: string },
  ): Promise<{ id: string; name: string } | null> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return null;
    const c = await api.createContact(u.organizationId, data);
    if (!c) return null;
    revalidatePath("/calendar");
    return { id: c.id, name: [c.first_name, c.last_name].filter(Boolean).join(" ") };
  }

  return (
    <div className="flex max-w-7xl flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Calendar</h1>
        <p className="text-muted-foreground text-sm">Your team&apos;s appointments.</p>
      </div>

      <CalendarView
        view={view}
        scope={scope}
        timezone={feed.timezone}
        meetings={meetings}
        contacts={contactOpts}
        feedUrl={feed.url}
        schedule={schedule}
        reschedule={reschedule}
        remove={remove}
        createContact={createContact}
      />
    </div>
  );
}
