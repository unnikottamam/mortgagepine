import { api } from "@/lib/api";
import { getCurrentUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const user = await getCurrentUser();
  const stats = await api.getDashboardStats(user?.organizationId ?? "");
  const connected = stats.contacts + stats.leads + stats.open_deals + stats.open_tasks > 0;

  const tiles = [
    ["New leads", stats.leads],
    ["Contacts", stats.contacts],
    ["Open deals", stats.open_deals],
    ["Open tasks", stats.open_tasks],
  ] as const;

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">Dashboard</h1>

      {!connected && (
        <p className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
          No data yet. Start the API (<code>apps/api</code>) and seed it — see
          DEPLOY.md. The frontend reads all data from the FastAPI backend.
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
