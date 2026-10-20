"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { SiteContent } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export default function SiteForm({
  site,
  save,
  orgId,
  uploadLogo,
  removeLogo,
  uploadPerson,
  removePerson,
}: {
  site: SiteContent;
  save: (data: Partial<SiteContent>) => Promise<boolean>;
  orgId: string;
  uploadLogo: (formData: FormData) => Promise<boolean>;
  removeLogo: () => Promise<boolean>;
  uploadPerson: (formData: FormData) => Promise<boolean>;
  removePerson: () => Promise<boolean>;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [form, setForm] = useState({
    site_headline: site.site_headline ?? "",
    site_subheadline: site.site_subheadline ?? "",
    site_about: site.site_about ?? "",
    site_cta: site.site_cta ?? "",
  });

  function set<K extends keyof typeof form>(k: K, v: string) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  function submit() {
    start(async () => {
      const ok = await save({
        site_headline: form.site_headline.trim() || null,
        site_subheadline: form.site_subheadline.trim() || null,
        site_about: form.site_about.trim() || null,
        site_cta: form.site_cta.trim() || null,
      });
      if (ok) {
        toast.success("Website updated");
        router.refresh();
      } else toast.error("Could not save.");
    });
  }

  const fileRef = useRef<HTMLInputElement>(null);

  function onLogoFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      toast.error("Image too large (max 2 MB).");
      return;
    }
    const fd = new FormData();
    fd.set("file", file);
    start(async () => {
      const ok = await uploadLogo(fd);
      if (fileRef.current) fileRef.current.value = "";
      if (ok) {
        toast.success("Logo updated");
        router.refresh();
      } else toast.error("Upload failed — image files up to 2 MB only.");
    });
  }

  function removeLogoNow() {
    start(async () => {
      const ok = await removeLogo();
      if (ok) {
        toast.success("Logo removed");
        router.refresh();
      } else toast.error("Could not remove.");
    });
  }

  const personRef = useRef<HTMLInputElement>(null);

  function onPersonFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      toast.error("Image too large (max 2 MB).");
      return;
    }
    const fd = new FormData();
    fd.set("file", file);
    start(async () => {
      const ok = await uploadPerson(fd);
      if (personRef.current) personRef.current.value = "";
      if (ok) {
        toast.success("Photo updated");
        router.refresh();
      } else toast.error("Upload failed — image files up to 2 MB only.");
    });
  }

  function removePersonNow() {
    start(async () => {
      const ok = await removePerson();
      if (ok) {
        toast.success("Photo removed");
        router.refresh();
      } else toast.error("Could not remove.");
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-muted-foreground text-sm">
        This content shows on your public broker site. Leave a field blank to use the default.
      </p>

      <div className="flex flex-col gap-2">
        <Label>Brokerage logo</Label>
        <div className="flex flex-wrap items-center gap-3">
          {site.has_logo && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={`/api/org-logo/${orgId}`}
              alt="Site logo"
              className="h-12 w-auto max-w-[160px] rounded border object-contain"
            />
          )}
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/svg+xml"
            disabled={pending}
            onChange={onLogoFile}
            className="text-muted-foreground file:bg-muted file:text-foreground text-sm file:mr-3 file:rounded-md file:border-0 file:px-3 file:py-1.5 file:text-sm"
          />
          {site.has_logo && (
            <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={removeLogoNow}>
              Remove
            </Button>
          )}
        </div>
        <p className="text-muted-foreground text-xs">Shown on your site and as the email header. PNG, JPG, WEBP or SVG, up to 2 MB.</p>
      </div>

      <div className="flex flex-col gap-2">
        <Label>Your photo (headshot)</Label>
        <div className="flex flex-wrap items-center gap-3">
          {site.has_person_image && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={`/api/org-photo/${orgId}`}
              alt="Your photo"
              className="h-14 w-14 rounded-full border object-cover"
            />
          )}
          <input
            ref={personRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            disabled={pending}
            onChange={onPersonFile}
            className="text-muted-foreground file:bg-muted file:text-foreground text-sm file:mr-3 file:rounded-md file:border-0 file:px-3 file:py-1.5 file:text-sm"
          />
          {site.has_person_image && (
            <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={removePersonNow}>
              Remove
            </Button>
          )}
        </div>
        <p className="text-muted-foreground text-xs">A friendly headshot — shown on your site and in your email signature. PNG, JPG or WEBP, up to 2 MB.</p>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="site-headline">Headline</Label>
        <Input
          id="site-headline"
          placeholder="Your mortgage, handled with care."
          value={form.site_headline}
          onChange={(e) => set("site_headline", e.target.value)}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="site-subheadline">Subheadline</Label>
        <Textarea
          id="site-subheadline"
          rows={2}
          placeholder="See what you can afford in seconds, then get a personalized quote."
          value={form.site_subheadline}
          onChange={(e) => set("site_subheadline", e.target.value)}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="site-about">About you (optional)</Label>
        <Textarea
          id="site-about"
          rows={4}
          placeholder="A few sentences about you and how you help clients."
          value={form.site_about}
          onChange={(e) => set("site_about", e.target.value)}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="site-cta">Call-to-action button label</Label>
        <Input
          id="site-cta"
          placeholder="Request a call back"
          value={form.site_cta}
          onChange={(e) => set("site_cta", e.target.value)}
        />
      </div>
      <Button type="button" className="w-fit" onClick={submit} disabled={pending}>
        Save website
      </Button>
    </div>
  );
}
