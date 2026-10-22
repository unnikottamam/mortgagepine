"use client";

import { useState, useTransition } from "react";
import { Puck, type Data } from "@puckeditor/core";
import "@puckeditor/core/puck.css";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import type { SitePage, SitePageRow } from "@/lib/api";
import { puckConfig } from "@/lib/puck/config";

const EMPTY: Data = { content: [], root: {} };

export default function SiteBuilder({
  initialPages,
  home,
  loadPage,
  savePage,
  createPage,
  deletePage,
}: {
  initialPages: SitePageRow[];
  home: SitePage | null;
  loadPage: (slug: string) => Promise<SitePage | null>;
  savePage: (slug: string, data: Data) => Promise<boolean>;
  createPage: (title: string) => Promise<SitePageRow | null>;
  deletePage: (id: string) => Promise<boolean>;
}) {
  const [pages, setPages] = useState<SitePageRow[]>(initialPages);
  const [slug, setSlug] = useState("home");
  const [data, setData] = useState<Data>((home?.data as Data) ?? EMPTY);
  const [adding, setAdding] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [, start] = useTransition();

  const active = pages.find((p) => p.slug === slug);

  function switchTo(s: string) {
    if (s === slug) return;
    start(async () => {
      const page = await loadPage(s);
      setData((page?.data as Data) ?? EMPTY);
      setSlug(s);
    });
  }

  function add() {
    const title = newTitle.trim();
    if (!title) return;
    start(async () => {
      const created = await createPage(title);
      if (!created) { toast.error("Could not create the page."); return; }
      setPages((ps) => [...ps, created]);
      setNewTitle("");
      setAdding(false);
      setData(EMPTY);
      setSlug(created.slug);
      toast.success("Page added");
    });
  }

  function removeCurrent() {
    if (!active || active.slug === "home") return;
    if (!confirm(`Delete the “${active.title || active.slug}” page?`)) return;
    start(async () => {
      const ok = await deletePage(active.id);
      if (!ok) { toast.error("Could not delete."); return; }
      setPages((ps) => ps.filter((p) => p.id !== active.id));
      const home2 = await loadPage("home");
      setData((home2?.data as Data) ?? EMPTY);
      setSlug("home");
      toast.success("Page deleted");
    });
  }

  return (
    <div className="-mx-6 -my-6 flex h-[calc(100vh-3.5rem)] flex-col">
      {/* Page bar */}
      <div className="bg-background flex flex-wrap items-center gap-2 border-b px-4 py-2">
        <span className="text-muted-foreground text-xs font-medium tracking-wide uppercase">Pages:</span>
        {pages.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => switchTo(p.slug)}
            className={`rounded-full px-3 py-1 text-sm font-medium ${
              p.slug === slug ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:text-foreground"
            }`}
          >
            {p.slug === "home" ? "Home" : p.title || p.slug}
          </button>
        ))}
        {adding ? (
          <span className="flex items-center gap-1">
            <input
              autoFocus
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && add()}
              placeholder="Page title"
              className="border-input h-8 rounded-md border px-2 text-sm"
            />
            <button type="button" onClick={add} className="bg-primary text-primary-foreground rounded-md px-2 py-1 text-sm">Add</button>
            <button type="button" onClick={() => setAdding(false)} className="text-muted-foreground px-1 text-sm">Cancel</button>
          </span>
        ) : (
          <button type="button" onClick={() => setAdding(true)} className="text-primary inline-flex items-center gap-1 text-sm font-medium">
            <Plus className="h-3.5 w-3.5" /> New page
          </button>
        )}
        {active && active.slug !== "home" && (
          <button type="button" onClick={removeCurrent} className="text-destructive ml-auto inline-flex items-center gap-1 text-sm">
            <Trash2 className="h-3.5 w-3.5" /> Delete page
          </button>
        )}
      </div>
      {/* Editor */}
      <div className="min-h-0 flex-1">
        <Puck
          key={slug}
          config={puckConfig}
          data={data && Object.keys(data).length ? data : EMPTY}
          iframe={{ enabled: false }}
          onPublish={(d: Data) =>
            start(async () => {
              const ok = await savePage(slug, d);
              if (ok) toast.success("Page published");
              else toast.error("Could not save.");
            })
          }
        />
      </div>
    </div>
  );
}
