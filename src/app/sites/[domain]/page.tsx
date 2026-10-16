import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getTenantByKey } from "@/lib/tenant";

export const dynamic = "force-dynamic";

// A tenant broker's public website home. The [domain] segment is the subdomain
// slug or custom-domain host that middleware resolved (see PLAN.md §5.0).
export default async function TenantSite({
  params,
}: PageProps<"/sites/[domain]">) {
  const { domain } = await params;
  const tenant = await getTenantByKey(decodeURIComponent(domain));

  if (!tenant) notFound();

  return (
    <main className="mx-auto flex max-w-2xl flex-1 flex-col gap-10 px-4 py-16">
      <header>
        <p className="text-sm font-medium text-blue-600">{tenant.name}</p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight">
          Your mortgage, handled with care.
        </h1>
        <p className="mt-3 text-lg text-gray-600 dark:text-gray-300">
          Get pre-approved and find the right loan. Send a request below and
          {" "}
          {tenant.name} will reach out.
        </p>
      </header>

      <section className="rounded-2xl border border-gray-200 p-6 dark:border-gray-800">
        <h2 className="mb-4 text-lg font-semibold">Request a call back</h2>
        <LeadForm organizationId={tenant.id} />
      </section>

      <footer className="text-xs text-gray-400">
        Powered by MortgageGeneral · {tenant.slug}
      </footer>
    </main>
  );
}

// --- Lead capture (server action writes directly to this tenant's org) ---

function LeadForm({ organizationId }: { organizationId: string }) {
  async function createLead(formData: FormData) {
    "use server";
    const name = String(formData.get("name") ?? "").trim();
    const email = String(formData.get("email") ?? "").trim();
    const phone = String(formData.get("phone") ?? "").trim();
    const message = String(formData.get("message") ?? "").trim();
    if (!name || (!email && !phone)) return;

    await db.lead.create({
      data: {
        organizationId,
        name,
        email: email || null,
        phone: phone || null,
        message: message || null,
        source: "website",
      },
    });
    // Phase 2: trigger instant auto-reply + agent notification here.
  }

  return (
    <form action={createLead} className="flex flex-col gap-3">
      <input
        name="name"
        required
        placeholder="Your name"
        className="rounded-lg border border-gray-300 px-3 py-2 dark:border-gray-700 dark:bg-gray-900"
      />
      <input
        name="email"
        type="email"
        placeholder="Email"
        className="rounded-lg border border-gray-300 px-3 py-2 dark:border-gray-700 dark:bg-gray-900"
      />
      <input
        name="phone"
        placeholder="Phone"
        className="rounded-lg border border-gray-300 px-3 py-2 dark:border-gray-700 dark:bg-gray-900"
      />
      <textarea
        name="message"
        rows={3}
        placeholder="What are you looking for?"
        className="rounded-lg border border-gray-300 px-3 py-2 dark:border-gray-700 dark:bg-gray-900"
      />
      <button
        type="submit"
        className="rounded-lg bg-blue-600 px-4 py-2.5 font-medium text-white hover:bg-blue-700"
      >
        Send request
      </button>
    </form>
  );
}
