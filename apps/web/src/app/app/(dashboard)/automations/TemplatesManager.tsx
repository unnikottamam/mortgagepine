"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, Pencil, Trash2, Eye } from "lucide-react";
import type { EmailTemplate } from "@/lib/api";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const MERGE_FIELDS = [
  "{{first_name}}", "{{last_name}}", "{{full_name}}", "{{email}}",
  "{{broker}}", "{{agent}}", "{{website}}", "{{linkedin}}", "{{facebook}}",
  "{{instagram}}", "{{twitter}}", "{{signature}}",
];
const SIG = "{{signature}}";

// Client-side {{merge}} renderer mirroring the backend's (preview only).
function renderMerge(text: string, values: Record<string, string>): string {
  return (text || "").replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k) => values[k] ?? "");
}
const SUBJECT_PH = "e.g. {{first_name}}, your mortgage pre-approval next steps";
const BODY_PH =
  "Hi {{first_name}},\n\nThanks for reaching out to {{broker}}. I'm {{agent}} and I'll help "
  + "with your mortgage — when's a good time for a quick call?\n\n{{signature}}";

type Draft = { name: string; subject: string; body: string };
const EMPTY: Draft = { name: "", subject: "", body: "" };

export default function TemplatesManager({
  templates,
  save,
  remove,
  previewValues,
  signatureTemplate,
}: {
  templates: EmailTemplate[];
  save: (id: string | null, data: Draft) => Promise<boolean>;
  remove: (id: string) => Promise<boolean>;
  previewValues: Record<string, string>;
  signatureTemplate: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [withSignature, setWithSignature] = useState(true);
  const [preview, setPreview] = useState(false);

  function openNew() {
    setDraft(EMPTY);
    setWithSignature(true); // new templates attach the signature by default
    setPreview(false);
    setEditing("new");
  }
  function openEdit(t: EmailTemplate) {
    setDraft({ name: t.name, subject: t.subject, body: t.body });
    setWithSignature(t.body.includes(SIG));
    setPreview(false);
    setEditing(t.id);
  }

  // Resolve {{signature}} then all other fields for the preview.
  const previewCtx = { ...previewValues, signature: renderMerge(signatureTemplate, previewValues) };
  const bodyForPreview = (() => {
    let b = draft.body.trim().replace(/\n*\{\{\s*signature\s*\}\}\s*$/, "").trimEnd();
    if (withSignature) b = `${b}\n\n${SIG}`;
    return renderMerge(b, previewCtx);
  })();
  const subjectForPreview = renderMerge(draft.subject, previewCtx);
  function onSave() {
    if (!draft.name.trim() || !draft.subject.trim() || !draft.body.trim()) {
      toast.error("Name, subject and body are required.");
      return;
    }
    // Normalize: strip any trailing {{signature}}, then re-add if the box is checked.
    let body = draft.body.trim().replace(/\n*\{\{\s*signature\s*\}\}\s*$/, "").trimEnd();
    if (withSignature) body = `${body}\n\n${SIG}`;
    start(async () => {
      const ok = await save(editing === "new" ? null : editing, { ...draft, body });
      if (ok) {
        toast.success("Template saved");
        setEditing(null);
        router.refresh();
      } else toast.error("Could not save template.");
    });
  }
  function onDelete(id: string) {
    start(async () => {
      const ok = await remove(id);
      if (ok) {
        toast.success("Template deleted");
        router.refresh();
      } else toast.error("Could not delete.");
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <p className="text-muted-foreground text-sm">
          Reusable emails sent manually or via sequences.
        </p>
        <Button size="sm" onClick={openNew}>
          <Plus className="h-4 w-4" /> New template
        </Button>
      </div>

      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <div className="flex items-center justify-between gap-2 pr-6">
              <DialogTitle>{editing === "new" ? "New template" : "Edit template"}</DialogTitle>
              <Button type="button" variant="outline" size="sm" onClick={() => setPreview((p) => !p)}>
                <Eye className="h-4 w-4" /> {preview ? "Edit" : "Preview"}
              </Button>
            </div>
          </DialogHeader>
          {preview ? (
            <div className="flex flex-col gap-2">
              <p className="text-muted-foreground text-xs">
                Preview with sample data — merge fields and your signature resolved.
              </p>
              <div className="rounded-lg border">
                <div className="border-b px-3 py-2 text-sm">
                  <span className="text-muted-foreground">Subject: </span>
                  <span className="font-medium">{subjectForPreview || "—"}</span>
                </div>
                <div className="px-3 py-3 text-sm whitespace-pre-wrap">
                  {bodyForPreview || "—"}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="tpl-name">Name</Label>
                <Input id="tpl-name" placeholder="e.g. Welcome / intro" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="tpl-subject">Subject</Label>
                <Input id="tpl-subject" placeholder={SUBJECT_PH} value={draft.subject} onChange={(e) => setDraft({ ...draft, subject: e.target.value })} />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="tpl-body">Body</Label>
                <Textarea id="tpl-body" rows={12} className="min-h-56 resize-y" placeholder={BODY_PH} value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} />
                <div className="text-muted-foreground flex flex-wrap items-center gap-1 text-xs">
                  <span>Merge fields:</span>
                  {MERGE_FIELDS.map((f) => (
                    <code key={f} className="bg-muted rounded px-1 py-0.5">{f}</code>
                  ))}
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox checked={withSignature} onCheckedChange={(c) => setWithSignature(c === true)} />
                Attach my signature at the bottom
                <span className="text-muted-foreground text-xs">(edit it in Settings → Email signature)</span>
              </label>
            </div>
          )}
          <DialogFooter>
            <Button size="sm" variant="ghost" onClick={() => setEditing(null)} disabled={pending}>
              Cancel
            </Button>
            <Button size="sm" onClick={onSave} disabled={pending}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {templates.length === 0 ? (
        <p className="text-muted-foreground text-sm">No templates yet.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {templates.map((t) => (
            <li key={t.id} className="flex items-center justify-between rounded-lg border px-3 py-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{t.name}</p>
                <p className="text-muted-foreground truncate text-xs">{t.subject}</p>
              </div>
              <div className="flex shrink-0 gap-1">
                <Button variant="ghost" size="icon-sm" onClick={() => openEdit(t)} aria-label="Edit">
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button variant="ghost" size="icon-sm" onClick={() => onDelete(t.id)} disabled={pending} aria-label="Delete">
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
