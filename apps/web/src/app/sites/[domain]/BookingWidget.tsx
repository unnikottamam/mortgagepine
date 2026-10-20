"use client";

import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { CalendarCheck, CheckCircle2 } from "lucide-react";
import { fmtInTz, dayKeyInTz } from "@/lib/datetime";
import { isValidEmail, isValidPhoneCA } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Calendar } from "@/components/ui/calendar";
import { PhoneInput } from "@/components/phone-input";
import { FieldError } from "@/components/field-error";

const pad = (n: number) => String(n).padStart(2, "0");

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
    co_name?: string;
    co_email?: string;
    co_phone?: string;
  }) => Promise<boolean>;
}) {
  const [tz, setTz] = useState("America/Toronto");
  const [slots, setSlots] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [picked, setPicked] = useState<string | null>(null);
  const [day, setDay] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", email: "", phone: "" });
  const [errors, setErrors] = useState<{ name?: string; email?: string; phone?: string }>({});
  const [withCo, setWithCo] = useState(false);
  const [co, setCo] = useState({ name: "", email: "", phone: "" });
  const [sent, setSent] = useState(false);
  const [pending, start] = useTransition();

  function set<K extends keyof typeof form>(k: K, v: string) {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  }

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
    const e: { name?: string; email?: string; phone?: string } = {};
    if (!form.name.trim()) e.name = "Please enter your name.";
    if (!form.email.trim()) e.email = "Please enter your email.";
    else if (!isValidEmail(form.email)) e.email = "Enter a valid email address.";
    if (form.phone.trim() && !isValidPhoneCA(form.phone))
      e.phone = "Enter a valid phone, or leave it blank.";
    setErrors(e);
    if (Object.keys(e).length > 0) return;
    const coName = withCo ? co.name.trim() : "";
    start(async () => {
      const ok = await book({
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim() || undefined,
        start_at: picked,
        co_name: coName || undefined,
        co_email: coName ? co.email.trim() || undefined : undefined,
        co_phone: coName ? co.phone.trim() || undefined : undefined,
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
  const availableDays = new Set(byDay.keys());
  const keyToDate = (k: string) => {
    const [y, m, d] = k.split("-").map(Number);
    return new Date(y, m - 1, d, 12);
  };
  const dateToKey = (dt: Date) => `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
  const times = day ? (byDay.get(day) ?? []) : [];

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
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:gap-5">
            <Calendar
              mode="single"
              selected={day ? keyToDate(day) : undefined}
              onSelect={(dt) => {
                if (!dt) return;
                setDay(dateToKey(dt));
                setPicked(null);
              }}
              disabled={(dt) => !availableDays.has(dateToKey(dt))}
              className="rounded-lg border p-2"
            />
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              {day ? (
                <>
                  <p className="text-sm font-medium">
                    {fmtInTz(`${day}T12:00:00Z`, tz, { weekday: "long", month: "short", day: "numeric" })}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {times.map((s) => (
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
                  <p className="text-muted-foreground mt-1 text-xs">Times shown in {tz}.</p>
                </>
              ) : (
                <p className="text-muted-foreground text-sm">
                  Pick an available date to see open times.
                </p>
              )}
            </div>
          </div>
        )}

        {picked && (
          <div className="border-primary/20 flex flex-col gap-2 border-t pt-3">
            <p className="text-sm font-medium">
              Selected: {fmtInTz(picked, tz, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
            </p>
            <div className="grid gap-2 sm:grid-cols-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="bk-name">Your name</Label>
                <Input
                  id="bk-name"
                  placeholder="Jane Doe"
                  value={form.name}
                  onChange={(e) => set("name", e.target.value)}
                  aria-invalid={!!errors.name}
                  aria-describedby={errors.name ? "bk-name-err" : undefined}
                />
                <FieldError id="bk-name-err" message={errors.name} />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="bk-email">Email</Label>
                <Input
                  id="bk-email"
                  type="email"
                  placeholder="you@example.com"
                  value={form.email}
                  onChange={(e) => set("email", e.target.value)}
                  aria-invalid={!!errors.email}
                  aria-describedby={errors.email ? "bk-email-err" : undefined}
                />
                <FieldError id="bk-email-err" message={errors.email} />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="bk-phone">Phone (optional)</Label>
                <PhoneInput
                  id="bk-phone"
                  value={form.phone}
                  onChange={(v) => set("phone", v)}
                  aria-invalid={!!errors.phone}
                  aria-describedby={errors.phone ? "bk-phone-err" : undefined}
                />
                <FieldError id="bk-phone-err" message={errors.phone} />
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="accent-primary h-4 w-4"
                checked={withCo}
                onChange={(e) => setWithCo(e.target.checked)}
              />
              I&apos;m applying with someone (co-applicant)
            </label>
            {withCo && (
              <div className="grid gap-2 sm:grid-cols-3">
                <Input aria-label="Co-applicant name" placeholder="Co-applicant name" value={co.name} onChange={(e) => setCo({ ...co, name: e.target.value })} />
                <Input aria-label="Co-applicant email" type="email" placeholder="Co-applicant email" value={co.email} onChange={(e) => setCo({ ...co, email: e.target.value })} />
                <PhoneInput aria-label="Co-applicant phone" value={co.phone} onChange={(v) => setCo({ ...co, phone: v })} />
              </div>
            )}
            <Button type="button" className="w-fit" onClick={submit} disabled={pending}>
              Confirm booking
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
