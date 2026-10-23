import Link from "next/link";
import { revalidatePath } from "next/cache";
import {
  api,
  type AgentProfile,
  type AvailabilityBlock,
  type OrgSettings,
  type SiteBlock,
  type SiteBlockKind,
  type SiteContent,
} from "@/lib/api";
import { publicSiteUrl } from "@/lib/config";
import { getCurrentUser } from "@/lib/session";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import SettingsForm from "./SettingsForm";
import SiteForm from "./SiteForm";
import BlocksEditor from "./BlocksEditor";
import BlogManager from "./BlogManager";
import CommissionForm from "./CommissionForm";
import SignatureForm from "./SignatureForm";
import SocialForm from "./SocialForm";
import ProfileForm from "./ProfileForm";
import BrokerageForm from "./BrokerageForm";
import OptionListManager from "./OptionListManager";
import TeamManager from "./TeamManager";
import AvailabilityCalendar from "./AvailabilityCalendar";
import { SecretField } from "@/components/secret-field";

export const dynamic = "force-dynamic";

const BASE_TABS = [
  { key: "profile", label: "My profile" },
  { key: "website", label: "Public website" },
  { key: "blog", label: "Blog" },
  { key: "calendar", label: "Calendar & booking" },
  { key: "commission", label: "Commission" },
  { key: "social", label: "Social & links" },
  { key: "signature", label: "Email signature" },
] as const;
// Admin/owner-only tabs.
const ADMIN_TABS = [
  { key: "brokerage", label: "Brokerage" },
  { key: "team", label: "Team" },
  { key: "webhook", label: "Lead capture" },
] as const;

