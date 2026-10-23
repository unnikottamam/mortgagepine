"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Upload, FileText, Check, Download } from "lucide-react";
import type { Document } from "@/lib/api";
import { docTypeLabel, humanize } from "@/lib/labels";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

// The common documents a mortgage file needs. `type` is the underlying
// DocumentType enum (drives AI extraction); `label` is what's stored as the
// document name. "__custom__" reveals a free-text field for anything else.
const DOC_OPTIONS: { value: string; label: string; type: string }[] = [
  { value: "PAYSTUB", label: "Pay stub", type: "PAYSTUB" },
  { value: "T4", label: "T4 slip", type: "T4" },
  { value: "NOA", label: "Notice of Assessment", type: "NOA" },
  { value: "BANK_STATEMENT", label: "Bank statement", type: "BANK_STATEMENT" },
  { value: "ID", label: "Government ID", type: "ID" },
  { value: "T1", label: "T1 General / tax return", type: "OTHER" },
  { value: "EMPLOYMENT_LETTER", label: "Employment letter", type: "OTHER" },
  { value: "VOID_CHEQUE", label: "Void cheque / PAD form", type: "OTHER" },
  { value: "MORTGAGE_STATEMENT", label: "Mortgage statement", type: "OTHER" },
  { value: "PROPERTY_TAX", label: "Property tax bill", type: "OTHER" },
  { value: "PURCHASE_AGREEMENT", label: "Purchase agreement", type: "OTHER" },
  { value: "MLS_LISTING", label: "MLS listing", type: "OTHER" },
  { value: "GIFT_LETTER", label: "Gift letter", type: "OTHER" },
  { value: "__custom__", label: "Other…", type: "OTHER" },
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
  const [choice, setChoice] = useState("PAYSTUB");
  const [customName, setCustomName] = useState("");
  const isCustom = choice === "__custom__";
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
    const opt = DOC_OPTIONS.find((o) => o.value === choice) ?? DOC_OPTIONS[0];
    // For the extraction enum types (value === type) keep the name empty so the
    // type label is shown; otherwise store the option label, or the custom name.
    const name = isCustom ? customName.trim() : opt.value === opt.type ? "" : opt.label;
    const fd = new FormData();
    fd.set("doc_type", opt.type);
    if (name) fd.set("name", name);
    fd.set("file", file);
    start(async () => {
      const ok = await uploadDoc(fd);
      if (ok) {
        if (fileRef.current) fileRef.current.value = "";
        setCustomName("");
        toast.success("Uploaded");
        router.refresh();
      } else {
        toast.error("Upload failed.");
      }
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Select value={choice} onValueChange={(v) => v && setChoice(String(v))}>
            <SelectTrigger className="w-full sm:w-56">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {DOC_OPTIONS.map((t) => (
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
        {isCustom && (
          <Input
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
            placeholder="Document name (optional) — e.g. Separation agreement"
            className="sm:w-80"
          />
        )}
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
          <span className="truncate text-sm">{doc.name || doc.filename}</span>
          <Badge variant="outline" className="shrink-0 text-[10px]">
            {doc.name || docTypeLabel(doc.doc_type)}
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
