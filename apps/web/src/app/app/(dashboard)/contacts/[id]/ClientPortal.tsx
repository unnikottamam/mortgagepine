"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, Trash2, ListChecks, Clock, FileCheck, CheckCircle2 } from "lucide-react";
import type { ChecklistItem, Applicant } from "@/lib/api";
import { docTypeLabel, dealStageLabel } from "@/lib/labels";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { SecretField } from "@/components/secret-field";

const DOC_TYPES = ["PAYSTUB", "T4", "NOA", "BANK_STATEMENT", "ID", "OTHER"];
const STATUS: Record<string, { label: string; cls: string; Icon: typeof Clock }> = {
  MISSING: { label: "Needed", cls: "text-muted-foreground", Icon: Clock },
  UPLOADED: { label: "Received", cls: "text-amber-600 dark:text-amber-400", Icon: FileCheck },
  CONFIRMED: { label: "Verified", cls: "text-emerald-600 dark:text-emerald-400", Icon: CheckCircle2 },
};

const NAME_SUGGESTIONS = [
  "Government-issued photo ID (driver's licence or passport)",
  "Proof of current address",
  "Most recent pay stub",
  "T4 slip",
  "Notice of Assessment (NOA)",
  "90-day bank statement",
  "Letter of employment",
  "Gift letter",
  "Void cheque",
  "Purchase agreement",
  "Supporting document",
];

type AddData = { label: string; doc_type: string; required: boolean; applicant_contact_id?: string | null };
type Deal = {
  id: string;
  stage: string;
  product: string | null;
  items: ChecklistItem[];
  applicants: Applicant[];
};
const EVERYONE = "__all__";

export default function ClientPortal({
  portalUrl,
  deals,
  add,
  seed,
  remove,
}: {
  portalUrl: string;
  deals: Deal[];
  add: (dealId: string, data: AddData) => Promise<boolean>;
  seed: (dealId: string, applicantContactId?: string) => Promise<boolean>;
  remove: (dealId: string, itemId: string) => Promise<boolean>;
}) {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1.5">
        <Label>Private client link</Label>
        <SecretField value={portalUrl} label="Client portal link" />
        <p className="text-muted-foreground text-xs">
          Share this link with your client. They can see their status and upload documents — no login needed.
        </p>
      </div>

      {deals.length === 0 ? (
        <p className="text-muted-foreground text-sm">Add a deal to request documents.</p>
      ) : (
        deals.map((deal) => (
          <DealChecklist key={deal.id} deal={deal} add={add} seed={seed} remove={remove} />
        ))
      )}
    </div>
  );
}

function DealChecklist({
  deal,
  add,
  seed,
  remove,
}: {
  deal: Deal;
  add: (dealId: string, data: AddData) => Promise<boolean>;
  seed: (dealId: string, applicantContactId?: string) => Promise<boolean>;
  remove: (dealId: string, itemId: string) => Promise<boolean>;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [label, setLabel] = useState("");
  const [docType, setDocType] = useState("OTHER");
  const [who, setWho] = useState(EVERYONE); // applicant contact id, or EVERYONE

  const nameFor = (id: string) => deal.applicants.find((a) => a.contact_id === id)?.name ?? "";

  function run(fn: () => Promise<boolean>, okMsg: string) {
    start(async () => {
      const ok = await fn();
      if (ok) {
        toast.success(okMsg);
        router.refresh();
      } else toast.error("Something went wrong.");
    });
  }

  function addItem() {
    const applicantId = who === EVERYONE ? undefined : who;
    run(
      () => add(deal.id, { label: label.trim(), doc_type: docType, required: true, applicant_contact_id: applicantId }),
      "Document added",
    );
    setLabel("");
  }

  // Group items by applicant name (unassigned → "Whole application").
  const groups = new Map<string, ChecklistItem[]>();
  for (const it of deal.items) {
    const key = it.applicant_name ?? "";
    (groups.get(key) ?? groups.set(key, []).get(key)!).push(it);
  }

  const seedLabel = who === EVERYONE ? "Add starter checklist" : `Starter checklist for ${nameFor(who)}`;

  return (
    <div className="flex flex-col gap-3 rounded-lg border p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium">
          {deal.product ?? "Deal"} · <span className="text-muted-foreground">{dealStageLabel(deal.stage)}</span>
        </span>
        <Button
          size="sm"
          variant="outline"
          disabled={pending}
          onClick={() => run(() => seed(deal.id, who === EVERYONE ? undefined : who), "Starter checklist added")}
        >
          <ListChecks className="h-4 w-4" /> {seedLabel}
        </Button>
      </div>

      {[...groups.entries()].map(([name, items]) => (
        <div key={name || "shared"} className="flex flex-col gap-1.5">
          <p className="text-muted-foreground text-xs font-semibold">{name || "Whole application"}</p>
          <ul className="flex flex-col gap-1.5">
            {items.map((item) => {
              const s = STATUS[item.status] ?? STATUS.MISSING;
              return (
                <li key={item.id} className="flex items-center justify-between gap-2 text-sm">
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="truncate">{item.label}</span>
                    <span className={`flex shrink-0 items-center gap-1 text-xs ${s.cls}`}>
                      <s.Icon className="h-3.5 w-3.5" aria-hidden="true" /> {s.label}
                    </span>
                  </span>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Remove ${item.label}`}
                    disabled={pending}
                    onClick={() => run(() => remove(deal.id, item.id), "Removed")}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}

      <div className="flex flex-wrap items-end gap-2 border-t pt-3">
        <div className="flex min-w-40 flex-1 flex-col gap-1.5">
          <Label htmlFor={`add-${deal.id}`}>Request a document</Label>
          <Input
            id={`add-${deal.id}`}
            list={`doc-names-${deal.id}`}
            placeholder="Choose or type a name"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
          />
          <datalist id={`doc-names-${deal.id}`}>
            {NAME_SUGGESTIONS.map((n) => <option key={n} value={n} />)}
          </datalist>
        </div>
        <div className="flex w-40 flex-col gap-1.5">
          <Label>For</Label>
          <Select value={who} onValueChange={(v) => v && setWho(String(v))}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={EVERYONE}>Whole application</SelectItem>
              {deal.applicants.map((a) => (
                <SelectItem key={a.contact_id} value={a.contact_id}>{a.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Select value={docType} onValueChange={(v) => v && setDocType(String(v))}>
          <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
          <SelectContent>
            {DOC_TYPES.map((t) => <SelectItem key={t} value={t}>{docTypeLabel(t)}</SelectItem>)}
          </SelectContent>
        </Select>
        <Button disabled={pending} onClick={addItem}>
          <Plus className="h-4 w-4" /> Add
        </Button>
      </div>
    </div>
  );
}
