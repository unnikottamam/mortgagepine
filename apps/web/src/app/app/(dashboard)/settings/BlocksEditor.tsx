"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowUp, ArrowDown, Trash2, Plus } from "lucide-react";
import type { SiteBlock, SiteBlockKind } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";

type Data = Record<string, unknown>;

const KINDS: { kind: SiteBlockKind; label: string }[] = [
  { kind: "hero", label: "Hero banner" },
  { kind: "about", label: "About" },
  { kind: "services", label: "Services" },
  { kind: "stats", label: "Stats / numbers" },
  { kind: "steps", label: "Process steps" },
  { kind: "testimonials", label: "Testimonials" },
  { kind: "faq", label: "FAQ" },
  { kind: "logos", label: "Lenders / partners" },
  { kind: "contact", label: "Contact" },
  { kind: "cta", label: "Call to action" },
];
const KIND_LABEL = Object.fromEntries(KINDS.map((k) => [k.kind, k.label]));

// Default data + the item shape for list-based kinds.
const DEFAULTS: Record<SiteBlockKind, Data> = {
  hero: { eyebrow: "", heading: "", subheading: "", cta_label: "" },
  about: { eyebrow: "", heading: "About", body: "" },
  services: { eyebrow: "", heading: "How I can help", items: [] },
  stats: { eyebrow: "", heading: "By the numbers", items: [] },
  steps: { eyebrow: "", heading: "How it works", items: [] },
  testimonials: { eyebrow: "", heading: "What clients say", items: [] },
  faq: { eyebrow: "", heading: "Common questions", items: [] },
  logos: { eyebrow: "", heading: "Lenders we work with", items: [] },
  contact: { eyebrow: "", heading: "Get in touch", body: "", email: "", phone: "" },
  cta: { heading: "", body: "", button_label: "Get in touch" },
};
const ITEM_FIELDS: Partial<Record<SiteBlockKind, { key: string; label: string; area?: boolean }[]>> = {
  services: [{ key: "title", label: "Title" }, { key: "body", label: "Description", area: true }],
  stats: [{ key: "value", label: "Value (e.g. $500M)" }, { key: "label", label: "Label" }],
  steps: [{ key: "title", label: "Title" }, { key: "body", label: "Description", area: true }],
  testimonials: [{ key: "quote", label: "Quote", area: true }, { key: "author", label: "Author" }],
  faq: [{ key: "q", label: "Question" }, { key: "a", label: "Answer", area: true }],
  logos: [{ key: "name", label: "Name" }],
};

