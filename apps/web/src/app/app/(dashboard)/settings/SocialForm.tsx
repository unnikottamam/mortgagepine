"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Globe, Link2 } from "lucide-react";
import type { OrgSettings } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const FIELDS = [
  { key: "social_website", label: "Website", merge: "{{website}}", icon: Globe, ph: "https://yourbrokerage.ca" },
  { key: "social_linkedin", label: "LinkedIn", merge: "{{linkedin}}", icon: Link2, ph: "https://linkedin.com/in/…" },
  { key: "social_facebook", label: "Facebook", merge: "{{facebook}}", icon: Link2, ph: "https://facebook.com/…" },
  { key: "social_instagram", label: "Instagram", merge: "{{instagram}}", icon: Link2, ph: "https://instagram.com/…" },
  { key: "social_twitter", label: "X / Twitter", merge: "{{twitter}}", icon: Link2, ph: "https://x.com/…" },
] as const;

export default function SocialForm({
  settings,
  save,
}: {
  settings: OrgSettings;
  save: (data: Partial<OrgSettings>) => Promise<boolean>;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [form, setForm] = useState<Record<string, string>>(
    Object.fromEntries(FIELDS.map((f) => [f.key, settings[f.key] ?? ""])),
  );

  function submit() {
    start(async () => {
      const ok = await save(Object.fromEntries(FIELDS.map((f) => [f.key, form[f.key]])));
      if (ok) {
        toast.success("Links saved");
        router.refresh();
      } else toast.error("Could not save the links.");
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-muted-foreground text-sm">
        Add your web and social links. Each is available as a merge field in email templates and
        your signature (shown beside the field).
      </p>
      {FIELDS.map((f) => (
        <div key={f.key} className="flex flex-col gap-1.5">
          <Label htmlFor={f.key} className="flex items-center gap-1.5">
            <f.icon className="text-muted-foreground h-3.5 w-3.5" /> {f.label}
            <code className="text-muted-foreground text-xs">{f.merge}</code>
          </Label>
          <Input
            id={f.key}
            type="url"
            placeholder={f.ph}
            value={form[f.key]}
            onChange={(e) => setForm((x) => ({ ...x, [f.key]: e.target.value }))}
          />
        </div>
      ))}
      <Button type="button" className="w-fit" onClick={submit} disabled={pending}>
        Save links
      </Button>
    </div>
  );
}
