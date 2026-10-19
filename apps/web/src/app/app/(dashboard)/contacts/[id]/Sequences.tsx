"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Workflow, Plus } from "lucide-react";
import type { Enrollment, SequenceSummary } from "@/lib/api";
import { enrollmentStatusLabel } from "@/lib/labels";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const STATUS_VARIANT: Record<string, "default" | "secondary" | "outline"> = {
  ACTIVE: "default",
  COMPLETED: "outline",
  CANCELLED: "secondary",
};

export default function Sequences({
  sequences,
  enrollments,
  enroll,
}: {
  sequences: SequenceSummary[];
  enrollments: Enrollment[];
  enroll: (sequenceId: string) => Promise<boolean>;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [choice, setChoice] = useState("");

  function doEnroll() {
    if (!choice) return;
    start(async () => {
      const ok = await enroll(choice);
      if (ok) {
        setChoice("");
        toast.success("Enrolled in sequence");
        router.refresh();
      } else {
        toast.error("Could not enroll.");
      }
    });
  }

  return (
    <div className="flex flex-col gap-4">
      {enrollments.length === 0 ? (
        <p className="text-muted-foreground text-sm">Not in any sequence yet.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {enrollments.map((e) => (
            <li
              key={e.id}
              className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm"
            >
              <span className="flex items-center gap-2">
                <Workflow className="text-muted-foreground h-4 w-4" />
                {e.sequence_name}
                <span className="text-muted-foreground text-xs">
                  step {Math.min(e.current_step + (e.status === "ACTIVE" ? 1 : 0), e.step_count)}/
                  {e.step_count}
                </span>
              </span>
              <Badge variant={STATUS_VARIANT[e.status] ?? "secondary"}>{enrollmentStatusLabel(e.status)}</Badge>
            </li>
          ))}
        </ul>
      )}

      {sequences.length > 0 && (
        <div className="flex items-center gap-2">
          <Select value={choice} onValueChange={(v) => setChoice(v ? String(v) : "")}>
            <SelectTrigger className="w-full sm:w-64">
              <SelectValue placeholder="Enroll in a sequence…" />
            </SelectTrigger>
            <SelectContent>
              {sequences.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.name} ({s.step_count} steps)
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button type="button" onClick={doEnroll} disabled={pending || !choice}>
            <Plus className="h-4 w-4" />
            Enroll
          </Button>
        </div>
      )}
    </div>
  );
}
