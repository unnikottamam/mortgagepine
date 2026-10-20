"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CalendarOff, X } from "lucide-react";
import type { AvailabilityBlock } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";

// App workdays use Mon=0..Sun=6; JS Date.getDay() is Sun=0..Sat=6.
const appDow = (d: Date) => (d.getDay() + 6) % 7;
const pad = (n: number) => String(n).padStart(2, "0");
const key = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const keyToDate = (k: string) => {
  const [y, m, d] = k.split("-").map(Number);
  return new Date(y, m - 1, d, 12);
};
const prettyDate = (k: string) =>
  keyToDate(k).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });

export default function AvailabilityCalendar({
  workdays,
  initialBlocks,
  block,
  unblock,
}: {
  workdays: string; // e.g. "0,1,2,3,4" (Mon=0)
  initialBlocks: AvailabilityBlock[];
  block: (day: string) => Promise<boolean>;
  unblock: (day: string) => Promise<boolean>;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [blocked, setBlocked] = useState<Set<string>>(
    new Set(initialBlocks.map((b) => b.day)),
  );

  const workSet = new Set(
    workdays
      .split(",")
      .map((d) => Number(d.trim()))
      .filter((d) => !Number.isNaN(d)),
  );
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  function toggle(dayKey: string) {
    const isBlocked = blocked.has(dayKey);
    // Optimistic update; revert on failure.
    setBlocked((prev) => {
      const next = new Set(prev);
      if (isBlocked) next.delete(dayKey);
      else next.add(dayKey);
      return next;
    });
    start(async () => {
      const ok = isBlocked ? await unblock(dayKey) : await block(dayKey);
      if (!ok) {
        setBlocked((prev) => {
          const next = new Set(prev);
          if (isBlocked) next.add(dayKey);
          else next.delete(dayKey);
          return next;
        });
        toast.error("Could not update availability.");
      } else {
        toast.success(isBlocked ? "Date freed up" : "Date marked unavailable");
        router.refresh();
      }
    });
  }

  const selected = [...blocked].map(keyToDate);
  const sortedKeys = [...blocked].sort();

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:gap-6">
      <div className="flex flex-col gap-2">
        <Calendar
          mode="multiple"
          selected={selected}
          onDayClick={(d) => toggle(key(d))}
          disabled={[{ before: today }, (d: Date) => !workSet.has(appDow(d))]}
          modifiersClassNames={{
            selected: "bg-destructive/15 text-destructive line-through",
          }}
          className="rounded-lg border p-2"
        />
        <p className="text-muted-foreground text-xs">
          Click a working day to mark it unavailable. Non-working days (set above) and past
          dates are already closed to booking.
        </p>
      </div>

      <div className="min-w-0 flex-1">
        <p className="mb-2 text-sm font-medium">Days off ({sortedKeys.length})</p>
        {sortedKeys.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            No days blocked. Your recurring weekly schedule applies.
          </p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {sortedKeys.map((k) => (
              <li
                key={k}
                className="flex items-center justify-between rounded-md border px-3 py-1.5 text-sm"
              >
                <span className="flex items-center gap-2">
                  <CalendarOff className="text-destructive h-4 w-4" />
                  {prettyDate(k)}
                </span>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Free up ${prettyDate(k)}`}
                  onClick={() => toggle(k)}
                  disabled={pending}
                >
                  <X className="h-4 w-4" />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
