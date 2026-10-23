"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Item = { id: string; name: string };

/** A brokerage-managed pick-list editor (chips + add/remove). Used for lenders,
 *  deal products, and any future option list. */
export default function OptionListManager({
  title,
  description,
  items,
  add,
  remove,
  addPlaceholder = "Add a value",
}: {
  title: string;
  description: string;
  items: Item[];
  add: (name: string) => Promise<boolean>;
  remove: (id: string) => Promise<boolean>;
  addPlaceholder?: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [name, setName] = useState("");

  function addItem() {
    const n = name.trim();
    if (!n) return;
    start(async () => {
      const ok = await add(n);
      if (ok) {
        setName("");
        toast.success("Added");
        router.refresh();
      } else {
        toast.error("Could not add.");
      }
    });
  }

  function removeItem(id: string) {
    start(async () => {
      const ok = await remove(id);
      if (ok) {
        toast.success("Removed");
        router.refresh();
      } else {
        toast.error("Could not remove.");
      }
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <div>
        <h3 className="text-sm font-semibold">{title}</h3>
        <p className="text-muted-foreground text-sm">{description}</p>
      </div>

      <div className="flex flex-wrap gap-2">
        {items.length === 0 && <p className="text-muted-foreground text-sm">Nothing yet.</p>}
        {items.map((it) => (
          <span key={it.id} className="bg-muted inline-flex items-center gap-1.5 rounded-full py-1 pr-1 pl-3 text-sm">
            {it.name}
            <button
              type="button"
              aria-label={`Remove ${it.name}`}
              disabled={pending}
              onClick={() => removeItem(it.id)}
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
          onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addItem())}
          placeholder={addPlaceholder}
        />
        <Button type="button" size="sm" onClick={addItem} disabled={pending || !name.trim()}>
          <Plus className="h-4 w-4" /> Add
        </Button>
      </div>
    </div>
  );
}
