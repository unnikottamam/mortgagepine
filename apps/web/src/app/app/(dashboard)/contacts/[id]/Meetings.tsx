"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CalendarPlus, Trash2, CalendarClock, CalendarDays } from "lucide-react";
import type { Meeting } from "@/lib/api";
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

function fmt(iso: string) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      });
}

export default function Meetings({
  meetings,
  feedUrl,
  schedule,
  remove,
}: {
  meetings: Meeting[];
  feedUrl: string;
  schedule: (data: {
    title: string;
    start_at: string;
    duration_minutes: number;
    location?: string;
  }) => Promise<boolean>;
  remove: (id: string) => Promise<boolean>;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [title, setTitle] = useState("");
  const [when, setWhen] = useState("");
  const [duration, setDuration] = useState("60");
  const [location, setLocation] = useState("");

  function book() {
    if (!title.trim() || !when) {
      toast.error("Add a title and a date/time.");
      return;
    }
    start(async () => {
      const ok = await schedule({
        title: title.trim(),
        start_at: when,
        duration_minutes: Number(duration),
        location: location.trim() || undefined,
      });
      if (ok) {
        setTitle("");
        setWhen("");
        setLocation("");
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
      </div>
      <Button type="button" className="w-fit" onClick={book} disabled={pending}>
        <CalendarPlus className="h-4 w-4" /> Schedule
      </Button>

      {meetings.length > 0 && (
        <ul className="flex flex-col gap-2">
          {meetings.map((m) => (
            <li key={m.id} className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm">
              <span className="flex items-center gap-2">
                <CalendarClock className="text-muted-foreground h-4 w-4" />
                <span className="font-medium">{m.title}</span>
                <span className="text-muted-foreground text-xs">
                  {fmt(m.start_at)}
                  {m.location ? ` · ${m.location}` : ""}
                </span>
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
