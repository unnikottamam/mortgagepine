import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { api, SESSION_COOKIE } from "@/lib/api";
import { IS_PROD } from "@/lib/config";
import { getCurrentUser } from "@/lib/session";
import PlatformConsole from "./PlatformConsole";

export const dynamic = "force-dynamic";

export default async function PlatformPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  // Platform operators only — a brokerage owner/admin can't reach this.
  if (!user.isPlatformAdmin) redirect("/");

  const orgs = await api.getPlatformOrgs();

  async function createOrg(data: {
    name: string;
    owner_email?: string;
    owner_name?: string;
  }): Promise<{ invite_link: string | null } | null> {
    "use server";
    const u = await getCurrentUser();
    if (!u?.isPlatformAdmin) return null;
    const res = await api.createPlatformOrg(data);
    if (!res) return null;
    revalidatePath("/platform");
    return { invite_link: res.owner_invite_link };
  }

  async function impersonate(orgId: string): Promise<boolean> {
    "use server";
    const u = await getCurrentUser();
    if (!u?.isPlatformAdmin) return false;
    const res = await api.impersonateOrg(orgId);
    if (!res) return false;
    // Swap the session into the target brokerage (as one of its admins).
    (await cookies()).set(SESSION_COOKIE, res.access_token, {
      httpOnly: true,
      sameSite: "lax",
      secure: IS_PROD,
      path: "/",
      maxAge: 60 * 60 * 12,
    });
    redirect("/");
  }

  return (
    <div className="flex max-w-6xl flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Platform</h1>
        <p className="text-muted-foreground text-sm">
          MortgagePine operator console — every brokerage on the platform. Entering a brokerage is
          recorded in that brokerage&apos;s audit log.
        </p>
      </div>
      <PlatformConsole orgs={orgs} createOrg={createOrg} impersonate={impersonate} />
    </div>
  );
}
