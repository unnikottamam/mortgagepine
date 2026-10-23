"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Plus, ArrowRightLeft, Calculator } from "lucide-react";
import type { Deal, DealCreateInput, MortgageSegment } from "@/lib/api";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { NewDealForm } from "@/components/new-deal-form";

const STAGES: { key: string; label: string }[] = [
  { key: "INQUIRY", label: "Inquiry" },
  { key: "PRE_QUAL", label: "Pre-Qual" },
  { key: "PRE_APPROVAL", label: "Pre-Approval" },
  { key: "APPLICATION", label: "Application" },
  { key: "PROCESSING", label: "Processing" },
  { key: "UNDERWRITING", label: "Underwriting" },
  { key: "CONDITIONAL_APPROVAL", label: "Conditional" },
  { key: "CLEAR_TO_CLOSE", label: "Clear to Close" },
  { key: "FUNDED", label: "Funded" },
];

const money = new Intl.NumberFormat("en-CA", {
  style: "currency",
  currency: "CAD",
  maximumFractionDigits: 0,
});

export default function PipelineBoard({
  initialDeals,
  moveDeal,
  createDeal,
  contacts,
  createContact,
  segments,
  lenders = [],
  products = [],
}: {
  initialDeals: Deal[];
  moveDeal: (dealId: string, stage: string) => Promise<boolean>;
  createDeal: (data: DealCreateInput) => Promise<boolean>;
  contacts: { id: string; name: string }[];
  createContact: (
    data: { first_name: string; last_name?: string; email?: string; phone?: string },
  ) => Promise<{ id: string; name: string } | null>;
  segments: MortgageSegment[];
  lenders?: string[];
  products?: string[];
}) {
  const [deals, setDeals] = useState<Deal[]>(initialDeals);
  const [dragId, setDragId] = useState<string | null>(null);
  const [overStage, setOverStage] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [, startTransition] = useTransition();

  // Reflect fresh server data (e.g. after creating a deal triggers a refresh)
  // by adjusting state during render when the prop identity changes.
  const [prevInitial, setPrevInitial] = useState(initialDeals);
  if (initialDeals !== prevInitial) {
    setPrevInitial(initialDeals);
    setDeals(initialDeals);
  }

  function changeStage(id: string, stage: string) {
    const current = deals.find((d) => d.id === id);
    if (!current || current.stage === stage) return;
    const prev = deals;
    setDeals((ds) => ds.map((d) => (d.id === id ? { ...d, stage } : d)));
    startTransition(async () => {
      const ok = await moveDeal(id, stage);
      if (!ok) {
        setDeals(prev);
        toast.error("Could not move deal.");
      } else {
        toast.success(`Moved to ${STAGES.find((s) => s.key === stage)?.label ?? stage}`);
      }
    });
  }

  function onDrop(stage: string) {
    const id = dragId;
    setOverStage(null);
    setDragId(null);
    if (id) changeStage(id, stage);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end">
        <Button size="sm" onClick={() => setCreating(true)}>
          <Plus className="h-4 w-4" /> New deal
        </Button>
      </div>
      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New deal</DialogTitle>
            <DialogDescription>Start a mortgage application for a contact.</DialogDescription>
          </DialogHeader>
          <NewDealForm
            create={createDeal}
            onDone={() => setCreating(false)}
            contacts={contacts}
            createContact={createContact}
            segments={segments}
            lenders={lenders}
            products={products}
          />
        </DialogContent>
      </Dialog>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-3">
      {STAGES.map((col) => {
        const cards = deals.filter((d) => d.stage === col.key);
        const total = cards.reduce((s, d) => s + (d.loan_amount ?? 0), 0);
        const commissionTotal = cards.reduce((s, d) => s + (d.expected_commission ?? 0), 0);
        return (
          <div
            key={col.key}
            onDragOver={(e) => {
              e.preventDefault();
              setOverStage(col.key);
            }}
            onDragLeave={() => setOverStage((s) => (s === col.key ? null : s))}
            onDrop={() => onDrop(col.key)}
            className={cn(
              "bg-muted/40 flex min-h-32 flex-col rounded-xl border p-2 transition-colors",
              overStage === col.key ? "border-primary bg-primary/5" : "border-transparent",
            )}
          >
            <div className="flex items-center justify-between px-2 pb-2 pt-1">
              <span className="text-sm font-semibold">{col.label}</span>
              <span className="bg-background text-muted-foreground rounded-full px-2 py-0.5 text-xs font-medium">
                {cards.length}
              </span>
            </div>
            {total > 0 && (
              <span className="text-muted-foreground px-2 pb-2 text-xs">
                {money.format(total)}
                {commissionTotal > 0 && ` · ~${money.format(commissionTotal)} comm.`}
              </span>
            )}
            <div className="flex min-h-16 flex-col gap-2">
              {cards.map((d) => (
                <article
                  key={d.id}
                  draggable
                  onDragStart={() => setDragId(d.id)}
                  onDragEnd={() => setDragId(null)}
                  className={cn(
                    "bg-card cursor-grab rounded-lg border p-3 text-sm shadow-xs transition-shadow hover:shadow-md active:cursor-grabbing",
                    dragId === d.id && "opacity-50",
                  )}
                >
                  <p className="font-medium">
                    {d.applicant_names.length > 0 ? d.applicant_names.join(" & ") : d.contact_name}
                  </p>
                  {d.loan_amount != null && (
                    <p className="text-primary mt-0.5 font-semibold">{money.format(d.loan_amount)}</p>
                  )}
                  {d.expected_commission != null && (
                    <p className="text-muted-foreground mt-0.5 text-xs">
                      ~{money.format(d.expected_commission)} commission
                    </p>
                  )}
                  {d.segment_label && (
                    <span className="mt-1.5 flex items-center gap-1.5">
                      <span className="bg-muted text-muted-foreground inline-block rounded px-1.5 py-0.5 text-[11px] font-medium">
                        {d.segment_label}
                      </span>
                      {d.segment && (
                        <Link
                          href={`/tools?segment=${d.segment}`}
                          className="text-muted-foreground hover:text-primary inline-flex items-center gap-0.5 text-[11px]"
                          title="Open the right calculator for this segment"
                        >
                          <Calculator className="h-3 w-3" /> Size
                        </Link>
                      )}
                    </span>
                  )}
                  {d.product && (
                    <p className="text-muted-foreground mt-1 text-xs">{d.product}</p>
                  )}
                  {/* Tap-to-move: the drag-free way to change stage (esp. on mobile). */}
                  <div className="mt-2 flex items-center gap-1.5 border-t pt-2">
                    <ArrowRightLeft className="text-muted-foreground h-3 w-3 shrink-0" aria-hidden />
                    <Select value={d.stage} onValueChange={(v) => v && changeStage(d.id, String(v))}>
                      <SelectTrigger size="sm" className="w-full" aria-label="Move to stage">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {STAGES.map((s) => (
                          <SelectItem key={s.key} value={s.key}>{s.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </article>
              ))}
              {cards.length === 0 && (
                <p className="text-muted-foreground/60 px-2 py-6 text-center text-xs">
                  Drop here
                </p>
              )}
            </div>
          </div>
        );
      })}
      </div>
    </div>
  );
}
