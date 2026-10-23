"use client";

import { useTransition } from "react";
import Link from "next/link";
import { Puck, type Data } from "@puckeditor/core";
import "@puckeditor/core/puck.css";
import { toast } from "sonner";
import { ArrowLeft } from "lucide-react";
import { puckConfig } from "@/lib/puck/config";

const EMPTY: Data = { content: [], root: {} };

export default function PostBuilder({
  title,
  initialData,
  save,
}: {
  title: string;
  initialData: Data | null;
  save: (data: Data) => Promise<boolean>;
}) {
  const [, start] = useTransition();
  const data = initialData && Object.keys(initialData).length ? initialData : EMPTY;

  return (
    <div className="-mx-6 -my-6 flex h-[calc(100vh-3.5rem)] flex-col">
      <div className="bg-background flex items-center gap-3 border-b px-4 py-2">
        <Link href="/settings?tab=blog" className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm">
          <ArrowLeft className="h-4 w-4" /> Back to blog
        </Link>
        <span className="text-sm font-medium">
          Blog post: <span className="text-muted-foreground">{title}</span>
        </span>
      </div>
      <div className="min-h-0 flex-1">
        <Puck
          config={puckConfig}
          data={data}
          iframe={{ enabled: false }}
          onPublish={(d: Data) =>
            start(async () => {
              const ok = await save(d);
              if (ok) toast.success("Post design saved");
              else toast.error("Could not save.");
            })
          }
        />
      </div>
    </div>
  );
}
