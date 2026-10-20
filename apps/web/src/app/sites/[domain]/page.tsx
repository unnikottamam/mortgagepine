import { notFound } from "next/navigation";
import type { QualificationInput, QualificationResult } from "@/lib/api";
import { api } from "@/lib/api";
import { getTenantByKey } from "@/lib/tenant";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import PublicEstimator from "./PublicEstimator";
import ContactRequestForm from "./ContactRequestForm";
import BookingWidget from "./BookingWidget";

export const dynamic = "force-dynamic";

export default async function TenantSite({ params }: PageProps<"/sites/[domain]">) {
  const { domain } = await params;
  const tenant = await getTenantByKey(decodeURIComponent(domain));
  if (!tenant) notFound();
  const orgId = tenant.id;

  async function estimate(input: QualificationInput): Promise<QualificationResult | null> {
    "use server";
    return api.qualify(input);
  }

  type LeadInput = {
    name: string;
    email?: string;
    phone?: string;
    message?: string;
    co_name?: string;
    co_email?: string;
    co_phone?: string;
  };

  async function captureEstimatorLead(lead: LeadInput): Promise<boolean> {
    "use server";
    const res = await api.createLead(orgId, { ...lead, source: "estimator" });
    return res !== null;
  }

  async function requestCallback(lead: LeadInput): Promise<boolean> {
    "use server";
    if (!lead.name?.trim()) return false;
    const res = await api.createLead(orgId, { ...lead, source: "website" });
    return res !== null;
  }

  async function loadSlots() {
    "use server";
    return api.getBookingSlots(orgId, 10);
  }

  async function book(data: {
    name: string;
    email: string;
    phone?: string;
    start_at: string;
  }): Promise<boolean> {
    "use server";
    const res = await api.book(orgId, data);
    return res !== null;
  }

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-8 px-4 py-16">
      <header className="flex flex-col gap-3">
        <span className="bg-primary/10 text-primary w-fit rounded-full px-3 py-1 text-xs font-semibold">
          {tenant.name}
        </span>
        <h1 className="text-4xl font-bold tracking-tight">
          {tenant.site_headline || "Your mortgage, handled with care."}
        </h1>
        <p className="text-muted-foreground text-lg">
          {tenant.site_subheadline ||
            `See what you can afford in seconds, then get a personalized quote from ${tenant.name}.`}
        </p>
        {tenant.site_about && (
          <p className="text-muted-foreground whitespace-pre-wrap">{tenant.site_about}</p>
        )}
      </header>

      <PublicEstimator
        orgName={tenant.name}
        estimate={estimate}
        capture={captureEstimatorLead}
      />

      <BookingWidget orgName={tenant.name} loadSlots={loadSlots} book={book} />

      <Card>
        <CardHeader>
          <CardTitle>Prefer to just talk?</CardTitle>
        </CardHeader>
        <CardContent>
          <ContactRequestForm submit={requestCallback} ctaLabel={tenant.site_cta ?? undefined} />
        </CardContent>
      </Card>

      <footer className="text-muted-foreground text-center text-xs">
        Powered by MortgagePine · {tenant.slug}
      </footer>
    </main>
  );
}
