import Link from "next/link";
import { revalidatePath } from "next/cache";
import type { SequenceSavePayload } from "@/lib/api";
import { api } from "@/lib/api";
import { getCurrentUser } from "@/lib/session";
import { cn } from "@/lib/utils";
import TemplatesManager from "./TemplatesManager";
import SequencesManager from "./SequencesManager";

export const dynamic = "force-dynamic";

const TABS = [
  { key: "templates", label: "Templates" },
  { key: "sequences", label: "Sequences" },
] as const;

type Draft = {
  id: string | null;
  name: string;
  trigger: string;
  trigger_stage: string | null;
  active: boolean;
  steps: { template_id: string; delay_hours: number }[];
};

export default async function AutomationsPage({ searchParams }: PageProps<"/app/automations">) {
  const user = await getCurrentUser();
  const orgId = user?.organizationId ?? "";
  const sp = await searchParams;
  const tab = sp?.tab === "sequences" ? "sequences" : "templates";
  const [templates, sequences, settings] = await Promise.all([
    api.getTemplates(orgId),
    api.getSequences(orgId),
    api.getOrgSettings(orgId),
  ]);

  // Sample values for the template preview (so {{merge_fields}} resolve).
  const previewValues: Record<string, string> = {
    first_name: "Jordan",
    last_name: "Rivera",
    full_name: "Jordan Rivera",
    email: "jordan@example.com",
    agent: user?.name ?? user?.email ?? "You",
    broker: settings.name,
    website: settings.social_website ?? "",
    linkedin: settings.social_linkedin ?? "",
    facebook: settings.social_facebook ?? "",
    instagram: settings.social_instagram ?? "",
    twitter: settings.social_twitter ?? "",
  };

  async function saveTemplate(
    id: string | null,
    data: { name: string; subject: string; body: string },
  ): Promise<boolean> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return false;
    const res = id
      ? await api.updateTemplate(u.organizationId, id, data)
      : await api.createTemplate(u.organizationId, data);
    revalidatePath("/automations");
    return res !== null;
  }

  async function deleteTemplate(id: string): Promise<boolean> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return false;
    const ok = await api.deleteTemplate(u.organizationId, id);
    revalidatePath("/automations");
    return ok;
  }

  async function loadSequence(id: string): Promise<Draft | null> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return null;
    const d = await api.getSequence(u.organizationId, id);
    if (!d) return null;
    return {
      id: d.id,
      name: d.name,
      trigger: d.trigger,
      trigger_stage: d.trigger_stage,
      active: d.active,
      steps: d.steps.map((s) => ({ template_id: s.template_id, delay_hours: s.delay_hours })),
    };
  }

  async function saveSequence(
    id: string | null,
    payload: SequenceSavePayload,
  ): Promise<boolean> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return false;
    const res = id
      ? await api.updateSequence(u.organizationId, id, payload)
      : await api.createSequence(u.organizationId, payload);
    revalidatePath("/automations");
    return res !== null;
  }

  async function deleteSequence(id: string): Promise<boolean> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return false;
    const ok = await api.deleteSequence(u.organizationId, id);
    revalidatePath("/automations");
    return ok;
  }

  return (
    <div className="flex max-w-7xl flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Automations</h1>
        <p className="text-muted-foreground text-sm">
          Manage your email templates and drip sequences.
        </p>
      </div>

      <div className="flex flex-wrap gap-4 border-b text-sm">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={`/automations?tab=${t.key}`}
            className={cn(
              "-mb-px border-b-2 px-1 pb-2 font-medium transition-colors",
              t.key === tab
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}
          </Link>
        ))}
      </div>

      <div className="pt-1">
        {tab === "templates" ? (
          <TemplatesManager
            templates={templates}
            save={saveTemplate}
            remove={deleteTemplate}
            previewValues={previewValues}
            signatureTemplate={settings.email_signature ?? "Warm regards,\n{{agent}}\n{{broker}}"}
          />
        ) : (
          <SequencesManager
            sequences={sequences}
            templates={templates}
            load={loadSequence}
            save={saveSequence}
            remove={deleteSequence}
          />
        )}
      </div>
    </div>
  );
}
