"use client";

import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { CalendarCheck, CheckCircle2 } from "lucide-react";
import { fmtInTz, dayKeyInTz } from "@/lib/datetime";
import { isValidEmail, isValidPhoneCA } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/phone-input";

export default function BookingWidget({
  orgName,
  loadSlots,
  book,
}: {
  orgName: string;
  loadSlots: () => Promise<{ timezone: string; slots: string[] }>;
  book: (data: {
    name: string;
    email: string;
    phone?: string;
    start_at: string;
  }) => Promise<boolean>;
}) {
  const [tz, setTz] = useState("America/Toronto");
  const [slots, setSlots] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [picked, setPicked] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", email: "", phone: "" });
  const [sent, setSent] = useState(false);
  const [pending, start] = useTransition();

  useEffect(() => {
    loadSlots()
      .then((r) => {
        setTz(r.timezone);
        setSlots(r.slots);
      })
      .finally(() => setLoading(false));
  }, [loadSlots]);

  function submit() {
    if (!picked) return;
    if (!form.name.trim() || !isValidEmail(form.email)) {
      toast.error("Add your name and a valid email.");
      return;
    }
    if (form.phone.trim() && !isValidPhoneCA(form.phone)) {
      toast.error("Enter a valid phone, or leave it blank.");
      return;
    }
    start(async () => {
      const ok = await book({
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim() || undefined,
        start_at: picked,
      });
      if (ok) setSent(true);
      else toast.error("That time was just taken — pick another.");
    });
  }

  if (sent) {
    return (
      <Card>
        <CardContent className="flex items-center gap-2 py-6 text-sm text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 className="h-5 w-5" />
          You&apos;re booked! {orgName} will send a calendar invite by email.
        </CardContent>
      </Card>
    );
  }

  // group slots by day (org tz)
  const byDay = new Map<string, string[]>();
  for (const s of slots) {
    const k = dayKeyInTz(s, tz);
    const arr = byDay.get(k) ?? [];
    arr.push(s);
    byDay.set(k, arr);
  }

  return (
    <Card className="border-primary/30">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CalendarCheck className="text-primary h-5 w-5" /> Book a free consultation
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {loading ? (
          <p className="text-muted-foreground text-sm">Loading available times…</p>
        ) : slots.length === 0 ? (
          <p className="text-muted-foreground text-sm">No times available right now — please check back.</p>
        ) : (
          <div className="flex flex-col gap-3">
            {[...byDay.entries()].slice(0, 5).map(([k, daySlots]) => (
              <div key={k} className="flex flex-col gap-1.5">
                <p className="text-muted-foreground text-xs font-medium">
                  {fmtInTz(`${k}T12:00:00Z`, tz, { weekday: "long", month: "short", day: "numeric" })}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {daySlots.map((s) => (
                    <Button
                      key={s}
                      type="button"
                      size="sm"
                      variant={picked === s ? "default" : "outline"}
                      onClick={() => setPicked(s)}
                    >
                      {fmtInTz(s, tz, { hour: "numeric", minute: "2-digit" })}
                    </Button>
                  ))}
                </div>
              </div>
            ))}
            <p className="text-muted-foreground text-xs">Times shown in {tz}.</p>
          </div>
        )}

        {picked && (
          <div className="border-primary/20 flex flex-col gap-2 border-t pt-3">
            <p className="text-sm font-medium">
              Selected: {fmtInTz(picked, tz, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
            </p>
            <div className="grid gap-2 sm:grid-cols-3">
              <Input placeholder="Your name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              <Input type="email" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              <PhoneInput value={form.phone} onChange={(v) => setForm({ ...form, phone: v })} />
            </div>
            <Button type="button" className="w-fit" onClick={submit} disabled={pending}>
              Confirm booking
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