export default function BlocksEditor({
  initialBlocks,
  create,
  update,
  remove,
  reorder,
}: {
  initialBlocks: SiteBlock[];
  create: (kind: SiteBlockKind) => Promise<SiteBlock | null>;
  update: (id: string, patch: { data?: Data; visible?: boolean }) => Promise<boolean>;
  remove: (id: string) => Promise<boolean>;
  reorder: (ids: string[]) => Promise<boolean>;
}) {
  const router = useRouter();
  const [blocks, setBlocks] = useState<SiteBlock[]>(initialBlocks);
  const [addKind, setAddKind] = useState<SiteBlockKind>("services");
  const [pending, start] = useTransition();

  function setData(id: string, data: Data) {
    setBlocks((bs) => bs.map((b) => (b.id === id ? { ...b, data } : b)));
  }

  function add() {
    start(async () => {
      const created = await create(addKind);
      if (created) {
        setBlocks((bs) => [...bs, { ...created, data: DEFAULTS[addKind] }]);
        toast.success(`${KIND_LABEL[addKind]} section added`);
      } else toast.error("Could not add the section.");
    });
  }

  function save(b: SiteBlock) {
    start(async () => {
      const ok = await update(b.id, { data: b.data });
      if (ok) toast.success("Section saved");
      else toast.error("Could not save.");
    });
  }

  function toggleVisible(b: SiteBlock) {
    const visible = !b.visible;
    setBlocks((bs) => bs.map((x) => (x.id === b.id ? { ...x, visible } : x)));
    start(async () => {
      await update(b.id, { visible });
      router.refresh();
    });
  }

  function move(i: number, dir: -1 | 1) {
    const j = i + dir;
    if (j < 0 || j >= blocks.length) return;
    const next = [...blocks];
    [next[i], next[j]] = [next[j], next[i]];
    setBlocks(next);
    start(async () => {
      await reorder(next.map((b) => b.id));
      router.refresh();
    });
  }

  function del(id: string) {
    start(async () => {
      const ok = await remove(id);
      if (ok) {
        setBlocks((bs) => bs.filter((b) => b.id !== id));
        toast.success("Section removed");
      } else toast.error("Could not remove.");
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h3 className="text-sm font-semibold">Page sections</h3>
        <p className="text-muted-foreground text-sm">
          Add, edit and reorder the content sections on your public site. Hide a section without
          deleting it with the visibility toggle.
        </p>
      </div>

      <div className="flex items-end gap-2">
        <div className="flex flex-col gap-1.5">
          <Label>Add a section</Label>
          <Select value={addKind} onValueChange={(v) => v && setAddKind(v as SiteBlockKind)}>
            <SelectTrigger className="w-56"><SelectValue /></SelectTrigger>
            <SelectContent>
              {KINDS.map((k) => <SelectItem key={k.kind} value={k.kind}>{k.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <Button type="button" onClick={add} disabled={pending}>
          <Plus className="h-4 w-4" /> Add
        </Button>
      </div>

      {blocks.length === 0 && (
        <p className="text-muted-foreground text-sm">No sections yet — add one above.</p>
      )}

      {blocks.map((b, i) => (
        <Card key={b.id} className={b.visible ? "" : "opacity-60"}>
          <CardContent className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold">{KIND_LABEL[b.kind] ?? b.kind}</span>
              <div className="flex items-center gap-1">
                <label className="text-muted-foreground mr-2 flex items-center gap-1.5 text-xs">
                  <Checkbox checked={b.visible} onCheckedChange={() => toggleVisible(b)} /> Visible
                </label>
                <Button type="button" variant="ghost" size="icon-sm" disabled={pending || i === 0} onClick={() => move(i, -1)} aria-label="Move up"><ArrowUp className="h-4 w-4" /></Button>
                <Button type="button" variant="ghost" size="icon-sm" disabled={pending || i === blocks.length - 1} onClick={() => move(i, 1)} aria-label="Move down"><ArrowDown className="h-4 w-4" /></Button>
                <Button type="button" variant="ghost" size="icon-sm" disabled={pending} onClick={() => del(b.id)} aria-label="Delete"><Trash2 className="text-destructive h-4 w-4" /></Button>
              </div>
            </div>
            <BlockFields block={b} onChange={(d) => setData(b.id, d)} />
            <Button type="button" size="sm" className="w-fit" onClick={() => save(b)} disabled={pending}>
              Save section
            </Button>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function BlockFields({ block, onChange }: { block: SiteBlock; onChange: (d: Data) => void }) {
  const d = block.data;
  const s = (k: string) => (typeof d[k] === "string" ? (d[k] as string) : "");
  const set = (k: string, v: unknown) => onChange({ ...d, [k]: v });
  const itemFields = ITEM_FIELDS[block.kind];

  const hasEyebrow = "eyebrow" in DEFAULTS[block.kind];

  return (
    <div className="flex flex-col gap-3">
      {hasEyebrow && (
        <div className="flex flex-col gap-1.5">
          <Label>Eyebrow (small label above the heading)</Label>
          <Input value={s("eyebrow")} onChange={(e) => set("eyebrow", e.target.value)} placeholder="optional" />
        </div>
      )}
      {"heading" in DEFAULTS[block.kind] && (
        <div className="flex flex-col gap-1.5">
          <Label>Heading</Label>
          <Input value={s("heading")} onChange={(e) => set("heading", e.target.value)} />
        </div>
      )}
      {block.kind === "hero" && (
        <>
          <div className="flex flex-col gap-1.5">
            <Label>Subheading</Label>
            <Input value={s("subheading")} onChange={(e) => set("subheading", e.target.value)} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>Button label (optional)</Label>
            <Input value={s("cta_label")} onChange={(e) => set("cta_label", e.target.value)} />
          </div>
        </>
      )}
      {(block.kind === "about" || block.kind === "cta" || block.kind === "contact") && (
        <div className="flex flex-col gap-1.5">
          <Label>Body</Label>
          <Textarea rows={3} value={s("body")} onChange={(e) => set("body", e.target.value)} />
        </div>
      )}
      {block.kind === "contact" && (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label>Email</Label>
            <Input type="email" value={s("email")} onChange={(e) => set("email", e.target.value)} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>Phone</Label>
            <Input value={s("phone")} onChange={(e) => set("phone", e.target.value)} />
          </div>
        </div>
      )}
      {block.kind === "cta" && (
        <div className="flex flex-col gap-1.5">
          <Label>Button label</Label>
          <Input value={s("button_label")} onChange={(e) => set("button_label", e.target.value)} />
        </div>
      )}
      {itemFields && (
        <ItemsEditor
          items={Array.isArray(d.items) ? (d.items as Data[]) : []}
          fields={itemFields}
          onChange={(items) => set("items", items)}
        />
      )}
    </div>
  );
}

function ItemsEditor({
  items, fields, onChange,
}: {
  items: Data[];
  fields: { key: string; label: string; area?: boolean }[];
  onChange: (items: Data[]) => void;
}) {
  function update(i: number, k: string, v: string) {
    onChange(items.map((it, idx) => (idx === i ? { ...it, [k]: v } : it)));
  }
  return (
    <div className="flex flex-col gap-2">
      <Label>Items</Label>
      {items.map((it, i) => (
        <div key={i} className="bg-muted/30 flex flex-col gap-2 rounded-md border p-2.5">
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground text-xs">#{i + 1}</span>
            <Button type="button" variant="ghost" size="icon-sm" onClick={() => onChange(items.filter((_, idx) => idx !== i))} aria-label="Remove item">
              <Trash2 className="text-destructive h-3.5 w-3.5" />
            </Button>
          </div>
          {fields.map((f) => (
            <div key={f.key} className="flex flex-col gap-1">
              <Label className="text-xs">{f.label}</Label>
              {f.area ? (
                <Textarea rows={2} value={typeof it[f.key] === "string" ? (it[f.key] as string) : ""} onChange={(e) => update(i, f.key, e.target.value)} />
              ) : (
                <Input value={typeof it[f.key] === "string" ? (it[f.key] as string) : ""} onChange={(e) => update(i, f.key, e.target.value)} />
              )}
            </div>
          ))}
        </div>
      ))}
      <Button type="button" variant="outline" size="sm" className="w-fit" onClick={() => onChange([...items, {}])}>
        <Plus className="h-3.5 w-3.5" /> Add item
      </Button>
    </div>
  );
}
