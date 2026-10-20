"use client";

import { useState, useTransition } from "react";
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
}: {
  site: SiteContent;
  save: (data: SiteContent) => Promise<boolean>;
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

  return (
    <div className="flex flex-col gap-4">
      <p className="text-muted-foreground text-sm">
        This content shows on your public broker site. Leave a field blank to use the default.
      </p>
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
