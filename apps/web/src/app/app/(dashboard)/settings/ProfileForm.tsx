"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Globe, Link2 } from "lucide-react";
import type { AgentProfile } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const SOCIAL_FIELDS = [
  { key: "social_website", label: "Website", merge: "{{website}}", icon: Globe, ph: "https://yoursite.ca" },
  { key: "social_linkedin", label: "LinkedIn", merge: "{{linkedin}}", icon: Link2, ph: "https://linkedin.com/in/…" },
  { key: "social_facebook", label: "Facebook", merge: "{{facebook}}", icon: Link2, ph: "https://facebook.com/…" },
  { key: "social_instagram", label: "Instagram", merge: "{{instagram}}", icon: Link2, ph: "https://instagram.com/…" },
  { key: "social_twitter", label: "X / Twitter", merge: "{{twitter}}", icon: Link2, ph: "https://x.com/…" },
] as const;

type SocialKey = (typeof SOCIAL_FIELDS)[number]["key"];

export default function ProfileForm({
  profile,
  userId,
  save,
  preview,
  uploadPhoto,
  removePhoto,
}: {
  profile: AgentProfile;
  userId: string;
  save: (
    data: Partial<Omit<AgentProfile, "email" | "has_photo" | "branding_enabled">>,
  ) => Promise<boolean>;
  preview: (data: {
    subject: string;
    body: string;
    signature?: string;
  }) => Promise<{ subject: string; html: string } | null>;
  uploadPhoto: (formData: FormData) => Promise<boolean>;
  removePhoto: () => Promise<boolean>;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [form, setForm] = useState<Record<string, string>>({
    name: profile.name ?? "",
    title: profile.title ?? "",
    nmls_id: profile.nmls_id ?? "",
    signature: profile.signature ?? "",
    ...Object.fromEntries(
      SOCIAL_FIELDS.map((f) => [f.key, profile[f.key] ?? ""]),
    ),
  });
  const [, startPreview] = useTransition();
  const [html, setHtml] = useState<string | null>(null);
  const enabled = profile.branding_enabled;

  function set(k: string, v: string) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  // Live signature preview — rendered as the acting agent, so it reflects the
  // agent's own branding exactly as a real send will (when the brokerage allows).
  useEffect(() => {
    if (!enabled) return;
    const t = setTimeout(() => {
      startPreview(async () => {
        const r = await preview({
          subject: "",
          body: "{{signature}}",
          signature: form.signature || undefined,
        });
        setHtml(r?.html ?? null);
      });
    }, 400);
    return () => clearTimeout(t);
  }, [form.signature, preview, enabled]);

  function submit() {
    start(async () => {
      const ok = await save({
        name: form.name.trim() || null,
        title: form.title.trim() || null,
        nmls_id: form.nmls_id.trim() || null,
        signature: form.signature.trim() || null,
        ...Object.fromEntries(
          SOCIAL_FIELDS.map((f) => [f.key, (form[f.key as SocialKey] as string).trim() || null]),
        ),
      });
      if (ok) {
        toast.success("Profile saved");
        router.refresh();
      } else toast.error("Could not save your profile.");
    });
  }

  const photoRef = useRef<HTMLInputElement>(null);

  function onPhotoFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      toast.error("Image too large (max 2 MB).");
      return;
    }
    const fd = new FormData();
    fd.set("file", file);
    start(async () => {
      const ok = await uploadPhoto(fd);
      if (photoRef.current) photoRef.current.value = "";
      if (ok) {
        toast.success("Photo updated");
        router.refresh();
      } else toast.error("Upload failed — image files up to 2 MB only.");
    });
  }

  function removePhotoNow() {
    start(async () => {
      const ok = await removePhoto();
      if (ok) {
        toast.success("Photo removed");
        router.refresh();
      } else toast.error("Could not remove.");
    });
  }

  return (
    <div className="flex flex-col gap-5">
      <p className="text-muted-foreground text-sm">
        Your personal details and branding. These appear in emails you send
        {enabled ? (
          " — your own signature, links and headshot override the brokerage defaults."
        ) : (
          " where your brokerage permits."
        )}
      </p>

      {!enabled && (
        <div className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
          Your brokerage currently sends all email under the <strong>brokerage</strong> branding.
          Your name and NMLS ID are still used, but your personal signature, social links and
          headshot below won&apos;t appear in sent emails until an administrator enables agent
          branding in <em>Brokerage</em> settings. You can still fill them in now.
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="profile-name">Your name</Label>
          <Input
            id="profile-name"
            placeholder="Jane Agent"
            value={form.name}
            onChange={(e) => set("name", e.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="profile-title">Title</Label>
          <Input
            id="profile-title"
            placeholder="Mortgage Agent, Level 2"
            value={form.title}
            onChange={(e) => set("title", e.target.value)}
          />
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="profile-nmls">Licence / NMLS ID</Label>
        <Input
          id="profile-nmls"
          placeholder="M12345678"
          value={form.nmls_id}
          onChange={(e) => set("nmls_id", e.target.value)}
        />
        <p className="text-muted-foreground text-xs">
          Your personal licence number, shown with your name where required.
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <Label>Your headshot</Label>
        <div className="flex flex-wrap items-center gap-3">
          {profile.has_photo && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={`/api/agent-photo/${userId}`}
              alt="Your photo"
              className="h-14 w-14 rounded-full border object-cover"
            />
          )}
          <input
            ref={photoRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            disabled={pending}
            onChange={onPhotoFile}
            className="text-muted-foreground file:bg-muted file:text-foreground text-sm file:mr-3 file:rounded-md file:border-0 file:px-3 file:py-1.5 file:text-sm"
          />
          {profile.has_photo && (
            <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={removePhotoNow}>
              Remove
            </Button>
          )}
        </div>
        <p className="text-muted-foreground text-xs">
          Shown in your email signature. PNG, JPG or WEBP, up to 2 MB.
        </p>
      </div>

      <div className="flex flex-col gap-3 border-t pt-5">
        <h3 className="text-sm font-semibold">Your links</h3>
        {SOCIAL_FIELDS.map((f) => (
          <div key={f.key} className="flex flex-col gap-1.5">
            <Label htmlFor={f.key} className="flex items-center gap-1.5">
              <f.icon className="text-muted-foreground h-3.5 w-3.5" /> {f.label}
              <code className="text-muted-foreground text-xs">{f.merge}</code>
            </Label>
            <Input
              id={f.key}
              type="url"
              placeholder={f.ph}
              value={form[f.key as SocialKey] as string}
              onChange={(e) => set(f.key, e.target.value)}
            />
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-3 border-t pt-5">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="profile-signature">Your email signature</Label>
          <Textarea
            id="profile-signature"
            rows={5}
            value={form.signature}
            onChange={(e) => set("signature", e.target.value)}
            placeholder={"Warm regards,\n{{agent}}\n{{broker}}"}
          />
          <p className="text-muted-foreground text-xs">
            Leave blank to use the brokerage default. Merge fields like{" "}
            <code className="text-xs">{"{{agent}}"}</code> and{" "}
            <code className="text-xs">{"{{broker}}"}</code> work here too.
          </p>
        </div>
        {enabled && (
          <div className="flex flex-col gap-1.5">
            <p className="text-muted-foreground text-xs font-medium">
              Preview — your signature in a sent email
            </p>
            <div className="overflow-hidden rounded-lg border">
              <iframe
                title="Signature preview"
                className="h-80 w-full bg-white"
                sandbox=""
                srcDoc={html ?? ""}
              />
            </div>
          </div>
        )}
      </div>

      <Button type="button" className="w-fit" onClick={submit} disabled={pending}>
        Save profile
      </Button>
    </div>
  );
}
