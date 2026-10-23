"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Globe, Link2, ExternalLink } from "lucide-react";
import type { AgentProfile, SiteBlock, SiteBlockKind } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import BlocksEditor from "./BlocksEditor";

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
  uploadPhoto,
  removePhoto,
  siteUrl,
  siteBlocks,
  createBlock,
  updateBlock,
  removeBlock,
  reorderBlocks,
}: {
  profile: AgentProfile;
  userId: string;
  save: (
    data: Partial<Omit<AgentProfile, "email" | "has_photo" | "branding_enabled">>,
  ) => Promise<boolean>;
  uploadPhoto: (formData: FormData) => Promise<boolean>;
  removePhoto: () => Promise<boolean>;
  siteUrl: string;
  siteBlocks: SiteBlock[];
  createBlock: (kind: SiteBlockKind) => Promise<SiteBlock | null>;
  updateBlock: (id: string, patch: { data?: Record<string, unknown>; visible?: boolean }) => Promise<boolean>;
  removeBlock: (id: string) => Promise<boolean>;
  reorderBlocks: (ids: string[]) => Promise<boolean>;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const accent0 = profile.theme && typeof profile.theme.accent === "string" ? profile.theme.accent : "";
  const [form, setForm] = useState<Record<string, string>>({
    name: profile.name ?? "",
    title: profile.title ?? "",
    nmls_id: profile.nmls_id ?? "",
    signature: profile.signature ?? "",
    site_slug: profile.site_slug ?? "",
    custom_domain: profile.custom_domain ?? "",
    site_headline: profile.site_headline ?? "",
    site_about: profile.site_about ?? "",
    accent: accent0,
    ...Object.fromEntries(
      SOCIAL_FIELDS.map((f) => [f.key, profile[f.key] ?? ""]),
    ),
  });
  const enabled = profile.branding_enabled;
  const agentPageUrl = profile.site_slug && siteUrl ? `${siteUrl}/team/${profile.site_slug}` : "";

  function set(k: string, v: string) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  function submit() {
    start(async () => {
      const ok = await save({
        name: form.name.trim() || null,
        title: form.title.trim() || null,
        nmls_id: form.nmls_id.trim() || null,
        signature: form.signature.trim() || null,
        site_slug: form.site_slug.trim() || null,
        custom_domain: form.custom_domain.trim() || null,
        site_headline: form.site_headline.trim() || null,
        site_about: form.site_about.trim() || null,
        theme: form.accent.trim() ? { accent: form.accent.trim() } : null,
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
            <code className="text-xs">{"{{broker}}"}</code> work here too. See it rendered in the{" "}
            <strong>Email signature</strong> tab.
          </p>
        </div>
      </div>

      {/* --- Individual agent website --- */}
      <div className="flex flex-col gap-3 border-t pt-5">
        <div>
          <h3 className="text-sm font-semibold">My website</h3>
          <p className="text-muted-foreground text-sm">
            Your own public page under the brokerage site, at{" "}
            <code className="text-xs">/team/&lt;your-slug&gt;</code>.
          </p>
        </div>
        {!enabled ? (
          <p className="text-muted-foreground text-sm">
            Your brokerage hasn&apos;t enabled individual agent sites. An admin can turn this on in
            Brokerage settings.
          </p>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="site-slug">Page address (slug)</Label>
                <Input id="site-slug" placeholder="jane-smith" value={form.site_slug}
                  onChange={(e) => set("site_slug", e.target.value)} />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="site-accent">Accent colour</Label>
                <Input id="site-accent" placeholder="#4f46e5" value={form.accent}
                  onChange={(e) => set("accent", e.target.value)} />
                <span className="text-muted-foreground text-xs">Makes your page look distinct. Hex, e.g. #0ea5e9.</span>
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="site-domain">Your own domain (optional)</Label>
              <Input id="site-domain" placeholder="janesmith.ca" value={form.custom_domain}
                onChange={(e) => set("custom_domain", e.target.value)} />
              <span className="text-muted-foreground text-xs">
                Point your domain&apos;s DNS at MortgagePine and it&apos;ll serve your site at the root.
                See your admin / DEPLOY docs for the exact record.
              </span>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="site-headline">Headline</Label>
              <Input id="site-headline" placeholder="Mortgages made simple" value={form.site_headline}
                onChange={(e) => set("site_headline", e.target.value)} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="site-about">About you</Label>
              <Textarea id="site-about" rows={3} value={form.site_about}
                onChange={(e) => set("site_about", e.target.value)} />
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <a href="/my-site" className="bg-primary text-primary-foreground rounded-lg px-4 py-2 text-sm font-medium">
                Open my site builder
              </a>
              {agentPageUrl && (
                <a href={agentPageUrl} target="_blank" rel="noreferrer"
                   className="text-primary inline-flex w-fit items-center gap-1 text-sm hover:underline">
                  <ExternalLink className="h-3.5 w-3.5" /> View my page
                </a>
              )}
            </div>
          </>
        )}
      </div>

      <Button type="button" className="w-fit" onClick={submit} disabled={pending}>
        Save profile
      </Button>

      {enabled && (
        <div className="border-t pt-5">
          <BlocksEditor
            initialBlocks={siteBlocks}
            create={createBlock}
            update={updateBlock}
            remove={removeBlock}
            reorder={reorderBlocks}
          />
        </div>
      )}
    </div>
  );
}
