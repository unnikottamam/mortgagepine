import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { api, SESSION_COOKIE } from "@/lib/api";
import { getCurrentUser } from "@/lib/session";
import { IS_PROD } from "@/lib/config";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TreePine, AlertCircle } from "lucide-react";
import type { Metadata } from "next";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function LoginPage({ searchParams }: PageProps<"/app/login">) {
  if (await getCurrentUser()) redirect("/");
  const sp = await searchParams;
  const hasError = sp?.error !== undefined;

  async function login(formData: FormData) {
    "use server";
    const email = String(formData.get("email") ?? "").trim();
    const password = String(formData.get("password") ?? "");
    const res = await api.login(email, password);
    if (!res) redirect("/login?error=1");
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
            <CardTitle className="text-xl">Sign in</CardTitle>
            <CardDescription>Access your agent workspace</CardDescription>
          </CardHeader>
          <CardContent>
            <div aria-live="polite">
              {hasError && (
                <div
                  role="alert"
                  className="bg-destructive/10 text-destructive mb-4 flex items-center gap-2 rounded-md px-3 py-2 text-sm"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  Invalid email or password.
                </div>
              )}
            </div>
            <form action={login} className="flex flex-col gap-4">
              <div className="flex flex-col gap-2">
                <Label htmlFor="email">Email</Label>
                <Input id="email" name="email" type="email" required placeholder="you@brokerage.com" />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="password">Password</Label>
                <Input id="password" name="password" type="password" required placeholder="••••••••" />
              </div>
              <Button type="submit" className="w-full">
                Sign in
              </Button>
            </form>
            <p className="text-muted-foreground mt-4 text-center text-xs">
              Demo: owner@acme.test / password123
            </p>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
