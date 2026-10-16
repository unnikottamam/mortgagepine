"use client";

import { useState, useTransition } from "react";
import type { Deal } from "@/lib/api";

// Ordered pipeline stages shown as columns (LOST is handled separately).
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
}: {
  initialDeals: Deal[];
  moveDeal: (dealId: string, stage: string) => Promise<boolean>;
}) {
  const [deals, setDeals] = useState<Deal[]>(initialDeals);
  const [dragId, setDragId] = useState<string | null>(null);
  const [overStage, setOverStage] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  function onDrop(stage: string) {
    const id = dragId;
    setOverStage(null);
    setDragId(null);
    if (!id) return;

    const current = deals.find((d) => d.id === id);
    if (!current || current.stage === stage) return;

    const prev = deals;
    // Optimistic update.
    setDeals((ds) => ds.map((d) => (d.id === id ? { ...d, stage } : d)));
    startTransition(async () => {
      const ok = await moveDeal(id, stage);
      if (!ok) setDeals(prev); // revert on failure
    });
  }

  return (
    <div className="flex gap-3 overflow-x-auto pb-4">
      {STAGES.map((col) => {
        const cards = deals.filter((d) => d.stage === col.key);
        const total = cards.reduce((s, d) => s + (d.loan_amount ?? 0), 0);
        return (
          <div
            key={col.key}
            onDragOver={(e) => {
              e.preventDefault();
              setOverStage(col.key);
            }}
            onDragLeave={() => setOverStage((s) => (s === col.key ? null : s))}
            onDrop={() => onDrop(col.key)}
            className={`flex w-60 shrink-0 flex-col rounded-xl border p-2 transition-colors ${
              overStage === col.key
                ? "border-blue-400 bg-blue-50 dark:bg-blue-950/40"
                : "border-gray-200 dark:border-gray-800"
            }`}
          >
            <div className="flex items-baseline justify-between px-1 pb-2">
              <span className="text-sm font-semibold">{col.label}</span>
              <span className="text-xs text-gray-400">{cards.length}</span>
            </div>
            {total > 0 && (
              <span className="px-1 pb-2 text-xs text-gray-400">{money.format(total)}</span>
            )}
            <div className="flex flex-col gap-2">
              {cards.map((d) => (
                <article
                  key={d.id}
                  draggable
                  onDragStart={() => setDragId(d.id)}
                  onDragEnd={() => setDragId(null)}
                  className={`cursor-grab rounded-lg border border-gray-200 bg-white p-3 text-sm shadow-sm active:cursor-grabbing dark:border-gray-700 dark:bg-gray-900 ${
                    dragId === d.id ? "opacity-50" : ""
                  }`}
                >
                  <p className="font-medium">{d.contact_name}</p>
                  {d.loan_amount != null && (
                    <p className="text-gray-600 dark:text-gray-300">
                      {money.format(d.loan_amount)}
                    </p>
                  )}
                  {d.product && <p className="text-xs text-gray-400">{d.product}</p>}
                </article>
              ))}
              {cards.length === 0 && (
                <p className="px-1 py-6 text-center text-xs text-gray-300 dark:text-gray-600">
                  Drop here
                </p>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
