import { revalidatePath } from "next/cache";
import type { SequenceSavePayload } from "@/lib/api";
import { api } from "@/lib/api";
import { getCurrentUser } from "@/lib/session";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import TemplatesManager from "./TemplatesManager";
import SequencesManager from "./SequencesManager";

export const dynamic = "force-dynamic";

type Draft = {
  id: string | null;
  name: string;
  trigger: string;
  trigger_stage: string | null;
  active: boolean;
  steps: { template_id: string; delay_hours: number }[];
};

export default async function AutomationsPage() {
  const user = await getCurrentUser();
  const orgId = user?.organizationId ?? "";
  const [templates, sequences] = await Promise.all([
    api.getTemplates(orgId),
    api.getSequences(orgId),
  ]);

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
    <div className="flex max-w-4xl flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Automations</h1>
        <p className="text-muted-foreground text-sm">
          Manage your email templates and drip sequences.
        </p>
      </div>

      <Tabs defaultValue="templates">
        <TabsList>
          <TabsTrigger value="templates">Templates</TabsTrigger>
          <TabsTrigger value="sequences">Sequences</TabsTrigger>
        </TabsList>
        <TabsContent value="templates" className="pt-4">
          <TemplatesManager templates={templates} save={saveTemplate} remove={deleteTemplate} />
        </TabsContent>
        <TabsContent value="sequences" className="pt-4">
          <SequencesManager
            sequences={sequences}
            templates={templates}
            load={loadSequence}
            save={saveSequence}
            remove={deleteSequence}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
