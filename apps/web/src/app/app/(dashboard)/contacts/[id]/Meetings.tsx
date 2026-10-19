"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CalendarPlus, Trash2, CalendarClock, CalendarDays, Repeat } from "lucide-react";
import type { Meeting } from "@/lib/api";
import { fmtInTz } from "@/lib/datetime";
import { Button } from "@/components/ui/button";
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

const REPEATS = [
  { v: "none", l: "Does not repeat" },
  { v: "weekly", l: "Weekly" },
  { v: "biweekly", l: "Every 2 weeks" },
  { v: "monthly", l: "Monthly" },
];

const statusTone: Record<string, string> = {
  ACCEPTED: "text-emerald-600 dark:text-emerald-400",
  DECLINED: "text-red-600 dark:text-red-400",
  PENDING: "text-muted-foreground",
};

export default function Meetings({
  meetings,
  feedUrl,
  timezone,
  schedule,
  remove,
}: {
  meetings: Meeting[];
  feedUrl: string;
  timezone: string;
  schedule: (data: {
    title: string;
    start_at: string;
    duration_minutes: number;
    location?: string;
    repeat?: string;
    occurrences?: number;
    attendees?: { email: string }[];
  }) => Promise<boolean>;
  remove: (id: string) => Promise<boolean>;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const fmt = (iso: string) =>
    fmtInTz(iso, timezone, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  const [title, setTitle] = useState("");
  const [when, setWhen] = useState("");
  const [duration, setDuration] = useState("60");
  const [location, setLocation] = useState("");
  const [repeat, setRepeat] = useState("none");
  const [occurrences, setOccurrences] = useState("4");
  const [guests, setGuests] = useState("");

  function book() {
    if (!title.trim() || !when) {
      toast.error("Add a title and a date/time.");
      return;
    }
    const emails = guests
      .split(/[\n,]/)
      .map((e) => e.trim())
      .filter(Boolean);
    const bad = emails.find((e) => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e));
    if (bad) {
      toast.error(`"${bad}" is not a valid email.`);
      return;
    }
    start(async () => {
      const ok = await schedule({
        title: title.trim(),
        start_at: when,
        duration_minutes: Number(duration),
        location: location.trim() || undefined,
        repeat,
        occurrences: repeat === "none" ? 1 : Number(occurrences),
        attendees: emails.map((email) => ({ email })),
      });
      if (ok) {
        setTitle("");
        setWhen("");
        setLocation("");
        setGuests("");
        setRepeat("none");
        toast.success("Meeting scheduled");
        router.refresh();
      } else toast.error("Could not schedule.");
    });
  }

  function del(id: string) {
    start(async () => {
      const ok = await remove(id);
      if (ok) {
        toast.success("Meeting removed");
        router.refresh();
      } else toast.error("Could not remove.");
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-2 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <Label>Title</Label>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Intro call" />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>When</Label>
          <Input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>Duration</Label>
          <Select value={duration} onValueChange={(v) => v && setDuration(String(v))}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              {DURATIONS.map((d) => <SelectItem key={d.v} value={d.v}>{d.l}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <Label>Location / link (optional)</Label>
          <Input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Phone, office, video link…" />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>Repeat</Label>
          <Select value={repeat} onValueChange={(v) => v && setRepeat(String(v))}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              {REPEATS.map((r) => <SelectItem key={r.v} value={r.v}>{r.l}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        {repeat !== "none" && (
          <div className="flex flex-col gap-1.5">
            <Label>Occurrences</Label>
            <Input
              type="number"
              min={2}
              max={52}
              value={occurrences}
              onChange={(e) => setOccurrences(e.target.value)}
            />
          </div>
        )}
        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <Label>Guests (optional)</Label>
          <Input
            value={guests}
            onChange={(e) => setGuests(e.target.value)}
            placeholder="Extra attendee emails, comma-separated"
          />
        </div>
      </div>
      <Button type="button" className="w-fit" onClick={book} disabled={pending}>
        <CalendarPlus className="h-4 w-4" /> Schedule
      </Button>

      {meetings.length > 0 && (
        <ul className="flex flex-col gap-2">
          {meetings.map((m) => (
            <li key={m.id} className="flex items-start justify-between rounded-lg border px-3 py-2 text-sm">
              <span className="flex flex-col gap-1">
                <span className="flex items-center gap-2">
                  <CalendarClock className="text-muted-foreground h-4 w-4" />
                  <span className="font-medium">{m.title}</span>
                  {m.series_id && <Repeat className="text-muted-foreground h-3.5 w-3.5" aria-label="Recurring" />}
                  <span className="text-muted-foreground text-xs">
                    {fmt(m.start_at)}
                    {m.location ? ` · ${m.location}` : ""}
                  </span>
                </span>
                {m.attendees.length > 0 && (
                  <span className="flex flex-wrap gap-x-2 gap-y-0.5 pl-6 text-xs">
                    {m.attendees.map((a) => (
                      <span key={a.id} className={statusTone[a.status] ?? "text-muted-foreground"}>
                        {a.name || a.email} · {a.status.toLowerCase()}
                      </span>
                    ))}
                  </span>
                )}
              </span>
              <Button variant="ghost" size="icon-sm" onClick={() => del(m.id)} disabled={pending} aria-label="Remove">
                <Trash2 className="h-4 w-4" />
              </Button>
            </li>
          ))}
        </ul>
      )}

      {feedUrl && (
        <a
          href={feedUrl}
          className="text-muted-foreground hover:text-primary inline-flex w-fit items-center gap-1.5 text-xs"
          title="Subscribe in Google, Outlook, Apple Calendar — any calendar app"
        >
          <CalendarDays className="h-3.5 w-3.5" />
          Subscribe to this org&apos;s calendar (ICS)
        </a>
      )}
    </div>
  );
}
