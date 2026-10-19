"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { OrgSettings } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";

const TIMEZONES = [
  "America/St_Johns",
  "America/Halifax",
  "America/Toronto",
  "America/Winnipeg",
  "America/Regina",
  "America/Edmonton",
  "America/Vancouver",
];
const DAYS = [
  { v: 0, l: "Mon" },
  { v: 1, l: "Tue" },
  { v: 2, l: "Wed" },
  { v: 3, l: "Thu" },
  { v: 4, l: "Fri" },
  { v: 5, l: "Sat" },
  { v: 6, l: "Sun" },
];
const SLOTS = [15, 20, 30, 45, 60];
const LEADS = [
  { v: 15, l: "15 min before" },
  { v: 30, l: "30 min before" },
  { v: 60, l: "1 hour before" },
  { v: 120, l: "2 hours before" },
  { v: 240, l: "4 hours before" },
];
const HOURS = Array.from({ length: 24 }, (_, h) => h);

function hourLabel(h: number) {
  const ampm = h < 12 ? "AM" : "PM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:00 ${ampm}`;
}

export default function SettingsForm({
  settings,
  save,
}: {
  settings: OrgSettings;
  save: (data: Partial<OrgSettings>) => Promise<boolean>;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [tz, setTz] = useState(settings.timezone);
  const [startHour, setStartHour] = useState(String(settings.work_start_hour));
  const [endHour, setEndHour] = useState(String(settings.work_end_hour));
  const [slot, setSlot] = useState(String(settings.slot_minutes));
  const [lead, setLead] = useState(String(settings.reminder_lead_minutes));
  const [days, setDays] = useState<Set<number>>(
    new Set(
      settings.workdays
        .split(",")
        .map((d) => Number(d.trim()))
        .filter((d) => !Number.isNaN(d)),
    ),
  );

  function toggle(d: number) {
    setDays((prev) => {
      const next = new Set(prev);
      if (next.has(d)) next.delete(d);
      else next.add(d);
      return next;
    });
  }

  function submit() {
    if (Number(endHour) <= Number(startHour)) {
      toast.error("End hour must be after start hour.");
      return;
    }
    if (days.size === 0) {
      toast.error("Pick at least one working day.");
      return;
    }
    start(async () => {
      const ok = await save({
        timezone: tz,
        work_start_hour: Number(startHour),
        work_end_hour: Number(endHour),
        slot_minutes: Number(slot),
        reminder_lead_minutes: Number(lead),
        workdays: [...days].sort((a, b) => a - b).join(","),
      });
      if (ok) {
        toast.success("Settings saved");
        router.refresh();
      } else toast.error("Could not save settings.");
    });
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <Label>Time zone</Label>
          <Select value={tz} onValueChange={(v) => v && setTz(String(v))}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              {TIMEZONES.map((z) => <SelectItem key={z} value={z}>{z}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>Day starts</Label>
          <Select value={startHour} onValueChange={(v) => v && setStartHour(String(v))}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              {HOURS.map((h) => <SelectItem key={h} value={String(h)}>{hourLabel(h)}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>Day ends</Label>
          <Select value={endHour} onValueChange={(v) => v && setEndHour(String(v))}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              {HOURS.map((h) => <SelectItem key={h} value={String(h)}>{hourLabel(h)}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>Appointment length</Label>
          <Select value={slot} onValueChange={(v) => v && setSlot(String(v))}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              {SLOTS.map((s) => <SelectItem key={s} value={String(s)}>{s} min</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>Reminder</Label>
          <Select value={lead} onValueChange={(v) => v && setLead(String(v))}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              {LEADS.map((l) => <SelectItem key={l.v} value={String(l.v)}>{l.l}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <Label>Working days</Label>
        <div className="flex flex-wrap gap-1.5">
          {DAYS.map((d) => (
            <Button
              key={d.v}
              type="button"
              size="sm"
              variant={days.has(d.v) ? "default" : "outline"}
              onClick={() => toggle(d.v)}
            >
              {d.l}
            </Button>
          ))}
        </div>
        <p className="text-muted-foreground text-xs">
          Public booking offers {slot}-min slots on these days, {hourLabel(Number(startHour))}–{hourLabel(Number(endHour))}.
        </p>
      </div>

      <Button type="button" className="w-fit" onClick={submit} disabled={pending}>
        Save settings
      </Button>
    </div>
  );
}