export default async function SettingsPage({ searchParams }: PageProps<"/app/settings">) {
  const user = await getCurrentUser();
  const orgId = user?.organizationId ?? "";
  const isAdmin = user?.role === "OWNER" || user?.role === "ADMIN";
  const TABS = isAdmin ? [...BASE_TABS, ...ADMIN_TABS] : [...BASE_TABS];
  const sp = await searchParams;
  const tab = TABS.some((t) => t.key === sp?.tab) ? (sp!.tab as string) : "profile";
  const [settings, webhook, site, blocks, users, profile, siteBlocks] = await Promise.all([
    api.getOrgSettings(orgId),
    api.getWebhookInfo(orgId),
    api.getSite(orgId),
    api.getAvailabilityBlocks(orgId),
    isAdmin ? api.getUsers(orgId) : Promise.resolve([]),
    api.getMyProfile(),
    api.getSiteBlocks(orgId),
  ]);
  const blogPosts = await api.getBlogPosts(orgId);
  const mySiteBlocks = await api.getMySiteBlocks();
  const lenders = isAdmin ? await api.getLenders(orgId) : [];
  const products = isAdmin ? await api.getOptions(orgId, "deal_product") : [];
  const siteUrl = settings.slug ? publicSiteUrl(settings.slug) : "";

  async function addLender(name: string): Promise<boolean> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return false;
    const res = await api.createLender(u.organizationId, name);
    revalidatePath("/settings");
    return res !== null;
  }

  async function removeLender(id: string): Promise<boolean> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return false;
    const ok = await api.deleteLender(u.organizationId, id);
    revalidatePath("/settings");
    return ok;
  }

  async function addProduct(name: string): Promise<boolean> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return false;
    const res = await api.createOption(u.organizationId, "deal_product", name);
    revalidatePath("/settings");
    return res !== null;
  }

  async function removeProduct(id: string): Promise<boolean> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return false;
    const ok = await api.deleteOption(u.organizationId, "deal_product", id);
    revalidatePath("/settings");
    return ok;
  }

  async function save(data: Partial<OrgSettings>): Promise<boolean> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return false;
    const res = await api.updateOrgSettings(u.organizationId, data);
    revalidatePath("/settings");
    return res !== null;
  }

  async function previewEmail(
    data: { subject: string; body: string; signature?: string },
  ): Promise<{ subject: string; html: string } | null> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return null;
    return api.previewEmail(u.organizationId, data);
  }

  async function addAgent(data: {
    name: string;
    email: string;
    role: string;
    nmls_id?: string;
  }): Promise<string | null> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return null;
    const res = await api.createUser(u.organizationId, data);
    revalidatePath("/settings");
    return res?.invite_link ?? null;
  }

  async function saveProfile(
    data: Partial<Omit<AgentProfile, "email" | "has_photo" | "branding_enabled">>,
  ): Promise<boolean> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return false;
    const res = await api.updateMyProfile(data);
    revalidatePath("/settings");
    return res !== null;
  }

  async function uploadMyPhoto(formData: FormData): Promise<boolean> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return false;
    const ok = await api.uploadMyPhoto(formData);
    revalidatePath("/settings");
    return ok;
  }

  async function removeMyPhoto(): Promise<boolean> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return false;
    const ok = await api.deleteMyPhoto();
    revalidatePath("/settings");
    return ok;
  }

  // Agent's own site blocks (My profile → My website).
  async function createMyBlock(kind: SiteBlockKind): Promise<SiteBlock | null> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return null;
    const res = await api.createMySiteBlock({ kind, data: {} });
    revalidatePath("/settings");
    return res;
  }
  async function updateMyBlock(id: string, patch: { data?: Record<string, unknown>; visible?: boolean }): Promise<boolean> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return false;
    const res = await api.updateMySiteBlock(id, patch);
    revalidatePath("/settings");
    return res !== null;
  }
  async function removeMyBlock(id: string): Promise<boolean> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return false;
    const ok = await api.deleteMySiteBlock(id);
    revalidatePath("/settings");
    return ok;
  }
  async function reorderMyBlocks(ids: string[]): Promise<boolean> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return false;
    const res = await api.reorderMySiteBlocks(ids);
    revalidatePath("/settings");
    return res !== null;
  }

  async function createSection(kind: SiteBlockKind): Promise<SiteBlock | null> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return null;
    const res = await api.createSiteBlock(u.organizationId, { kind, data: {} });
    revalidatePath("/settings");
    return res;
  }

  async function updateSection(
    id: string,
    patch: { data?: Record<string, unknown>; visible?: boolean },
  ): Promise<boolean> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return false;
    const res = await api.updateSiteBlock(u.organizationId, id, patch);
    revalidatePath("/settings");
    return res !== null;
  }

  async function removeSection(id: string): Promise<boolean> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return false;
    const ok = await api.deleteSiteBlock(u.organizationId, id);
    revalidatePath("/settings");
    return ok;
  }

  async function reorderSections(ids: string[]): Promise<boolean> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return false;
    const res = await api.reorderSiteBlocks(u.organizationId, ids);
    revalidatePath("/settings");
    return res !== null;
  }

  type PostFull = { id: string; title: string; excerpt: string | null; body: string; published: boolean };
  async function createPost(d: { title: string; excerpt?: string; body?: string; published?: boolean }): Promise<PostFull | null> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return null;
    const res = await api.createBlogPost(u.organizationId, d);
    revalidatePath("/settings");
    return res;
  }
  async function updatePost(id: string, d: { title?: string; excerpt?: string; body?: string; published?: boolean }): Promise<boolean> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return false;
    const res = await api.updateBlogPost(u.organizationId, id, d);
    revalidatePath("/settings");
    return res !== null;
  }
  async function removePost(id: string): Promise<boolean> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return false;
    const ok = await api.deleteBlogPost(u.organizationId, id);
    revalidatePath("/settings");
    return ok;
  }
  async function loadPost(id: string): Promise<PostFull | null> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return null;
    return api.getBlogPost(u.organizationId, id);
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

  async function uploadPerson(formData: FormData): Promise<boolean> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return false;
    const ok = await api.uploadPersonImage(u.organizationId, formData);
    revalidatePath("/settings");
    return ok;
  }

  async function removePerson(): Promise<boolean> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return false;
    const ok = await api.deletePersonImage(u.organizationId);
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

  const active = TABS.find((t) => t.key === tab) ?? TABS[0];

  return (
    <div className="flex max-w-7xl flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
        <p className="text-muted-foreground text-sm">
          Your organization&apos;s preferences, grouped by area.
        </p>
      </div>

      {/* URL-driven sub-tabs (?tab=…). */}
      <div className="flex flex-wrap gap-4 border-b text-sm">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={`/settings?tab=${t.key}`}
            className={cn(
              "-mb-px border-b-2 px-1 pb-2 font-medium transition-colors",
              t.key === active.key
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}
          </Link>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{active.label}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          {active.key === "profile" &&
            (profile ? (
              <ProfileForm
                profile={profile}
                userId={user?.id ?? ""}
                save={saveProfile}
                uploadPhoto={uploadMyPhoto}
                removePhoto={removeMyPhoto}
                siteUrl={siteUrl}
                siteBlocks={mySiteBlocks}
                createBlock={createMyBlock}
                updateBlock={updateMyBlock}
                removeBlock={removeMyBlock}
                reorderBlocks={reorderMyBlocks}
              />
            ) : (
              <p className="text-muted-foreground text-sm">Could not load your profile.</p>
            ))}

          {active.key === "website" && (
            <>
              <div className="border-primary/30 bg-primary/5 flex items-center justify-between gap-3 rounded-lg border p-3">
                <div className="text-sm">
                  <p className="font-medium">Visual site builder</p>
                  <p className="text-muted-foreground text-xs">Drag-and-drop design for your brokerage home page.</p>
                </div>
                <Link href="/site-builder" className="bg-primary text-primary-foreground shrink-0 rounded-lg px-4 py-2 text-sm font-medium">
                  Open builder
                </Link>
              </div>
              {siteUrl && (
                <div className="bg-muted/40 flex flex-col gap-1.5 rounded-lg border p-3 text-sm">
                  <span className="font-medium">Your public site</span>
                  <a href={siteUrl} target="_blank" rel="noreferrer" className="text-primary w-fit break-all hover:underline">
                    {siteUrl}
                  </a>
                  <span className="text-muted-foreground text-xs">
                    Individual pages:{" "}
                    <a href={siteUrl} target="_blank" rel="noreferrer" className="hover:underline">Home</a>
                    {" · "}
                    <a href={`${siteUrl}/blog`} target="_blank" rel="noreferrer" className="hover:underline">Blog</a>
                    {blogPosts.filter((p) => p.published).map((p) => (
                      <span key={p.id}>
                        {" · "}
                        <a href={`${siteUrl}/blog/${p.slug}`} target="_blank" rel="noreferrer" className="hover:underline">{p.title}</a>
                      </span>
                    ))}
                  </span>
                </div>
              )}
              <SiteForm
                site={site}
                save={saveSite}
                orgId={orgId}
                uploadLogo={uploadLogo}
                removeLogo={removeLogo}
                uploadPerson={uploadPerson}
                removePerson={removePerson}
              />
              <div className="border-t pt-6">
                <BlocksEditor
                  initialBlocks={siteBlocks}
                  create={createSection}
                  update={updateSection}
                  remove={removeSection}
                  reorder={reorderSections}
                />
              </div>
            </>
          )}

          {active.key === "blog" && (
            <BlogManager
              posts={blogPosts}
              siteUrl={siteUrl}
              create={createPost}
              update={updatePost}
              remove={removePost}
              load={loadPost}
            />
          )}

          {active.key === "calendar" && (
            <>
              <SettingsForm settings={settings} save={save} />
              <div className="flex flex-col gap-3 border-t pt-5">
                <div>
                  <h3 className="text-sm font-semibold">Availability calendar</h3>
                  <p className="text-muted-foreground text-sm">
                    Booking is offered 6:00am–9:00pm on your working days for the next month. Pick
                    a date to block the whole day or individual timeslots — blocked times are
                    removed from your public booking page.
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
            </>
          )}

          {active.key === "commission" && (
            <CommissionForm rate={settings.commission_rate} save={save} />
          )}

          {active.key === "signature" && (
            <SignatureForm signature={settings.email_signature} save={save} preview={previewEmail} />
          )}

          {active.key === "social" && <SocialForm settings={settings} save={save} />}

          {active.key === "brokerage" && (
            <>
              <BrokerageForm settings={settings} save={save} />
              <div className="border-t pt-6">
                <OptionListManager
                  title="Lenders"
                  description="The lenders your agents can choose from on a deal. Seeded with Canadian banks and popular lenders — add your own."
                  items={lenders}
                  add={addLender}
                  remove={removeLender}
                  addPlaceholder="Add a lender (e.g. a credit union)"
                />
              </div>
              <div className="border-t pt-6">
                <OptionListManager
                  title="Deal products"
                  description="Mortgage products agents can pick on a deal (terms, HELOC, etc.). Seeded with common options — add your own."
                  items={products}
                  add={addProduct}
                  remove={removeProduct}
                  addPlaceholder="Add a product (e.g. 6-month convertible)"
                />
              </div>
            </>
          )}

          {active.key === "team" && <TeamManager users={users} create={addAgent} />}

          {active.key === "webhook" &&
            (webhook.url ? (
              <>
                <p className="text-muted-foreground text-sm">
                  Send leads from Meta Lead Ads, Google Lead Forms, or any tool (Zapier/Make)
                  straight into your inbox. Add <code className="text-xs">&amp;platform=meta</code>{" "}
                  or <code className="text-xs">google</code> for those platforms&apos; native
                  payloads. Keep the token secret — anyone with it can submit leads.
                </p>
                <div className="flex flex-col gap-1.5">
                  <Label>Endpoint URL (token included)</Label>
                  <SecretField value={fullUrl} label="Webhook endpoint URL" />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label>Token</Label>
                  <SecretField value={webhook.token} label="Webhook token" />
                </div>
              </>
            ) : (
              <p className="text-muted-foreground text-sm">
                Lead-capture webhook isn&apos;t available in this environment.
              </p>
            ))}
        </CardContent>
      </Card>
    </div>
  );
}
