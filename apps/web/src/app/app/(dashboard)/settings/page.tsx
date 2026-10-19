import { revalidatePath } from "next/cache";
import { api, type OrgSettings } from "@/lib/api";
import { getCurrentUser } from "@/lib/session";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import SettingsForm from "./SettingsForm";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await getCurrentUser();
  const orgId = user?.organizationId ?? "";
  const settings = await api.getOrgSettings(orgId);

  async function save(data: Partial<OrgSettings>): Promise<boolean> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return false;
    const res = await api.updateOrgSettings(u.organizationId, data);
    revalidatePath("/settings");
    return res !== null;
  }

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
        <p className="text-muted-foreground text-sm">
          Availability and scheduling preferences for your organization.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Calendar &amp; booking</CardTitle>
        </CardHeader>
        <CardContent>
          <SettingsForm settings={settings} save={save} />
        </CardContent>
      </Card>
    </div>
  );
}
