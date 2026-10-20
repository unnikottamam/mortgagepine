"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Upload, FileText, Check, Download } from "lucide-react";
import type { Document } from "@/lib/api";
import { docTypeLabel, humanize } from "@/lib/labels";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const TYPES = [
  { value: "PAYSTUB", label: "Pay stub" },
  { value: "T4", label: "T4" },
  { value: "NOA", label: "Notice of Assessment" },
  { value: "BANK_STATEMENT", label: "Bank statement" },
  { value: "ID", label: "ID" },
  { value: "OTHER", label: "Other" },
];

const STATUS_VARIANT: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  PENDING: "secondary",
  EXTRACTED: "default",
  CONFIRMED: "outline",
  FAILED: "destructive",
};

export default function Documents({
  documents,
  uploadDoc,
  confirmDoc,
}: {
  documents: Document[];
  uploadDoc: (formData: FormData) => Promise<boolean>;
  confirmDoc: (docId: string, extracted: Record<string, unknown>) => Promise<boolean>;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [docType, setDocType] = useState("PAYSTUB");
  const fileRef = useRef<HTMLInputElement>(null);

  // While a document is still being extracted by the worker, poll for updates.
  useEffect(() => {
    if (!documents.some((d) => d.status === "PENDING")) return;
    const interval = setInterval(() => router.refresh(), 3000);
    const stop = setTimeout(() => clearInterval(interval), 30000);
    return () => {
      clearInterval(interval);
      clearTimeout(stop);
    };
  }, [documents, router]);

  function upload() {
    const file = fileRef.current?.files?.[0];
    if (!file) {
      toast.error("Choose a file first.");
      return;
    }
    const fd = new FormData();
    fd.set("doc_type", docType);
    fd.set("file", file);
    start(async () => {
      const ok = await uploadDoc(fd);
      if (ok) {
        if (fileRef.current) fileRef.current.value = "";
        toast.success("Uploaded");
        router.refresh();
      } else {
        toast.error("Upload failed.");
      }
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <Select value={docType} onValueChange={(v) => v && setDocType(String(v))}>
          <SelectTrigger className="w-full sm:w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {TYPES.map((t) => (
              <SelectItem key={t.value} value={t.value}>
                {t.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <input
          ref={fileRef}
          type="file"
          accept="image/*,application/pdf"
          className="text-muted-foreground file:bg-muted file:text-foreground flex-1 text-sm file:mr-3 file:rounded-md file:border-0 file:px-3 file:py-1.5 file:text-sm"
        />
        <Button type="button" onClick={upload} disabled={pending}>
          <Upload className="h-4 w-4" />
          Upload
        </Button>
      </div>

      {documents.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          No documents yet. Uploaded paystubs, T4s, and statements are auto-extracted for review.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {documents.map((d) => (
            <DocRow key={d.id} doc={d} confirmDoc={confirmDoc} />
          ))}
        </ul>
      )}
    </div>
  );
}

function DocRow({
  doc,
  confirmDoc,
}: {
  doc: Document;
  confirmDoc: (docId: string, extracted: Record<string, unknown>) => Promise<boolean>;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [open, setOpen] = useState(false);
  const [json, setJson] = useState(JSON.stringify(doc.extracted ?? {}, null, 2));

  function confirm() {
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(json);
    } catch {
      toast.error("Fields are not valid JSON.");
      return;
    }
    start(async () => {
      const ok = await confirmDoc(doc.id, parsed);
      if (ok) {
        toast.success("Confirmed");
        setOpen(false);
        router.refresh();
      } else {
        toast.error("Could not confirm.");
      }
    });
  }

  const superseded = !!doc.deleted_at;
  const purgeOn = superseded
    ? new Date(new Date(doc.deleted_at!).getTime() + 10 * 86400000).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
      })
    : "";

  return (
    <li className={`rounded-lg border ${superseded ? "opacity-60" : ""}`}>
      <div className="flex items-center justify-between gap-2 px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <FileText className="text-muted-foreground h-4 w-4 shrink-0" />
          <span className="truncate text-sm">{doc.filename}</span>
          <Badge variant="outline" className="shrink-0 text-[10px]">
            {docTypeLabel(doc.doc_type)}
          </Badge>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {superseded ? (
            <Badge variant="secondary" className="text-[10px]">
              Replaced · purges {purgeOn}
            </Badge>
          ) : (
            <Badge variant={STATUS_VARIANT[doc.status] ?? "secondary"}>{humanize(doc.status)}</Badge>
          )}
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Download"
            title="Download original"
            render={<a href={`/api/documents/${doc.id}`} />}
          >
            <Download className="h-4 w-4" />
          </Button>
          {!superseded && (
            <Button variant="ghost" size="sm" onClick={() => setOpen((o) => !o)}>
              {doc.status === "CONFIRMED" ? "View" : "Review"}
            </Button>
          )}
        </div>
      </div>
      {open && (
        <div className="flex flex-col gap-2 border-t p-3">
          <p className="text-muted-foreground text-xs">
            {doc.status === "PENDING"
              ? "AI extraction not configured — enter the fields, then confirm."
              : "Review the extracted fields and correct any errors before confirming."}
          </p>
          <Textarea
            value={json}
            onChange={(e) => setJson(e.target.value)}
            rows={6}
            className="font-mono text-xs"
          />
          <Button size="sm" className="w-fit" onClick={confirm} disabled={pending}>
            <Check className="h-4 w-4" />
            Confirm fields
          </Button>
        </div>
      )}
    </li>
  );
}
