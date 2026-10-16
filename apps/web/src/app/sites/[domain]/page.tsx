import { notFound } from "next/navigation";
import type { QualificationInput, QualificationResult } from "@/lib/api";
import { api } from "@/lib/api";
import { getTenantByKey } from "@/lib/tenant";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import PublicEstimator from "./PublicEstimator";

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

  async function captureEstimatorLead(lead: {
    name: string;
    email?: string;
    phone?: string;
    message?: string;
  }): Promise<boolean> {
    "use server";
    const res = await api.createLead(orgId, { ...lead, source: "estimator" });
    return res !== null;
  }

  async function createLead(formData: FormData) {
    "use server";
    const name = String(formData.get("name") ?? "").trim();
    const email = String(formData.get("email") ?? "").trim();
    const phone = String(formData.get("phone") ?? "").trim();
    const message = String(formData.get("message") ?? "").trim();
    if (!name || (!email && !phone)) return;
    await api.createLead(orgId, {
      name,
      email: email || undefined,
      phone: phone || undefined,
      message: message || undefined,
      source: "website",
    });
  }

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-8 px-4 py-16">
      <header className="flex flex-col gap-3">
        <span className="bg-primary/10 text-primary w-fit rounded-full px-3 py-1 text-xs font-semibold">
          {tenant.name}
        </span>
        <h1 className="text-4xl font-bold tracking-tight">Your mortgage, handled with care.</h1>
        <p className="text-muted-foreground text-lg">
          See what you can afford in seconds, then get a personalized quote from {tenant.name}.
        </p>
      </header>

      <PublicEstimator
        orgName={tenant.name}
        estimate={estimate}
        capture={captureEstimatorLead}
      />

      <Card>
        <CardHeader>
          <CardTitle>Prefer to just talk?</CardTitle>
        </CardHeader>
        <CardContent>
          <form action={createLead} className="flex flex-col gap-3">
            <Input name="name" required placeholder="Your name" />
            <Input name="email" type="email" placeholder="Email" />
            <Input name="phone" placeholder="Phone" />
            <Textarea name="message" rows={3} placeholder="What are you looking for?" />
            <Button type="submit" size="lg">
              Request a call back
            </Button>
          </form>
        </CardContent>
      </Card>

      <footer className="text-muted-foreground text-center text-xs">
        Powered by Lendbridge · {tenant.slug}
      </footer>
    </main>
  );
}
