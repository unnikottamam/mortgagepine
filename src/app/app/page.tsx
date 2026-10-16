import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/session";

export const dynamic = "force-dynamic";

async function getStats(organizationId: string) {
  // Resilient: if the DB isn't set up yet, show zeros instead of crashing.
  try {
    const [leads, contacts, openDeals, tasks] = await Promise.all([
      db.lead.count({ where: { organizationId, status: "NEW" } }),
      db.contact.count({ where: { organizationId } }),
      db.deal.count({
        where: { organizationId, stage: { notIn: ["FUNDED", "LOST"] } },
      }),
      db.task.count({ where: { organizationId, done: false } }),
    ]);
    return { leads, contacts, openDeals, tasks, ok: true };
  } catch {
    return { leads: 0, contacts: 0, openDeals: 0, tasks: 0, ok: false };
  }
}

export default async function DashboardPage() {
  const user = await getCurrentUser();
  const stats = await getStats(user?.organizationId ?? "");

  const tiles = [
    ["New leads", stats.leads],
    ["Contacts", stats.contacts],
    ["Open deals", stats.openDeals],
    ["Open tasks", stats.tasks],
  ] as const;

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">Dashboard</h1>

      {!stats.ok && (
        <p className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
          Database not connected yet. Set <code>DATABASE_URL</code>, then run{" "}
          <code>pnpm prisma migrate dev</code> and <code>pnpm db:seed</code> —
          see DEPLOY.md.
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {tiles.map(([label, value]) => (
          <div
            key={label}
            className="rounded-xl border border-gray-200 p-5 dark:border-gray-800"
          >
            <p className="text-sm text-gray-500">{label}</p>
            <p className="mt-1 text-3xl font-bold">{value}</p>
          </div>
        ))}
      </div>

      <p className="text-sm text-gray-500">
        Phase 1 builds the lead inbox, contact timeline, and the pipeline board
        on top of this skeleton (see PLAN.md §8).
      </p>
    </div>
  );
}
