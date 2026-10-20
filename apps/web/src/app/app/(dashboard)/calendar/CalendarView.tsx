"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  CalendarPlus, CalendarDays, Trash2, Pencil, MapPin, ChevronLeft, ChevronRight,
} from "lucide-react";
import type { ContactRow, MeetingRow } from "@/lib/api";
import { fmtInTz, toTzInputValue, dayKeyInTz } from "@/lib/datetime";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FieldError } from "@/components/field-error";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";

const DURATIONS = [
  { v: "30", l: "30 min" },
  { v: "60", l: "1 hour" },
  { v: "90", l: "90 min" },
];
const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const WEEKDAYS = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];

function pad(n: number) {
  return String(n).padStart(2, "0");
}

export default function CalendarView({
  view,
  timezone,
  meetings,
  contacts,
  feedUrl,
  schedule,
  reschedule,
  remove,
}: {
  view: "agenda" | "month";
  timezone: string;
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
  const [errors, setErrors] = useState<{ contact_id?: string; title?: string; when?: string }>({});
  const [edit, setEdit] = useState({ when: "", duration: "60" });
  const now = new Date();
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() });

  const timeFmt = (iso: string) => fmtInTz(iso, timezone, { hour: "numeric", minute: "2-digit" });

  function book() {
    const e: { contact_id?: string; title?: string; when?: string } = {};
    if (!form.contact_id) e.contact_id = "Pick a contact.";
    if (!form.title.trim()) e.title = "Required.";
    if (!form.when) e.when = "Pick a date and time.";
    setErrors(e);
    if (Object.keys(e).length > 0) return;
    start(async () => {
      const ok = await schedule(form.contact_id, {
        title: form.title.trim(),
        start_at: form.when,
        duration_minutes: Number(form.duration),
        location: form.location.trim() || undefined,
      });
      if (ok) {
        setForm({ contact_id: "", title: "", when: "", duration: "60", location: "" });
        setErrors({});
        setCreating(false);
        toast.success("Appointment scheduled");
        router.refresh();
      } else toast.error("Could not schedule — the time may conflict.");
    });
  }

  function saveEdit(id: string) {
    if (!edit.when) return;
    start(async () => {
      const ok = await reschedule(id, { start_at: edit.when, duration_minutes: Number(edit.duration) });
      if (ok) {
        setEditing(null);
        toast.success("Rescheduled");
        router.refresh();
      } else toast.error("Could not reschedule — the time may conflict.");
    });
  }

  // Drag-to-reschedule on the month grid: keep the time of day, move to the dropped date.
  function onMove(m: MeetingRow, dayKey: string) {
    const current = toTzInputValue(m.start_at, timezone); // YYYY-MM-DDTHH:mm (org tz)
    if (current.slice(0, 10) === dayKey) return; // dropped on the same day
    const when = `${dayKey}T${current.slice(11)}`;
    const mins = Math.max(
      15,
      Math.round((new Date(m.end_at).getTime() - new Date(m.start_at).getTime()) / 60000),
    );
    start(async () => {
      const ok = await reschedule(m.id, { start_at: when, duration_minutes: mins });
      if (ok) {
        toast.success("Rescheduled");
        router.refresh();
      } else toast.error("Could not reschedule — the time may conflict.");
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

  // meetings grouped by org-tz day key
  const byDay = useMemo(() => {
    const map = new Map<string, MeetingRow[]>();
    for (const m of meetings) {
      const k = dayKeyInTz(m.start_at, timezone);
      const arr = map.get(k) ?? [];
      arr.push(m);
      map.set(k, arr);
    }
    return map;
  }, [meetings, timezone]);

  const scheduleForm = (
    <Card>
      <CardContent className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label>Contact</Label>
          <Select
            value={form.contact_id}
            onValueChange={(v) => {
              if (v) setForm({ ...form, contact_id: String(v) });
              setErrors((x) => ({ ...x, contact_id: undefined }));
            }}
          >
            <SelectTrigger aria-invalid={!!errors.contact_id}><SelectValue placeholder="Pick a contact" /></SelectTrigger>
            <SelectContent>
              {contacts.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {[c.first_name, c.last_name].filter(Boolean).join(" ")}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FieldError id="cal-contact-err" message={errors.contact_id} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="cal-title">Title</Label>
          <Input
            id="cal-title"
            value={form.title}
            onChange={(e) => {
              setForm({ ...form, title: e.target.value });
              setErrors((x) => ({ ...x, title: undefined }));
            }}
            placeholder="Intro call"
            aria-invalid={!!errors.title}
            aria-describedby={errors.title ? "cal-title-err" : undefined}
          />
          <FieldError id="cal-title-err" message={errors.title} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="cal-when">When ({timezone})</Label>
          <Input
            id="cal-when"
            type="datetime-local"
            value={form.when}
            onChange={(e) => {
              setForm({ ...form, when: e.target.value });
              setErrors((x) => ({ ...x, when: undefined }));
            }}
            aria-invalid={!!errors.when}
            aria-describedby={errors.when ? "cal-when-err" : undefined}
          />
          <FieldError id="cal-when-err" message={errors.when} />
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
  );

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between">
        <div className="flex gap-1">
          <Link href="/calendar?view=agenda" className={`rounded-md px-3 py-1.5 text-sm ${view === "agenda" ? "bg-muted font-medium" : "text-muted-foreground"}`}>Agenda</Link>
          <Link href="/calendar?view=month" className={`rounded-md px-3 py-1.5 text-sm ${view === "month" ? "bg-muted font-medium" : "text-muted-foreground"}`}>Month</Link>
        </div>
        <div className="flex items-center gap-2">
          {feedUrl && (
            <a href={feedUrl} className="text-muted-foreground hover:text-primary inline-flex items-center gap-1.5 text-xs">
              <CalendarDays className="h-3.5 w-3.5" /> Subscribe
            </a>
          )}
          <Button size="sm" onClick={() => setCreating((c) => !c)}>
            <CalendarPlus className="h-4 w-4" /> New appointment
          </Button>
        </div>
      </div>

      {creating && scheduleForm}

      {view === "month" ? (
        <MonthGrid ym={ym} setYm={setYm} byDay={byDay} timeFmt={timeFmt} onMove={onMove} />
      ) : meetings.length === 0 ? (
        <Card className="text-muted-foreground border-dashed p-10 text-center text-sm">
          No appointments. Schedule one above.
        </Card>
      ) : (
        <div className="flex flex-col gap-5">
          {[...byDay.entries()].map(([k, items]) => (
            <div key={k} className="flex flex-col gap-2">
              <h2 className="text-muted-foreground text-xs font-semibold uppercase">
                {fmtInTz(`${k}T12:00:00Z`, timezone, { weekday: "short", month: "short", day: "numeric" })}
              </h2>
              <Card className="divide-border divide-y p-0">
                {items.map((m) => (
                  <div key={m.id} className="flex flex-col gap-2 px-4 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-medium">{m.title}</p>
                        <p className="text-muted-foreground flex flex-wrap items-center gap-2 text-xs">
                          <span>{timeFmt(m.start_at)}–{timeFmt(m.end_at)}</span>
                          <Link href={`/contacts/${m.contact_id}`} className="hover:text-primary">{m.contact_name}</Link>
                          {m.location && (<span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" />{m.location}</span>)}
                        </p>
                      </div>
                      <div className="flex shrink-0 gap-1">
                        <Button variant="ghost" size="icon-sm" aria-label="Reschedule"
                          onClick={() => { setEditing(editing === m.id ? null : m.id); setEdit({ when: toTzInputValue(m.start_at, timezone), duration: "60" }); }}>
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
                          <SelectContent>{DURATIONS.map((d) => <SelectItem key={d.v} value={d.v}>{d.l}</SelectItem>)}</SelectContent>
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

function MonthGrid({
  ym, setYm, byDay, timeFmt, onMove,
}: {
  ym: { y: number; m: number };
  setYm: (v: { y: number; m: number }) => void;
  byDay: Map<string, MeetingRow[]>;
  timeFmt: (iso: string) => string;
  onMove: (m: MeetingRow, dayKey: string) => void;
}) {
  const [dragId, setDragId] = useState<string | null>(null);
  const [overKey, setOverKey] = useState<string | null>(null);
  const byId = useMemo(() => {
    const map = new Map<string, MeetingRow>();
    for (const items of byDay.values()) for (const m of items) map.set(m.id, m);
    return map;
  }, [byDay]);

  const first = new Date(ym.y, ym.m, 1);
  const startOffset = first.getDay();
  const cells: (string | null)[] = [];
  for (let i = 0; i < startOffset; i++) cells.push(null);
  const daysInMonth = new Date(ym.y, ym.m + 1, 0).getDate();
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push(`${ym.y}-${pad(ym.m + 1)}-${pad(d)}`);
  }
  while (cells.length % 7 !== 0) cells.push(null);
  const todayKey = `${new Date().getFullYear()}-${pad(new Date().getMonth() + 1)}-${pad(new Date().getDate())}`;

  function shift(delta: number) {
    const d = new Date(ym.y, ym.m + delta, 1);
    setYm({ y: d.getFullYear(), m: d.getMonth() });
  }

  return (
    <Card className="p-3">
      <div className="mb-3 flex items-center justify-between">
        <span className="font-medium">{MONTHS[ym.m]} {ym.y}</span>
        <div className="flex gap-1">
          <Button variant="ghost" size="icon-sm" onClick={() => shift(-1)} aria-label="Previous month"><ChevronLeft className="h-4 w-4" /></Button>
          <Button variant="ghost" size="icon-sm" onClick={() => shift(1)} aria-label="Next month"><ChevronRight className="h-4 w-4" /></Button>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-px text-xs">
        {WEEKDAYS.map((w) => (
          <div key={w} className="text-muted-foreground p-1 text-center font-medium">{w}</div>
        ))}
        {cells.map((key, i) => {
          const items = key ? byDay.get(key) ?? [] : [];
          const isOver = key != null && key === overKey;
          return (
            <div
              key={i}
              className={`min-h-20 rounded-md border p-1 ${key === todayKey ? "border-primary bg-primary/5" : "border-border"} ${!key ? "opacity-40" : ""} ${isOver ? "ring-primary bg-primary/10 ring-2" : ""}`}
              onDragOver={(e) => { if (key && dragId) { e.preventDefault(); setOverKey(key); } }}
              onDragLeave={() => { if (isOver) setOverKey(null); }}
              onDrop={(e) => {
                e.preventDefault();
                const m = dragId ? byId.get(dragId) : null;
                if (key && m) onMove(m, key);
                setDragId(null);
                setOverKey(null);
              }}
            >
              {key && <div className="text-muted-foreground mb-1 text-[10px]">{Number(key.slice(8))}</div>}
              <div className="flex flex-col gap-0.5">
                {items.slice(0, 3).map((m) => (
                  <Link key={m.id} href={`/contacts/${m.contact_id}`}
                    draggable
                    onDragStart={() => setDragId(m.id)}
                    onDragEnd={() => { setDragId(null); setOverKey(null); }}
                    className="bg-primary/10 text-primary block cursor-grab truncate rounded px-1 py-0.5 text-[10px] hover:underline active:cursor-grabbing"
                    title={`${timeFmt(m.start_at)} ${m.title} — ${m.contact_name} (drag to reschedule)`}>
                    {timeFmt(m.start_at)} {m.title}
                  </Link>
                ))}
                {items.length > 3 && <span className="text-muted-foreground text-[10px]">+{items.length - 3} more</span>}
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
