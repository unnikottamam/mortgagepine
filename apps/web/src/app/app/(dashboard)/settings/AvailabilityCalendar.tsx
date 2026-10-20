"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CalendarOff, Clock } from "lucide-react";
import type { AvailabilityBlock } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";

const BOOK_START_MIN = 6 * 60; // 6:00am
const BOOK_END_MIN = 21 * 60; // 9:00pm

// App workdays use Mon=0..Sun=6; JS Date.getDay() is Sun=0..Sat=6.
const appDow = (d: Date) => (d.getDay() + 6) % 7;
const pad = (n: number) => String(n).padStart(2, "0");
const key = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const keyToDate = (k: string) => {
  const [y, m, d] = k.split("-").map(Number);
  return new Date(y, m - 1, d, 12);
};
const prettyDate = (k: string) =>
  keyToDate(k).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
const minuteLabel = (m: number) => {
  const h = Math.floor(m / 60);
  const mm = m % 60;
  const ampm = h < 12 ? "am" : "pm";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${pad(mm)}${ampm}`;
};

export default function AvailabilityCalendar({
  workdays,
  slotMinutes,
  initialBlocks,
  addBlock,
  removeBlock,
}: {
  workdays: string; // "0,1,2,3,4" (Mon=0)
  slotMinutes: number;
  initialBlocks: AvailabilityBlock[];
  addBlock: (data: {
    day: string;
    start_minute?: number;
    end_minute?: number;
  }) => Promise<AvailabilityBlock | null>;
  removeBlock: (blockId: string) => Promise<boolean>;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [blocks, setBlocks] = useState<AvailabilityBlock[]>(initialBlocks);
  const [selected, setSelected] = useState<string | null>(null);

  const workSet = useMemo(
    () =>
      new Set(
        workdays
          .split(",")
          .map((d) => Number(d.trim()))
          .filter((d) => !Number.isNaN(d)),
      ),
    [workdays],
  );

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const monthAhead = new Date(today);
  monthAhead.setMonth(monthAhead.getMonth() + 1);

  const step = Math.max(15, slotMinutes || 30);
  const slotStarts = useMemo(() => {
    const out: number[] = [];
    for (let m = BOOK_START_MIN; m + step <= BOOK_END_MIN; m += step) out.push(m);
    return out;
  }, [step]);

  const dayBlocks = (k: string) => blocks.filter((b) => b.day === k);
  const wholeDayBlock = (k: string) =>
    dayBlocks(k).find((b) => b.start_minute == null || b.end_minute == null);
  const slotBlock = (k: string, m: number) =>
    dayBlocks(k).find(
      (b) => b.start_minute != null && b.end_minute != null && b.start_minute <= m && b.end_minute > m,
    );

  // Distinguish fully-blocked days (a whole-day block) from partially-blocked
  // ones (only some timeslots blocked) in the month view.
  const { fullDates, partialDates } = useMemo(() => {
    const byDay = new Map<string, AvailabilityBlock[]>();
    for (const b of blocks) {
      const arr = byDay.get(b.day) ?? [];
      arr.push(b);
      byDay.set(b.day, arr);
    }
    const full: Date[] = [];
    const partial: Date[] = [];
    for (const [k, arr] of byDay) {
      const isFull = arr.some((b) => b.start_minute == null || b.end_minute == null);
      (isFull ? full : partial).push(keyToDate(k));
    }
    return { fullDates: full, partialDates: partial };
  }, [blocks]);

  function run(action: () => Promise<boolean>, onOk: () => void) {
    start(async () => {
      const ok = await action();
      if (ok) {
        onOk();
        router.refresh();
      } else toast.error("Could not update availability.");
    });
  }

  function toggleWholeDay(k: string) {
    const wd = wholeDayBlock(k);
    if (wd) {
      run(() => removeBlock(wd.id), () => {
        setBlocks((b) => b.filter((x) => x.id !== wd.id));
        toast.success("Day reopened");
      });
    } else {
      // Blocking the whole day supersedes any timeslot blocks on the server.
      start(async () => {
        const created = await addBlock({ day: k });
        if (created) {
          setBlocks((b) => [...b.filter((x) => x.day !== k), created]);
          toast.success("Whole day blocked");
          router.refresh();
        } else toast.error("Could not update availability.");
      });
    }
  }

  function toggleSlot(k: string, m: number) {
    const sb = slotBlock(k, m);
    if (sb) {
      run(() => removeBlock(sb.id), () => {
        setBlocks((b) => b.filter((x) => x.id !== sb.id));
      });
    } else {
      start(async () => {
        const created = await addBlock({ day: k, start_minute: m, end_minute: m + step });
        if (created) {
          setBlocks((b) => [...b, created]);
          router.refresh();
        } else toast.error("Could not update availability.");
      });
    }
  }

  const selWholeDay = selected ? wholeDayBlock(selected) : undefined;

  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:gap-6">
      <div className="flex flex-col gap-2">
        <Calendar
          mode="single"
          selected={selected ? keyToDate(selected) : undefined}
          onSelect={(d) => d && setSelected(key(d))}
          disabled={[
            { before: today },
            { after: monthAhead },
            (d: Date) => !workSet.has(appDow(d)),
          ]}
          modifiers={{ full: fullDates, partial: partialDates }}
          modifiersClassNames={{
            full: "font-semibold text-destructive line-through",
            partial:
              "font-medium text-amber-600 underline decoration-dotted underline-offset-4 dark:text-amber-400",
          }}
          className="rounded-lg border p-2"
        />
        <div className="text-muted-foreground max-w-xs text-xs">
          Bookable 6:00am–9:00pm on working days, for the next month only.
          <div className="mt-1.5 flex flex-col gap-0.5">
            <span className="text-destructive line-through">Struck-through = full day off</span>
            <span className="text-amber-600 underline decoration-dotted underline-offset-4 dark:text-amber-400">
              Dotted = some times blocked
            </span>
          </div>
        </div>
      </div>

      <div className="min-w-0 flex-1">
        {!selected ? (
          <p className="text-muted-foreground text-sm">Pick a date to set its hours.</p>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium">{prettyDate(selected)}</span>
              <Button
                variant={selWholeDay ? "default" : "outline"}
                size="sm"
                onClick={() => toggleWholeDay(selected)}
                disabled={pending}
              >
                <CalendarOff className="h-4 w-4" />
                {selWholeDay ? "Day off — reopen" : "Block entire day"}
              </Button>
            </div>

            {selWholeDay ? (
              <p className="text-muted-foreground flex items-center gap-2 rounded-lg border border-dashed p-4 text-sm">
                <CalendarOff className="h-4 w-4" /> This whole day is blocked — no booking times
                offered.
              </p>
            ) : (
              <>
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Clock className="h-3.5 w-3.5" /> Tap a time to block it ({step}-min slots)
                </div>
                <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
                  {slotStarts.map((m) => {
                    const blocked = !!slotBlock(selected, m);
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => toggleSlot(selected, m)}
                        disabled={pending}
                        aria-pressed={!blocked}
                        className={cn(
                          "rounded-md border px-2 py-1.5 text-xs transition-colors",
                          blocked
                            ? "border-destructive/40 bg-destructive/10 text-destructive line-through"
                            : "border-border hover:border-primary/50 hover:bg-primary/5",
                        )}
                      >
                        {minuteLabel(m)}
                      </button>
                    );
                  })}
                </div>
                <p className="text-muted-foreground text-xs">
                  Struck-through times are blocked; all other times are open for booking.
                </p>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
