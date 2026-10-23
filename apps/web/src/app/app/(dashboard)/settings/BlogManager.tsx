"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, Trash2, ExternalLink, Pencil, LayoutTemplate } from "lucide-react";
import type { BlogPostRow } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";

type Full = { id: string; title: string; excerpt: string | null; body: string; published: boolean };

export default function BlogManager({
  posts,
  siteUrl,
  create,
  update,
  remove,
  load,
}: {
  posts: BlogPostRow[];
  siteUrl: string;
  create: (d: { title: string; excerpt?: string; body?: string; published?: boolean }) => Promise<Full | null>;
  update: (id: string, d: { title?: string; excerpt?: string; body?: string; published?: boolean }) => Promise<boolean>;
  remove: (id: string) => Promise<boolean>;
  load: (id: string) => Promise<Full | null>;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [editing, setEditing] = useState<Full | null>(null);
  const [draft, setDraft] = useState({ title: "", excerpt: "", body: "", published: false });

  function openNew() {
    setEditing({ id: "", title: "", excerpt: "", body: "", published: false });
    setDraft({ title: "", excerpt: "", body: "", published: false });
  }
  function openEdit(id: string) {
    start(async () => {
      const full = await load(id);
      if (!full) { toast.error("Could not load the post."); return; }
      setEditing(full);
      setDraft({ title: full.title, excerpt: full.excerpt ?? "", body: full.body, published: full.published });
    });
  }

  function save() {
    if (!draft.title.trim()) return toast.error("Give the post a title.");
    start(async () => {
      const payload = {
        title: draft.title.trim(),
        excerpt: draft.excerpt.trim() || undefined,
        body: draft.body,
        published: draft.published,
      };
      const ok = editing && editing.id
        ? await update(editing.id, payload)
        : (await create(payload)) !== null;
      if (ok) {
        toast.success("Post saved");
        setEditing(null);
        router.refresh();
      } else toast.error("Could not save the post.");
    });
  }

  function del(id: string) {
    start(async () => {
      const ok = await remove(id);
      if (ok) { toast.success("Post deleted"); router.refresh(); }
      else toast.error("Could not delete.");
    });
  }

  if (editing) {
    return (
      <div className="flex flex-col gap-3">
        <h3 className="text-sm font-semibold">{editing.id ? "Edit post" : "New post"}</h3>
        <div className="flex flex-col gap-1.5">
          <Label>Title</Label>
          <Input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>Excerpt (shown in the list)</Label>
          <Input value={draft.excerpt} onChange={(e) => setDraft({ ...draft, excerpt: e.target.value })} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>Body</Label>
          <Textarea rows={10} value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })}
            placeholder="Write your post. Leave a blank line between paragraphs." />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <Checkbox checked={draft.published} onCheckedChange={(c) => setDraft({ ...draft, published: c === true })} />
          Published (visible on your public site)
        </label>
        <div className="flex gap-2">
          <Button type="button" size="sm" onClick={save} disabled={pending}>Save post</Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(null)} disabled={pending}>Cancel</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold">Blog</h3>
          <p className="text-muted-foreground text-sm">Posts on your public site, for SEO and client education.</p>
        </div>
        <Button type="button" size="sm" onClick={openNew}><Plus className="h-4 w-4" /> New post</Button>
      </div>
      {posts.length === 0 && <p className="text-muted-foreground text-sm">No posts yet.</p>}
      {posts.map((p) => (
        <Card key={p.id}>
          <CardContent className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate font-medium">{p.title}</p>
              <p className="text-muted-foreground text-xs">
                {p.published ? "Published" : "Draft"}
                {p.excerpt ? ` · ${p.excerpt}` : ""}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              {p.published && (
                <a href={`${siteUrl}/blog/${p.slug}`} target="_blank" rel="noreferrer"
                   className="text-muted-foreground hover:text-primary inline-flex items-center gap-1 text-xs">
                  <ExternalLink className="h-3.5 w-3.5" /> View
                </a>
              )}
              <a href={`/app/blog/${p.id}`} className="text-muted-foreground hover:text-primary inline-flex items-center gap-1 text-xs" title="Design with blocks">
                <LayoutTemplate className="h-3.5 w-3.5" /> Blocks
              </a>
              <Button type="button" variant="ghost" size="icon-sm" onClick={() => openEdit(p.id)} aria-label="Edit"><Pencil className="h-4 w-4" /></Button>
              <Button type="button" variant="ghost" size="icon-sm" onClick={() => del(p.id)} aria-label="Delete"><Trash2 className="text-destructive h-4 w-4" /></Button>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
