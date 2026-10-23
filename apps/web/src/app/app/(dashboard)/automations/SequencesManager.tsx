"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, Pencil, Trash2, X } from "lucide-react";
import type { EmailTemplate, SequenceSavePayload, SequenceSummary } from "@/lib/api";
import { dealStageLabel } from "@/lib/labels";
import { Badge } from "@/components/ui/badge";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const STAGES = [
  "INQUIRY", "PRE_QUAL", "PRE_APPROVAL", "APPLICATION", "PROCESSING",
  "UNDERWRITING", "CONDITIONAL_APPROVAL", "CLEAR_TO_CLOSE", "FUNDED", "POST_CLOSE",
];

type Step = { template_id: string; delay_hours: number; channel: string };
type Draft = {
  id: string | null;
  name: string;
  trigger: string;
  trigger_stage: string | null;
  active: boolean;
  steps: Step[];
};

const EMPTY: Draft = {
  id: null, name: "", trigger: "MANUAL", trigger_stage: null, active: true, steps: [],
};

export default function SequencesManager({
  sequences,
  templates,
  load,
  save,
  remove,
}: {
  sequences: SequenceSummary[];
  templates: EmailTemplate[];
  load: (id: string) => Promise<Draft | null>;
  save: (id: string | null, payload: SequenceSavePayload) => Promise<boolean>;
  remove: (id: string) => Promise<boolean>;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [draft, setDraft] = useState<Draft | null>(null);

  function openNew() {
    setDraft({ ...EMPTY, steps: [] });
  }
  function openEdit(id: string) {
    start(async () => {
      const d = await load(id);
      if (d) setDraft(d);
      else toast.error("Could not load sequence.");
    });
  }
  function onSave() {
    if (!draft) return;
    if (!draft.name.trim()) {
      toast.error("Name is required.");
      return;
    }
    if (draft.trigger === "DEAL_STAGE" && !draft.trigger_stage) {
      toast.error("Pick a stage for a stage trigger.");
      return;
    }
    if (draft.steps.some((s) => !s.template_id)) {
      toast.error("Every step needs a template.");
      return;
    }
    const payload: SequenceSavePayload = {
      name: draft.name.trim(),
      trigger: draft.trigger,
      trigger_stage: draft.trigger === "DEAL_STAGE" ? draft.trigger_stage : null,
      active: draft.active,
      steps: draft.steps.map((s) => ({ template_id: s.template_id, delay_hours: s.delay_hours, channel: s.channel || "EMAIL" })),
    };
    start(async () => {
      const ok = await save(draft.id, payload);
      if (ok) {
        toast.success("Sequence saved");
        setDraft(null);
        router.refresh();
      } else toast.error("Could not save sequence.");
    });
  }
  function onDelete(id: string) {
    start(async () => {
      const ok = await remove(id);
      if (ok) {
        toast.success("Sequence deleted");
        router.refresh();
      } else toast.error("Could not delete.");
    });
  }

  function patch(p: Partial<Draft>) {
    setDraft((d) => (d ? { ...d, ...p } : d));
  }
  function patchStep(i: number, p: Partial<Step>) {
    setDraft((d) =>
      d ? { ...d, steps: d.steps.map((s, idx) => (idx === i ? { ...s, ...p } : s)) } : d,
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <p className="text-muted-foreground text-sm">
          Automated email drips. Stage-triggered sequences enroll a deal&apos;s contact
          automatically.
        </p>
        <Button size="sm" onClick={openNew} disabled={draft !== null}>
          <Plus className="h-4 w-4" /> New sequence
        </Button>
      </div>

      <Dialog open={draft !== null} onOpenChange={(o) => !o && setDraft(null)}>
        {draft && (
          <DialogContent className="max-w-xl">
            <DialogHeader>
              <DialogTitle>{draft.id ? "Edit sequence" : "New sequence"}</DialogTitle>
            </DialogHeader>
            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-1.5">
                <Label>Name</Label>
              <Input value={draft.name} onChange={(e) => patch({ name: e.target.value })} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label>Trigger</Label>
                <Select value={draft.trigger} onValueChange={(v) => v && patch({ trigger: String(v) })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="MANUAL">Manual</SelectItem>
                    <SelectItem value="DEAL_STAGE">When a deal enters a stage</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {draft.trigger === "DEAL_STAGE" && (
                <div className="flex flex-col gap-1.5">
                  <Label>Stage</Label>
                  <Select
                    value={draft.trigger_stage ?? ""}
                    onValueChange={(v) => v && patch({ trigger_stage: String(v) })}
                  >
                    <SelectTrigger><SelectValue placeholder="Pick a stage" /></SelectTrigger>
                    <SelectContent>
                      {STAGES.map((s) => <SelectItem key={s} value={s}>{dealStageLabel(s)}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={draft.active} onCheckedChange={(c) => patch({ active: c === true })} />
              Active
            </label>

            <div className="flex flex-col gap-2">
              <Label>Steps</Label>
              {draft.steps.map((s, i) => (
                <div key={i} className="flex items-center gap-2">
                  <span className="text-muted-foreground w-5 text-xs">{i + 1}.</span>
                  <Select value={s.template_id} onValueChange={(v) => v && patchStep(i, { template_id: String(v) })}>
                    <SelectTrigger className="flex-1"><SelectValue placeholder="Template" /></SelectTrigger>
                    <SelectContent>
                      {templates.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  <Select value={s.channel || "EMAIL"} onValueChange={(v) => v && patchStep(i, { channel: String(v) })}>
                    <SelectTrigger className="w-24"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="EMAIL">Email</SelectItem>
                      <SelectItem value="SMS">SMS</SelectItem>
                    </SelectContent>
                  </Select>
                  <div className="flex items-center gap-1">
                    <Input
                      type="number"
                      min={0}
                      className="w-20"
                      value={s.delay_hours}
                      onChange={(e) => patchStep(i, { delay_hours: Number(e.target.value) || 0 })}
                    />
                    <span className="text-muted-foreground text-xs">h delay</span>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Remove step"
                    onClick={() => patch({ steps: draft.steps.filter((_, idx) => idx !== i) })}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              ))}
              <Button
                variant="outline"
                size="sm"
                className="w-fit"
                disabled={templates.length === 0}
                onClick={() => patch({ steps: [...draft.steps, { template_id: "", delay_hours: 0, channel: "EMAIL" }] })}
              >
                <Plus className="h-4 w-4" /> Add step
              </Button>
              {templates.length === 0 && (
                <p className="text-muted-foreground text-xs">Create a template first.</p>
              )}
            </div>

            </div>
            <DialogFooter>
              <Button size="sm" variant="ghost" onClick={() => setDraft(null)} disabled={pending}>Cancel</Button>
              <Button size="sm" onClick={onSave} disabled={pending}>Save</Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>

      {sequences.length === 0 ? (
        <p className="text-muted-foreground text-sm">No sequences yet.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {sequences.map((s) => (
            <li key={s.id} className="flex items-center justify-between rounded-lg border px-3 py-2">
              <div className="flex min-w-0 items-center gap-2">
                <span className="truncate text-sm font-medium">{s.name}</span>
                <Badge variant="secondary" className="text-[10px]">
                  {s.trigger === "DEAL_STAGE" ? `stage: ${dealStageLabel(s.trigger_stage ?? "")}` : "manual"}
                </Badge>
                <span className="text-muted-foreground text-xs">{s.step_count} steps</span>
                {!s.active && <Badge variant="outline" className="text-[10px]">paused</Badge>}
              </div>
              <div className="flex shrink-0 gap-1">
                <Button variant="ghost" size="icon-sm" onClick={() => openEdit(s.id)} disabled={pending} aria-label="Edit">
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button variant="ghost" size="icon-sm" onClick={() => onDelete(s.id)} disabled={pending} aria-label="Delete">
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
