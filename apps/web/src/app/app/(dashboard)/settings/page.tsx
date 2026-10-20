import { revalidatePath } from "next/cache";
import { api, type AvailabilityBlock, type OrgSettings, type SiteContent } from "@/lib/api";
import { getCurrentUser } from "@/lib/session";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import SettingsForm from "./SettingsForm";
import SiteForm from "./SiteForm";
import CommissionForm from "./CommissionForm";
import AvailabilityCalendar from "./AvailabilityCalendar";
import { SecretField } from "@/components/secret-field";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await getCurrentUser();
  const orgId = user?.organizationId ?? "";
  const [settings, webhook, site, blocks] = await Promise.all([
    api.getOrgSettings(orgId),
    api.getWebhookInfo(orgId),
    api.getSite(orgId),
    api.getAvailabilityBlocks(orgId),
  ]);

  async function save(data: Partial<OrgSettings>): Promise<boolean> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return false;
    const res = await api.updateOrgSettings(u.organizationId, data);
    revalidatePath("/settings");
    return res !== null;
  }

  async function saveSite(data: Partial<SiteContent>): Promise<boolean> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return false;
    const res = await api.updateSite(u.organizationId, data);
    revalidatePath("/settings");
    return res !== null;
  }

  async function uploadLogo(formData: FormData): Promise<boolean> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return false;
    const ok = await api.uploadSiteLogo(u.organizationId, formData);
    revalidatePath("/settings");
    return ok;
  }

  async function removeLogo(): Promise<boolean> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return false;
    const ok = await api.deleteSiteLogo(u.organizationId);
    revalidatePath("/settings");
    return ok;
  }

  async function addBlock(data: {
    day: string;
    start_minute?: number;
    end_minute?: number;
  }): Promise<AvailabilityBlock | null> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return null;
    const res = await api.addAvailabilityBlock(u.organizationId, data);
    revalidatePath("/settings");
    return res;
  }

  async function removeBlock(blockId: string): Promise<boolean> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return false;
    const ok = await api.removeAvailabilityBlock(u.organizationId, blockId);
    revalidatePath("/settings");
    return ok;
  }

  const fullUrl = webhook.url ? `${webhook.url}?token=${webhook.token}` : "";

  return (
    <div className="flex max-w-7xl flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
        <p className="text-muted-foreground text-sm">
          Availability and scheduling preferences for your organization.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Public website</CardTitle>
        </CardHeader>
        <CardContent>
          <SiteForm
            site={site}
            save={saveSite}
            orgId={orgId}
            uploadLogo={uploadLogo}
            removeLogo={removeLogo}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Calendar &amp; booking</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          <SettingsForm settings={settings} save={save} />
          <div className="flex flex-col gap-3 border-t pt-5">
            <div>
              <h3 className="text-sm font-semibold">Availability calendar</h3>
              <p className="text-muted-foreground text-sm">
                Booking is offered 6:00am–9:00pm on your working days for the next month. Pick a
                date to block the whole day or individual timeslots — blocked times are removed
                from your public booking page.
              </p>
            </div>
            <AvailabilityCalendar
              workdays={settings.workdays}
              slotMinutes={settings.slot_minutes}
              initialBlocks={blocks}
              addBlock={addBlock}
              removeBlock={removeBlock}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Commission</CardTitle>
        </CardHeader>
        <CardContent>
          <CommissionForm rate={settings.commission_rate} save={save} />
        </CardContent>
      </Card>

      {webhook.url && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Lead capture webhook</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <p className="text-muted-foreground text-sm">
              Send leads from Meta Lead Ads, Google Lead Forms, or any tool (Zapier/Make)
              straight into your inbox. Add <code className="text-xs">&amp;platform=meta</code>{" "}
              or <code className="text-xs">google</code> for those platforms&apos; native payloads.
              Keep the token secret — anyone with it can submit leads.
            </p>
            <div className="flex flex-col gap-1.5">
              <Label>Endpoint URL (token included)</Label>
              <SecretField value={fullUrl} label="Webhook endpoint URL" />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Token</Label>
              <SecretField value={webhook.token} label="Webhook token" />
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
