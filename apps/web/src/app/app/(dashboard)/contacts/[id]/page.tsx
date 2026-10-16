import Link from "next/link";
import { notFound } from "next/navigation";
import { revalidatePath } from "next/cache";
import { api } from "@/lib/api";
import { getCurrentUser } from "@/lib/session";

export const dynamic = "force-dynamic";

const money = new Intl.NumberFormat("en-CA", {
  style: "currency",
  currency: "CAD",
  maximumFractionDigits: 0,
});

const ACTIVITY_TYPES = ["NOTE", "CALL", "EMAIL", "SMS", "MEETING"];

function when(iso: string) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      });
}

export default async function ContactDetailPage({
  params,
}: PageProps<"/app/contacts/[id]">) {
  const { id } = await params;
  const user = await getCurrentUser();
  const orgId = user?.organizationId ?? "";
  const contact = await api.getContact(orgId, id);
  if (!contact) notFound();

  const name = [contact.first_name, contact.last_name].filter(Boolean).join(" ");

  async function addNote(formData: FormData) {
    "use server";
    const u = await getCurrentUser();
    if (!u) return;
    const type = String(formData.get("type") ?? "NOTE");
    const body = String(formData.get("body") ?? "").trim();
    if (!body) return;
    await api.addActivity(u.organizationId, id, type, body);
    revalidatePath(`/contacts/${id}`);
  }

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <div>
        <Link href="/contacts" className="text-xs text-gray-400 hover:text-blue-600">
          ← Contacts
        </Link>
        <h1 className="mt-1 text-2xl font-bold">{name}</h1>
        <p className="text-sm text-gray-500">
          {[contact.email, contact.phone].filter(Boolean).join(" · ") || "No contact info"}
        </p>
      </div>

      {/* Deals */}
      <section>
        <h2 className="mb-2 text-sm font-semibold text-gray-500">Deals</h2>
        {contact.deals.length === 0 ? (
          <p className="text-sm text-gray-400">No deals yet.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {contact.deals.map((d) => (
              <li
                key={d.id}
                className="flex items-center justify-between rounded-lg border border-gray-200 px-3 py-2 text-sm dark:border-gray-800"
              >
                <span>
                  <span className="rounded bg-gray-100 px-1.5 py-0.5 text-xs dark:bg-gray-800">
                    {d.stage}
                  </span>{" "}
                  {d.product ?? "—"}
                </span>
                <span className="text-gray-500">
                  {d.loan_amount != null ? money.format(d.loan_amount) : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Add activity */}
      <section>
        <h2 className="mb-2 text-sm font-semibold text-gray-500">Log activity</h2>
        <form action={addNote} className="flex flex-col gap-2">
          <div className="flex gap-2">
            <select
              name="type"
              className="rounded-lg border border-gray-300 px-2 py-2 text-sm dark:border-gray-700 dark:bg-gray-900"
            >
              {ACTIVITY_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            <input
              name="body"
              required
              placeholder="Add a note, call summary, email recap…"
              className="flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm dark:border-gray-700 dark:bg-gray-900"
            />
            <button
              type="submit"
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
            >
              Add
            </button>
          </div>
        </form>
      </section>

      {/* Timeline */}
      <section>
        <h2 className="mb-3 text-sm font-semibold text-gray-500">Timeline</h2>
        {contact.activities.length === 0 ? (
          <p className="text-sm text-gray-400">No activity yet. Log the first one above.</p>
        ) : (
          <ol className="flex flex-col gap-4 border-l border-gray-200 pl-4 dark:border-gray-800">
            {contact.activities.map((a) => (
              <li key={a.id} className="relative">
                <span className="absolute -left-[21px] top-1 h-2 w-2 rounded-full bg-blue-500" />
                <div className="flex items-center gap-2">
                  <span className="rounded bg-gray-100 px-1.5 py-0.5 text-xs font-medium text-gray-600 dark:bg-gray-800 dark:text-gray-300">
                    {a.type}
                  </span>
                  <span className="text-xs text-gray-400">{when(a.created_at)}</span>
                </div>
                <p className="mt-1 text-sm whitespace-pre-wrap">{a.body}</p>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
