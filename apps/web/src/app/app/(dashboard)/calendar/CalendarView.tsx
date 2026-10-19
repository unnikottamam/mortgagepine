"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CalendarPlus, CalendarDays, Trash2, Pencil, MapPin } from "lucide-react";
import type { ContactRow, MeetingRow } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const DURATIONS = [
  { v: "30", l: "30 min" },
  { v: "60", l: "1 hour" },
  { v: "90", l: "90 min" },
];

const dayFmt = new Intl.DateTimeFormat(undefined, {
  weekday: "short",
  month: "short",
  day: "numeric",
});
const timeFmt = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });

function dayKey(iso: string) {
  return iso.slice(0, 10);
}

export default function CalendarView({
  meetings,
  contacts,
  feedUrl,
  schedule,
  reschedule,
  remove,
}: {
  meetings: MeetingRow[];
  contacts: Pick<ContactRow, "id" | "first_name" | "last_name">[];
  feedUrl: string;
  schedule: (
    contactId: string,
    data: { title: string; start_at: string; duration_minutes: number; location?: string },
  ) => Promise<boolean>;
  reschedule: (id: string, data: { start_at: string; duration_minutes: number }) => Promise<boolean>;
  remove: (id: string) => Promise<boolean>;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState({ contact_id: "", title: "", when: "", duration: "60", location: "" });
  const [edit, setEdit] = useState({ when: "", duration: "60" });

  function book() {
    if (!form.contact_id || !form.title.trim() || !form.when) {
      toast.error("Pick a contact, title and time.");
      return;
    }
    start(async () => {
      const ok = await schedule(form.contact_id, {
        title: form.title.trim(),
        start_at: form.when,
        duration_minutes: Number(form.duration),
        location: form.location.trim() || undefined,
      });
      if (ok) {
        setForm({ contact_id: "", title: "", when: "", duration: "60", location: "" });
        setCreating(false);
        toast.success("Appointment scheduled");
        router.refresh();
      } else toast.error("Could not schedule.");
    });
  }

  function saveEdit(id: string) {
    if (!edit.when) {
      toast.error("Pick a new time.");
      return;
    }
    start(async () => {
      const ok = await reschedule(id, { start_at: edit.when, duration_minutes: Number(edit.duration) });
      if (ok) {
        setEditing(null);
        toast.success("Rescheduled");
        router.refresh();
      } else toast.error("Could not reschedule.");
    });
  }

  function del(id: string) {
    start(async () => {
      const ok = await remove(id);
      if (ok) {
        toast.success("Appointment removed");
        router.refresh();
      } else toast.error("Could not remove.");
    });
  }

  // Group by day.
  const groups = new Map<string, MeetingRow[]>();
  for (const m of meetings) {
    const k = dayKey(m.start_at);
    (groups.get(k) ?? groups.set(k, []).get(k)!).push(m);
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between">
        {feedUrl ? (
          <a href={feedUrl} className="text-muted-foreground hover:text-primary inline-flex items-center gap-1.5 text-xs">
            <CalendarDays className="h-3.5 w-3.5" /> Subscribe (ICS)
          </a>
        ) : <span />}
        <Button size="sm" onClick={() => setCreating((c) => !c)}>
          <CalendarPlus className="h-4 w-4" /> New appointment
        </Button>
      </div>

      {creating && (
        <Card>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label>Contact</Label>
              <Select value={form.contact_id} onValueChange={(v) => v && setForm({ ...form, contact_id: String(v) })}>
                <SelectTrigger><SelectValue placeholder="Pick a contact" /></SelectTrigger>
                <SelectContent>
                  {contacts.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {[c.first_name, c.last_name].filter(Boolean).join(" ")}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Title</Label>
              <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Intro call" />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>When</Label>
              <Input type="datetime-local" value={form.when} onChange={(e) => setForm({ ...form, when: e.target.value })} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Duration</Label>
              <Select value={form.duration} onValueChange={(v) => v && setForm({ ...form, duration: String(v) })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {DURATIONS.map((d) => <SelectItem key={d.v} value={d.v}>{d.l}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <Label>Location / link (optional)</Label>
              <Input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
            </div>
            <div className="flex gap-2 sm:col-span-2">
              <Button size="sm" onClick={book} disabled={pending}>Schedule</Button>
              <Button size="sm" variant="ghost" onClick={() => setCreating(false)} disabled={pending}>Cancel</Button>
            </div>
          </CardContent>
        </Card>
      )}

      {meetings.length === 0 ? (
        <Card className="text-muted-foreground border-dashed p-10 text-center text-sm">
          No appointments. Schedule one above.
        </Card>
      ) : (
        <div className="flex flex-col gap-5">
          {[...groups.entries()].map(([k, items]) => (
            <div key={k} className="flex flex-col gap-2">
              <h2 className="text-muted-foreground text-xs font-semibold uppercase">
                {dayFmt.format(new Date(`${k}T00:00:00`))}
              </h2>
              <Card className="divide-border divide-y p-0">
                {items.map((m) => (
                  <div key={m.id} className="flex flex-col gap-2 px-4 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-medium">{m.title}</p>
                        <p className="text-muted-foreground flex flex-wrap items-center gap-2 text-xs">
                          <span>
                            {timeFmt.format(new Date(m.start_at))}–{timeFmt.format(new Date(m.end_at))}
                          </span>
                          <Link href={`/contacts/${m.contact_id}`} className="hover:text-primary">
                            {m.contact_name}
                          </Link>
                          {m.location && (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3 w-3" />
                              {m.location}
                            </span>
                          )}
                        </p>
                      </div>
                      <div className="flex shrink-0 gap-1">
                        <Button
                          variant="ghost" size="icon-sm" aria-label="Reschedule"
                          onClick={() => {
                            setEditing(editing === m.id ? null : m.id);
                            setEdit({ when: m.start_at.slice(0, 16), duration: "60" });
                          }}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="icon-sm" aria-label="Delete" onClick={() => del(m.id)} disabled={pending}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                    {editing === m.id && (
                      <div className="flex flex-wrap items-end gap-2 border-t pt-2">
                        <Input type="datetime-local" className="w-56" value={edit.when} onChange={(e) => setEdit({ ...edit, when: e.target.value })} />
                        <Select value={edit.duration} onValueChange={(v) => v && setEdit({ ...edit, duration: String(v) })}>
                          <SelectTrigger size="sm" className="w-28"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {DURATIONS.map((d) => <SelectItem key={d.v} value={d.v}>{d.l}</SelectItem>)}
                          </SelectContent>
                        </Select>
                        <Button size="sm" onClick={() => saveEdit(m.id)} disabled={pending}>Save</Button>
                      </div>
                    )}
                  </div>
                ))}
              </Card>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
