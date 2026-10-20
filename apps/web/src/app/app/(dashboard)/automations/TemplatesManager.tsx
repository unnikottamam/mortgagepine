"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, Pencil, Trash2 } from "lucide-react";
import type { EmailTemplate } from "@/lib/api";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type Draft = { name: string; subject: string; body: string };
const EMPTY: Draft = { name: "", subject: "", body: "" };

export default function TemplatesManager({
  templates,
  save,
  remove,
}: {
  templates: EmailTemplate[];
  save: (id: string | null, data: Draft) => Promise<boolean>;
  remove: (id: string) => Promise<boolean>;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY);

  function openNew() {
    setDraft(EMPTY);
    setEditing("new");
  }
  function openEdit(t: EmailTemplate) {
    setDraft({ name: t.name, subject: t.subject, body: t.body });
    setEditing(t.id);
  }
  function onSave() {
    if (!draft.name.trim() || !draft.subject.trim() || !draft.body.trim()) {
      toast.error("Name, subject and body are required.");
      return;
    }
    start(async () => {
      const ok = await save(editing === "new" ? null : editing, draft);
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
          Reusable emails. Merge fields:{" "}
          <code className="text-xs">
            {"{{first_name}} {{last_name}} {{full_name}} {{email}} {{broker}} {{agent}}"}
          </code>
        </p>
        <Button size="sm" onClick={openNew}>
          <Plus className="h-4 w-4" /> New template
        </Button>
      </div>

      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing === "new" ? "New template" : "Edit template"}</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="tpl-name">Name</Label>
              <Input id="tpl-name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="tpl-subject">Subject</Label>
              <Input id="tpl-subject" value={draft.subject} onChange={(e) => setDraft({ ...draft, subject: e.target.value })} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="tpl-body">Body</Label>
              <Textarea id="tpl-body" rows={6} value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} />
            </div>
          </div>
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
