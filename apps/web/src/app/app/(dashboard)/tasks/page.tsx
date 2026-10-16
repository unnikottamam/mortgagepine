import Link from "next/link";
import { revalidatePath } from "next/cache";
import { api } from "@/lib/api";
import { getCurrentUser } from "@/lib/session";
import { cn } from "@/lib/utils";
import TasksView from "./TasksView";

export const dynamic = "force-dynamic";

const FILTERS = [
  { key: "open", label: "Open" },
  { key: "done", label: "Done" },
  { key: "all", label: "All" },
];

export default async function TasksPage({ searchParams }: PageProps<"/app/tasks">) {
  const user = await getCurrentUser();
  const orgId = user?.organizationId ?? "";
  const sp = await searchParams;
  const status = typeof sp?.status === "string" ? sp.status : "open";
  const [tasks, contacts] = await Promise.all([
    api.getTasks(orgId, status),
    api.getContacts(orgId),
  ]);
  const contactOptions = contacts.map((c) => ({
    id: c.id,
    name: [c.first_name, c.last_name].filter(Boolean).join(" "),
  }));

  async function createTask(title: string, dueAt: string | null, contactId: string | null) {
    "use server";
    const u = await getCurrentUser();
    if (!u) return false;
    const res = await api.createTask(u.organizationId, {
      title,
      due_at: dueAt || null,
      contact_id: contactId || null,
    });
    revalidatePath("/tasks");
    return res !== null;
  }

  async function toggleTask(id: string, done: boolean) {
    "use server";
    const u = await getCurrentUser();
    if (!u) return false;
    const res = await api.updateTask(u.organizationId, id, { done });
    revalidatePath("/tasks");
    return res !== null;
  }

  async function removeTask(id: string) {
    "use server";
    const u = await getCurrentUser();
    if (!u) return false;
    const ok = await api.deleteTask(u.organizationId, id);
    revalidatePath("/tasks");
    return ok;
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Tasks</h1>
        <p className="text-muted-foreground text-sm">Follow-ups and reminders.</p>
      </div>

      <div className="bg-muted/50 flex w-fit gap-1 rounded-lg p-1">
        {FILTERS.map((f) => {
          const active = f.key === status;
          return (
            <Link
              key={f.key}
              href={`/tasks?status=${f.key}`}
              className={cn(
                "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                active
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {f.label}
            </Link>
          );
        })}
      </div>

      <TasksView
        tasks={tasks}
        contacts={contactOptions}
        createTask={createTask}
        toggleTask={toggleTask}
        removeTask={removeTask}
      />
    </div>
  );
}
