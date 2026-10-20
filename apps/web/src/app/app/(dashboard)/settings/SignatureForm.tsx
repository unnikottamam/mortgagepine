"use client";

import { useState, useTransition } from "react";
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
}: {
  signature: string | null;
  save: (data: Partial<OrgSettings>) => Promise<boolean>;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [value, setValue] = useState(signature ?? DEFAULT_SIGNATURE);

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
      <div className="rounded-lg border bg-muted/30 p-3">
        <p className="text-muted-foreground mb-1 text-xs font-medium">Preview</p>
        <pre className="text-foreground font-sans text-sm whitespace-pre-wrap">
          {value
            .replaceAll("{{agent}}", "Dana Agent")
            .replaceAll("{{broker}}", "Acme Mortgage") || "—"}
        </pre>
      </div>
      <Button type="button" className="w-fit" onClick={submit} disabled={pending}>
        Save signature
      </Button>
    </div>
  );
}
