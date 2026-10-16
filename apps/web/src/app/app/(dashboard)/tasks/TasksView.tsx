"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, Trash2, CalendarClock } from "lucide-react";
import type { Task } from "@/lib/api";
import { cn } from "@/lib/utils";
import { DatePicker } from "@/components/date-picker";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type ContactOpt = { id: string; name: string };

function dueMeta(iso: string | null, done: boolean) {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const day = new Date(d);
  day.setHours(0, 0, 0, 0);
  const label = d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  if (done) return { label, tone: "text-muted-foreground" };
  if (day < today) return { label: `${label} · overdue`, tone: "text-destructive" };
  if (day.getTime() === today.getTime())
    return { label: `${label} · today`, tone: "text-amber-600 dark:text-amber-400" };
  return { label, tone: "text-muted-foreground" };
}

export default function TasksView({
  tasks,
  contacts,
  createTask,
  toggleTask,
  removeTask,
}: {
  tasks: Task[];
  contacts: ContactOpt[];
  createTask: (title: string, dueAt: string | null, contactId: string | null) => Promise<boolean>;
  toggleTask: (id: string, done: boolean) => Promise<boolean>;
  removeTask: (id: string) => Promise<boolean>;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [title, setTitle] = useState("");
  const [due, setDue] = useState("");
  const [contactId, setContactId] = useState("");

  function add() {
    if (!title.trim()) return;
    start(async () => {
      const ok = await createTask(title.trim(), due || null, contactId || null);
      if (ok) {
        setTitle("");
        setDue("");
        setContactId("");
        toast.success("Task added");
        router.refresh();
      } else {
        toast.error("Could not add task.");
      }
    });
  }

  function toggle(t: Task) {
    start(async () => {
      const ok = await toggleTask(t.id, !t.done);
      if (ok) router.refresh();
      else toast.error("Could not update task.");
    });
  }

  function remove(id: string) {
    start(async () => {
      const ok = await removeTask(id);
      if (ok) {
        toast.success("Task deleted");
        router.refresh();
      } else {
        toast.error("Could not delete task.");
      }
    });
  }

  return (
    <div className="flex flex-col gap-5">
      {/* New task */}
      <Card>
        <CardContent className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                add();
              }
            }}
            placeholder="Add a task… (e.g. Call Jordan re: rate lock)"
            className="flex-1"
          />
          <DatePicker
            value={due}
            onChange={setDue}
            placeholder="Due date"
            className="w-full sm:w-40"
          />
          <Select value={contactId} onValueChange={(v) => setContactId(v ? String(v) : "")}>
            <SelectTrigger className="w-full sm:w-44">
              <SelectValue placeholder="Link contact" />
            </SelectTrigger>
            <SelectContent>
              {contacts.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button type="button" onClick={add} disabled={pending || !title.trim()}>
            <Plus className="h-4 w-4" />
            Add
          </Button>
        </CardContent>
      </Card>

      {/* List */}
      {tasks.length === 0 ? (
        <Card className="text-muted-foreground border-dashed p-10 text-center text-sm">
          Nothing here. Add a task above.
        </Card>
      ) : (
        <Card className="divide-border divide-y p-0">
          {tasks.map((t) => {
            const meta = dueMeta(t.due_at, t.done);
            return (
              <div key={t.id} className="group flex items-center gap-3 px-4 py-3">
                <Checkbox checked={t.done} onCheckedChange={() => toggle(t)} disabled={pending} />
                <div className="min-w-0 flex-1">
                  <p className={cn("text-sm", t.done && "text-muted-foreground line-through")}>
                    {t.title}
                  </p>
                  <div className="text-muted-foreground mt-0.5 flex items-center gap-2 text-xs">
                    {meta && (
                      <span className={cn("flex items-center gap-1", meta.tone)}>
                        <CalendarClock className="h-3 w-3" />
                        {meta.label}
                      </span>
                    )}
                    {t.contact_id && t.contact_name && (
                      <Link href={`/contacts/${t.contact_id}`} className="hover:text-primary">
                        {t.contact_name}
                      </Link>
                    )}
                  </div>
                </div>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="opacity-0 group-hover:opacity-100"
                  onClick={() => remove(t.id)}
                  disabled={pending}
                  aria-label="Delete task"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            );
          })}
        </Card>
      )}
    </div>
  );
}
