"use client";

import { useTransition } from "react";
import { Puck, type Data } from "@puckeditor/core";
import "@puckeditor/core/puck.css";
import { toast } from "sonner";
import { puckConfig } from "@/lib/puck/config";

const EMPTY: Data = { content: [], root: {} };

export default function SiteBuilder({
  initialData,
  save,
}: {
  initialData: Data | null;
  save: (data: Data) => Promise<boolean>;
}) {
  const [, start] = useTransition();
  return (
    // Give Puck room below the dashboard header; it manages its own layout.
    <div className="-mx-6 -my-6 h-[calc(100vh-3.5rem)]">
      <Puck
        config={puckConfig}
        data={initialData && Object.keys(initialData).length ? initialData : EMPTY}
        iframe={{ enabled: false }}
        onPublish={(data: Data) =>
          start(async () => {
            const ok = await save(data);
            if (ok) toast.success("Site published");
            else toast.error("Could not save your site.");
          })
        }
      />
    </div>
  );
}
