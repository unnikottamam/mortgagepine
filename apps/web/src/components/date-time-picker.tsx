"use client";

import { useState } from "react";
import { CalendarIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

// Works in the same "YYYY-MM-DDTHH:mm" string space as <input type="datetime-local">,
// so it's a drop-in replacement, but uses our Calendar + a time Select instead of
// the browser's native picker.

const pad = (n: number) => String(n).padStart(2, "0");
const dateKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

const TIME_STEP = 30; // minutes
const TIMES: { v: string; l: string }[] = [];
for (let m = 0; m < 24 * 60; m += TIME_STEP) {
  const h = Math.floor(m / 60);
  const mm = m % 60;
  const ampm = h < 12 ? "AM" : "PM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  TIMES.push({ v: `${pad(h)}:${pad(mm)}`, l: `${h12}:${pad(mm)} ${ampm}` });
}

function splitValue(value: string): { date: string; time: string } {
  const [date = "", time = ""] = value.split("T");
  return { date, time: time.slice(0, 5) };
}

function label(value: string): string {
  if (!value) return "";
  const { date, time } = splitValue(value);
  const [y, mo, d] = date.split("-").map(Number);
  if (!y) return "";
  const dt = new Date(y, (mo || 1) - 1, d || 1, 12);
  const datePart = dt.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
  const t = TIMES.find((x) => x.v === time);
  return t ? `${datePart} · ${t.l}` : datePart;
}

export function DateTimePicker({
  id,
  value,
  onChange,
  placeholder = "Pick a date & time",
  "aria-invalid": ariaInvalid,
  "aria-describedby": ariaDescribedby,
}: {
  id?: string;
  value: string; // "YYYY-MM-DDTHH:mm"
  onChange: (value: string) => void;
  placeholder?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
}) {
  const [open, setOpen] = useState(false);
  const { date, time } = splitValue(value);
  const selectedDate = date ? (() => {
    const [y, m, d] = date.split("-").map(Number);
    return new Date(y, m - 1, d, 12);
  })() : undefined;

  function setDate(d: Date | undefined) {
    if (!d) return;
    onChange(`${dateKey(d)}T${time || "09:00"}`);
  }
  function setTime(t: string) {
    onChange(`${date || dateKey(new Date())}T${t}`);
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            id={id}
            type="button"
            variant="outline"
            aria-invalid={ariaInvalid}
            aria-describedby={ariaDescribedby}
            className={cn("w-full justify-start font-normal", !value && "text-muted-foreground")}
          />
        }
      >
        <CalendarIcon className="h-4 w-4" />
        {value ? label(value) : placeholder}
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto gap-3 p-3">
        <Calendar
          mode="single"
          selected={selectedDate}
          onSelect={setDate}
          className="rounded-md border p-2"
        />
        <div className="flex items-center gap-2">
          <span className="text-muted-foreground text-xs">Time</span>
          <Select value={time} onValueChange={(v) => v && setTime(String(v))}>
            <SelectTrigger size="sm" className="flex-1">
              <SelectValue placeholder="Pick a time" />
            </SelectTrigger>
            <SelectContent className="max-h-60">
              {TIMES.map((t) => (
                <SelectItem key={t.v} value={t.v}>
                  {t.l}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </PopoverContent>
    </Popover>
  );
}
