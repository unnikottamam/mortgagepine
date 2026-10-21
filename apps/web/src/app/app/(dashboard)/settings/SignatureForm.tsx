"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { OrgSettings } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const DEFAULT_SIGNATURE = "Warm regards,\n{{agent}}\n{{broker}}";
const MERGE_FIELDS = [
  "{{agent}}", "{{broker}}", "{{website}}", "{{linkedin}}",
  "{{facebook}}", "{{instagram}}", "{{twitter}}",
];

export default function SignatureForm({
  signature,
  save,
  preview,
}: {
  signature: string | null;
  save: (data: Partial<OrgSettings>) => Promise<boolean>;
  preview: (data: {
    subject: string;
    body: string;
    signature?: string;
  }) => Promise<{ subject: string; html: string } | null>;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [value, setValue] = useState(signature ?? DEFAULT_SIGNATURE);
  const [, startPreview] = useTransition();
  const [html, setHtml] = useState<string | null>(null);

  // Live preview: render the signature inside the real email layout (logo +
  // social icons) via the same endpoint a send uses. Debounced on edits.
  useEffect(() => {
    const t = setTimeout(() => {
      startPreview(async () => {
        // Render the signature as the styled block, using the in-progress value.
        const r = await preview({ subject: "", body: "{{signature}}", signature: value });
        setHtml(r?.html ?? null);
      });
    }, 400);
    return () => clearTimeout(t);
  }, [value, preview]);

  function submit() {
    start(async () => {
      const ok = await save({ email_signature: value.trim() });
      if (ok) {
        toast.success("Signature saved");
        router.refresh();
      } else toast.error("Could not save the signature.");
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-muted-foreground text-sm">
        Appended to emails wherever a template includes{" "}
        <code className="text-xs">{"{{signature}}"}</code>. It can use merge fields too, e.g.{" "}
        <code className="text-xs">{"{{agent}}"}</code> and{" "}
        <code className="text-xs">{"{{broker}}"}</code>.
      </p>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="signature">Email signature</Label>
        <Textarea
          id="signature"
          rows={5}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={DEFAULT_SIGNATURE}
        />
        <div className="text-muted-foreground flex flex-wrap items-center gap-1 text-xs">
          <span>Merge fields:</span>
          {MERGE_FIELDS.map((f) => (
            <code key={f} className="bg-muted rounded px-1 py-0.5">{f}</code>
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <p className="text-muted-foreground text-xs font-medium">
          Preview — how it looks in a sent email (logo &amp; social icons included)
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
      <Button type="button" className="w-fit" onClick={submit} disabled={pending}>
        Save signature
      </Button>
    </div>
  );
}
