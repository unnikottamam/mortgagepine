import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { api, SESSION_COOKIE } from "@/lib/api";
import { getCurrentUser } from "@/lib/session";
import { IS_PROD } from "@/lib/config";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: PageProps<"/app/login">) {
  // Already signed in? Go to the dashboard.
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
    <main className="mx-auto flex max-w-sm flex-1 flex-col justify-center gap-6 px-4 py-16">
      <div>
        <p className="text-sm font-medium text-blue-600">MortgageGeneral</p>
        <h1 className="mt-1 text-2xl font-bold">Sign in</h1>
      </div>

      {hasError && (
        <p className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-800 dark:bg-red-950 dark:text-red-300">
          Invalid email or password.
        </p>
      )}

      <form action={login} className="flex flex-col gap-3">
        <input
          name="email"
          type="email"
          required
          placeholder="Email"
          className="rounded-lg border border-gray-300 px-3 py-2 dark:border-gray-700 dark:bg-gray-900"
        />
        <input
          name="password"
          type="password"
          required
          placeholder="Password"
          className="rounded-lg border border-gray-300 px-3 py-2 dark:border-gray-700 dark:bg-gray-900"
        />
        <button
          type="submit"
          className="rounded-lg bg-blue-600 px-4 py-2.5 font-medium text-white hover:bg-blue-700"
        >
          Sign in
        </button>
      </form>

      <p className="text-xs text-gray-400">
        Demo: owner@acme.test / password123 (seeded).
      </p>
    </main>
  );
}
