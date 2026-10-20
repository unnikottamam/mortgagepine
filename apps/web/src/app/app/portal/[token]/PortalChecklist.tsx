"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CheckCircle2, Clock, Upload, FileCheck } from "lucide-react";
import type { ChecklistItem } from "@/lib/api";
import { Button } from "@/components/ui/button";

const STATUS: Record<string, { label: string; cls: string; Icon: typeof Clock }> = {
  MISSING: { label: "Needed", cls: "text-muted-foreground", Icon: Clock },
  UPLOADED: { label: "Received — under review", cls: "text-amber-600 dark:text-amber-400", Icon: FileCheck },
  CONFIRMED: { label: "Verified", cls: "text-emerald-600 dark:text-emerald-400", Icon: CheckCircle2 },
};

export default function PortalChecklist({
  items,
  upload,
}: {
  items: ChecklistItem[];
  upload: (itemId: string, formData: FormData) => Promise<boolean>;
}) {
  return (
    <ul className="flex flex-col gap-2">
      {items.map((item) => (
        <Row key={item.id} item={item} upload={upload} />
      ))}
    </ul>
  );
}

function Row({
  item,
  upload,
}: {
  item: ChecklistItem;
  upload: (itemId: string, formData: FormData) => Promise<boolean>;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState(false);
  const s = STATUS[item.status] ?? STATUS.MISSING;

  function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      toast.error("File is too large (max 15 MB).");
      return;
    }
    const fd = new FormData();
    fd.set("file", file);
    setBusy(true);
    start(async () => {
      const ok = await upload(item.id, fd);
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
      if (ok) {
        toast.success(`Uploaded ${item.label}`);
        router.refresh();
      } else {
        toast.error("Upload failed. Please try again.");
      }
    });
  }

  return (
    <li className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2.5">
      <div className="flex min-w-0 flex-col">
        <span className="flex items-center gap-1.5 text-sm font-medium">
          {item.label}
          {item.required && <span className="text-destructive" aria-hidden="true">*</span>}
        </span>
        <span className={`flex items-center gap-1 text-xs ${s.cls}`}>
          <s.Icon className="h-3.5 w-3.5" aria-hidden="true" />
          {s.label}
          {item.filename ? ` · ${item.filename}` : ""}
        </span>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*,application/pdf"
        className="hidden"
        onChange={onFile}
      />
      <Button
        type="button"
        size="sm"
        variant={item.status === "MISSING" ? "default" : "outline"}
        disabled={pending || busy}
        onClick={() => inputRef.current?.click()}
      >
        <Upload className="h-3.5 w-3.5" />
        {item.status === "MISSING" ? "Upload" : "Replace"}
      </Button>
    </li>
  );
}
