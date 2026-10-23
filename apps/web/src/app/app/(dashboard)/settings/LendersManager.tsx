"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, X } from "lucide-react";
import type { Lender } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function LendersManager({
  lenders,
  add,
  remove,
}: {
  lenders: Lender[];
  add: (name: string) => Promise<boolean>;
  remove: (id: string) => Promise<boolean>;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [name, setName] = useState("");

  function addLender() {
    const n = name.trim();
    if (!n) return;
    start(async () => {
      const ok = await add(n);
      if (ok) {
        setName("");
        toast.success("Lender added");
        router.refresh();
      } else {
        toast.error("Could not add the lender.");
      }
    });
  }

  function removeLender(id: string) {
    start(async () => {
      const ok = await remove(id);
      if (ok) {
        toast.success("Lender removed");
        router.refresh();
      } else {
        toast.error("Could not remove.");
      }
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <div>
        <h3 className="text-sm font-semibold">Lenders</h3>
        <p className="text-muted-foreground text-sm">
          The lenders your agents can choose from on a deal. Seeded with Canadian
          banks and popular lenders — add your own below.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {lenders.length === 0 && (
          <p className="text-muted-foreground text-sm">No lenders yet.</p>
        )}
        {lenders.map((l) => (
          <span
            key={l.id}
            className="bg-muted inline-flex items-center gap-1.5 rounded-full py-1 pr-1 pl-3 text-sm"
          >
            {l.name}
            <button
              type="button"
              aria-label={`Remove ${l.name}`}
              disabled={pending}
              onClick={() => removeLender(l.id)}
              className="text-muted-foreground hover:bg-background hover:text-destructive rounded-full p-0.5"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </span>
        ))}
      </div>

      <div className="flex max-w-sm items-center gap-2">
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addLender())}
          placeholder="Add a lender (e.g. a credit union)"
        />
        <Button type="button" size="sm" onClick={addLender} disabled={pending || !name.trim()}>
          <Plus className="h-4 w-4" /> Add
        </Button>
      </div>
    </div>
  );
}
