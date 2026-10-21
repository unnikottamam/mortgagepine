import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import type { Metadata } from "next";
import { TreePine, AlertCircle } from "lucide-react";
import { api, SESSION_COOKIE } from "@/lib/api";
import { IS_PROD } from "@/lib/config";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function AcceptInvitePage({ searchParams }: PageProps<"/app/accept-invite">) {
  const sp = await searchParams;
  const token = typeof sp?.token === "string" ? sp.token : "";
  const hasError = sp?.error !== undefined;

  async function accept(formData: FormData) {
    "use server";
    const tok = String(formData.get("token") ?? "");
    const password = String(formData.get("password") ?? "");
    const confirm = String(formData.get("confirm") ?? "");
    if (!tok || password.length < 8 || password !== confirm) {
      redirect(`/accept-invite?token=${encodeURIComponent(tok)}&error=1`);
    }
    const res = await api.acceptInvite(tok, password);
    if (!res) redirect(`/accept-invite?token=${encodeURIComponent(tok)}&error=1`);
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
    <main className="flex flex-1 items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center justify-center gap-2">
          <div className="bg-primary text-primary-foreground flex h-9 w-9 items-center justify-center rounded-lg">
            <TreePine className="h-5 w-5" />
          </div>
          <span className="text-lg font-semibold">MortgagePine</span>
        </div>
        <Card>
          <CardHeader className="text-center">
            <CardTitle className="text-xl">Set your password</CardTitle>
            <CardDescription>Welcome aboard — choose a password to finish setting up.</CardDescription>
          </CardHeader>
          <CardContent>
            {!token ? (
              <div role="alert" className="bg-destructive/10 text-destructive flex items-center gap-2 rounded-md px-3 py-2 text-sm">
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                This invite link is missing or invalid.
              </div>
            ) : (
              <>
                {hasError && (
                  <div role="alert" className="bg-destructive/10 text-destructive mb-4 flex items-center gap-2 rounded-md px-3 py-2 text-sm">
                    <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    Link expired, or passwords don&apos;t match (min 8 characters).
                  </div>
                )}
                <form action={accept} className="flex flex-col gap-4">
                  <input type="hidden" name="token" value={token} />
                  <div className="flex flex-col gap-2">
                    <Label htmlFor="password">Password</Label>
                    <Input id="password" name="password" type="password" required minLength={8} placeholder="••••••••" />
                  </div>
                  <div className="flex flex-col gap-2">
                    <Label htmlFor="confirm">Confirm password</Label>
                    <Input id="confirm" name="confirm" type="password" required minLength={8} placeholder="••••••••" />
                  </div>
                  <Button type="submit" className="w-full">Set password &amp; sign in</Button>
                </form>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
