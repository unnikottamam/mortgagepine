"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function ExportButton({
  load,
}: {
  load: () => Promise<string | null>;
}) {
  const [pending, start] = useTransition();

  function run() {
    start(async () => {
      const csv = await load();
      if (csv == null) {
        toast.error("Could not export the log.");
        return;
      }
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `audit-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    });
  }

  return (
    <Button variant="outline" size="sm" onClick={run} disabled={pending}>
      <Download className="h-4 w-4" /> Export CSV
    </Button>
  );
}
