import Link from "next/link";
import { notFound } from "next/navigation";
import { revalidatePath } from "next/cache";
import { ArrowLeft } from "lucide-react";
import { api } from "@/lib/api";
import { activityTypeLabel } from "@/lib/labels";
import { APP_HOST, IS_PROD } from "@/lib/config";
import { getCurrentUser } from "@/lib/session";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type {
  DealCreateInput,
  DealDetailsUpdate,
  QualificationInput,
  QualificationResult,
} from "@/lib/api";
import AddActivity from "./AddActivity";
import DealsPanel from "./DealsPanel";
import ContactInfo from "./ContactInfo";
import Documents from "./Documents";
import ContactAffordability from "./ContactAffordability";
import SendEmail from "./SendEmail";
import Sequences from "./Sequences";
import Meetings from "./Meetings";
import ClientPortal from "./ClientPortal";
import ApplicantsManager from "./ApplicantsManager";

export const dynamic = "force-dynamic";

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

export default async function ContactDetailPage({ params }: PageProps<"/app/contacts/[id]">) {
  const { id } = await params;
  const user = await getCurrentUser();
  const orgId = user?.organizationId ?? "";
  const contact = await api.getContact(orgId, id);
  if (!contact) notFound();
  const documents = await api.getDocuments(orgId, id);
  const income = await api.getContactIncome(orgId, id);
  const templates = await api.getTemplates(orgId);
  const [sequences, enrollments, meetings, calendarFeed, portalLink] = await Promise.all([
    api.getSequences(orgId),
    api.getEnrollments(orgId, id),
    api.getMeetings(orgId, id),
    api.getCalendarFeed(orgId),
    api.getPortalLink(orgId, id),
  ]);
  // Each deal's document checklist (for the client-portal card) + applicants.
  const [checklists, applicantSets, allContacts, segmentCatalog, lenderList, productList] = await Promise.all([
    Promise.all(contact.deals.map((d) => api.getChecklist(orgId, d.id))),
    Promise.all(contact.deals.map((d) => api.getApplicants(orgId, d.id))),
    api.getContacts(orgId),
    api.getSegments(),
    api.getLenders(orgId),
    api.getOptions(orgId, "deal_product"),
  ]);
  const lenderNames = lenderList.map((l) => l.name);
  const productNames = productList.map((p) => p.name);
  const portalDeals = contact.deals.map((d, i) => ({
    id: d.id,
    stage: d.stage,
    product: d.product ?? null,
    items: checklists[i],
    applicants: applicantSets[i],
  }));
  const applicantDeals = contact.deals.map((d, i) => ({
    id: d.id,
    stage: d.stage,
    product: d.product ?? null,
    applicants: applicantSets[i],
  }));
  const contactOpts = allContacts.map((c) => ({
    id: c.id,
    first_name: c.first_name,
    last_name: c.last_name,
  }));
  // Combined household income across the borrowers on this contact's application.
  const dealIncome = contact.deals[0] ? await api.getDealIncome(orgId, contact.deals[0].id) : null;
  const household =
    dealIncome && dealIncome.breakdown.length > 1
      ? {
          combined: dealIncome.combined_annual_income,
          borrowerCount: dealIncome.borrower_count,
          breakdown: dealIncome.breakdown,
        }
      : null;
  const portalUrl = portalLink.token
    ? `${IS_PROD ? "https" : "http"}://${APP_HOST}/portal/${portalLink.token}`
    : "";

  const name = [contact.first_name, contact.last_name].filter(Boolean).join(" ");
  const init = [contact.first_name?.[0], contact.last_name?.[0]].filter(Boolean).join("").toUpperCase();
  const incomplete = !contact.email || !contact.phone || !contact.address;

  async function addNote(type: string, body: string): Promise<boolean> {
    "use server";
    const u = await getCurrentUser();
    if (!u || !body.trim()) return false;
    const res = await api.addActivity(u.organizationId, id, type, body.trim());
    revalidatePath(`/contacts/${id}`);
    return res !== null;
  }

  async function saveContact(data: {
    first_name: string;
    last_name?: string;
    email: string;
    phone: string;
    address: string;
  }): Promise<boolean> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return false;
    const res = await api.updateContact(u.organizationId, id, data);
    revalidatePath(`/contacts/${id}`);
    return res !== null;
  }

  async function saveDealDetails(
    dealId: string,
    data: DealDetailsUpdate,
  ): Promise<boolean> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return false;
    const res = await api.updateDealDetails(u.organizationId, dealId, data);
    revalidatePath(`/contacts/${id}`);
    return res !== null;
  }

  async function createDeal(data: DealCreateInput): Promise<boolean> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return false;
    const res = await api.createDeal(u.organizationId, data);
    revalidatePath(`/contacts/${id}`);
    return res !== null;
  }

  async function uploadDoc(formData: FormData): Promise<boolean> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return false;
    const res = await api.uploadDocument(u.organizationId, id, formData);
    revalidatePath(`/contacts/${id}`);
    return res !== null;
  }

  async function confirmDoc(
    docId: string,
    extracted: Record<string, unknown>,
  ): Promise<boolean> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return false;
    const res = await api.confirmDocument(u.organizationId, docId, extracted);
    revalidatePath(`/contacts/${id}`);
    return res !== null;
  }

  async function qualifyForContact(
    input: QualificationInput,
  ): Promise<QualificationResult | null> {
    "use server";
    return api.qualify(input);
  }

  async function sendEmail(subject: string, body: string): Promise<boolean> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return false;
    const res = await api.sendContactEmail(u.organizationId, id, subject, body);
    revalidatePath(`/contacts/${id}`);
    return res !== null;
  }

  async function enrollInSequence(sequenceId: string): Promise<boolean> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return false;
    const res = await api.enrollContact(u.organizationId, id, sequenceId);
    revalidatePath(`/contacts/${id}`);
    return res !== null;
  }

  async function scheduleMeeting(data: {
    title: string;
    start_at: string;
    duration_minutes: number;
    location?: string;
    repeat?: string;
    occurrences?: number;
    attendees?: { email: string }[];
  }): Promise<boolean> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return false;
    const res = await api.createMeeting(u.organizationId, id, data);
    revalidatePath(`/contacts/${id}`);
    return res !== null;
  }

  async function removeMeeting(meetingId: string): Promise<boolean> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return false;
    const ok = await api.deleteMeeting(u.organizationId, meetingId);
    revalidatePath(`/contacts/${id}`);
    return ok;
  }

  async function addApplicant(
    dealId: string,
    data: {
      contact_id?: string;
      first_name?: string;
      last_name?: string;
      email?: string;
      phone?: string;
      role: string;
    },
  ): Promise<boolean> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return false;
    const res = await api.addApplicant(u.organizationId, dealId, data);
    revalidatePath(`/contacts/${id}`);
    return res !== null;
  }

  async function updateApplicant(
    dealId: string,
    applicantId: string,
    data: { role?: string; make_primary?: boolean },
  ): Promise<boolean> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return false;
    const res = await api.updateApplicant(u.organizationId, dealId, applicantId, data);
    revalidatePath(`/contacts/${id}`);
    return res !== null;
  }

  async function removeApplicant(dealId: string, applicantId: string): Promise<boolean> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return false;
    const ok = await api.removeApplicant(u.organizationId, dealId, applicantId);
    revalidatePath(`/contacts/${id}`);
    return ok;
  }

  async function addChecklistItem(
    dealId: string,
    data: { label: string; doc_type: string; required: boolean; applicant_contact_id?: string | null },
  ): Promise<boolean> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return false;
    const res = await api.addChecklistItem(u.organizationId, dealId, data);
    revalidatePath(`/contacts/${id}`);
    return res !== null;
  }

  async function seedChecklist(dealId: string, applicantContactId?: string): Promise<boolean> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return false;
    const res = await api.seedChecklist(u.organizationId, dealId, applicantContactId);
    revalidatePath(`/contacts/${id}`);
    return res !== null;
  }

  async function removeChecklistItem(dealId: string, itemId: string): Promise<boolean> {
    "use server";
    const u = await getCurrentUser();
    if (!u) return false;
    const ok = await api.deleteChecklistItem(u.organizationId, dealId, itemId);
    revalidatePath(`/contacts/${id}`);
    return ok;
  }

  return (
    <div className="flex max-w-7xl flex-col gap-6">
      <div>
        <Link
          href="/contacts"
          className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-xs"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Contacts
        </Link>
        <div className="mt-2 flex items-center gap-3">
          <Avatar className="h-12 w-12">
            <AvatarFallback className="bg-primary/10 text-primary font-semibold">
              {init}
            </AvatarFallback>
          </Avatar>
          <div className="flex flex-col gap-0.5">
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight">{name}</h1>
              {incomplete && <Badge variant="destructive">Incomplete</Badge>}
            </div>
            <p className="text-muted-foreground text-sm">
              {[contact.email, contact.phone].filter(Boolean).join(" · ") || "No contact details yet"}
              {contact.deals.length > 0 &&
                ` · ${contact.deals.length} deal${contact.deals.length > 1 ? "s" : ""}`}
            </p>
          </div>
        </div>
      </div>

      <Tabs defaultValue="overview" className="w-full">
        <TabsList variant="line" className="flex-wrap">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="documents">Documents</TabsTrigger>
          <TabsTrigger value="affordability">Affordability</TabsTrigger>
          <TabsTrigger value="comms">Communication</TabsTrigger>
          <TabsTrigger value="activity">
            Activity
            {contact.activities.length > 0 && (
              <Badge variant="secondary" className="ml-1.5">{contact.activities.length}</Badge>
            )}
          </TabsTrigger>
        </TabsList>

        {/* Overview: who they are + their deals + applicants */}
        <TabsContent value="overview" className="mt-4 flex flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Contact info</CardTitle>
            </CardHeader>
            <CardContent>
              <ContactInfo contact={contact} save={saveContact} />
            </CardContent>
          </Card>

          <DealsPanel
            deals={contact.deals}
            contactId={contact.id}
            create={createDeal}
            save={saveDealDetails}
            segments={segmentCatalog.segments}
            lenders={lenderNames}
            products={productNames}
          />

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Applicants</CardTitle>
            </CardHeader>
            <CardContent>
              <ApplicantsManager
                deals={applicantDeals}
                contacts={contactOpts}
                add={addApplicant}
                update={updateApplicant}
                remove={removeApplicant}
              />
            </CardContent>
          </Card>
        </TabsContent>

        {/* Documents: uploads + the client portal / checklist */}
        <TabsContent value="documents" className="mt-4 flex flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Documents</CardTitle>
            </CardHeader>
            <CardContent>
              <Documents documents={documents} uploadDoc={uploadDoc} confirmDoc={confirmDoc} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Client portal &amp; document checklist</CardTitle>
            </CardHeader>
            <CardContent>
              <ClientPortal
                portalUrl={portalUrl}
                deals={portalDeals}
                add={addChecklistItem}
                seed={seedChecklist}
                remove={removeChecklistItem}
              />
            </CardContent>
          </Card>
        </TabsContent>

        {/* Affordability */}
        <TabsContent value="affordability" className="mt-4 flex flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Affordability</CardTitle>
            </CardHeader>
            <CardContent>
              <ContactAffordability
                income={income.annual_income}
                source={income.source}
                household={household}
                runQualify={qualifyForContact}
              />
            </CardContent>
          </Card>
        </TabsContent>

        {/* Communication: email, sequences, meetings */}
        <TabsContent value="comms" className="mt-4 flex flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Email {contact.first_name}</CardTitle>
            </CardHeader>
            <CardContent>
              <SendEmail contactEmail={contact.email} templates={templates} send={sendEmail} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Sequences</CardTitle>
            </CardHeader>
            <CardContent>
              <Sequences sequences={sequences} enrollments={enrollments} enroll={enrollInSequence} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Meetings</CardTitle>
            </CardHeader>
            <CardContent>
              <Meetings
                meetings={meetings}
                feedUrl={calendarFeed.url}
                timezone={calendarFeed.timezone}
                schedule={scheduleMeeting}
                remove={removeMeeting}
              />
            </CardContent>
          </Card>
        </TabsContent>

        {/* Activity: log + timeline */}
        <TabsContent value="activity" className="mt-4 flex flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Log activity</CardTitle>
            </CardHeader>
            <CardContent>
              <AddActivity addNote={addNote} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Timeline</CardTitle>
            </CardHeader>
            <CardContent>
              {contact.activities.length === 0 ? (
                <p className="text-muted-foreground text-sm">No activity yet. Log the first one above.</p>
              ) : (
                <ol className="border-border flex flex-col gap-5 border-l pl-5">
                  {contact.activities.map((a) => (
                    <li key={a.id} className="relative">
                      <span className="bg-primary ring-background absolute -left-[26px] top-1 h-2.5 w-2.5 rounded-full ring-4" />
                      <div className="flex items-center gap-2">
                        <Badge variant="outline">{activityTypeLabel(a.type)}</Badge>
                        <span className="text-muted-foreground text-xs">{when(a.created_at)}</span>
                      </div>
                      <p className="mt-1.5 text-sm whitespace-pre-wrap">{a.body}</p>
                    </li>
                  ))}
                </ol>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
