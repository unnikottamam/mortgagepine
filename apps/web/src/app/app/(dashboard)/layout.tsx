import Link from "next/link";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { getCurrentUser } from "@/lib/session";
import { SESSION_COOKIE } from "@/lib/api";

async function logout() {
  "use server";
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}

export default async function DashboardLayout({ children }: LayoutProps<"/app">) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return (
    <div className="flex min-h-full flex-1">
      <aside className="hidden w-56 shrink-0 border-r border-gray-200 p-4 sm:block dark:border-gray-800">
        <p className="mb-6 font-bold text-blue-600">MortgageGeneral</p>
        <nav className="flex flex-col gap-1 text-sm">
          {[
            ["Dashboard", "/"],
            ["Leads", "/leads"],
            ["Contacts", "/contacts"],
            ["Pipeline", "/pipeline"],
            ["Tasks", "/tasks"],
          ].map(([label, href]) => (
            <Link
              key={label}
              href={href}
              className="rounded-md px-3 py-2 hover:bg-gray-100 dark:hover:bg-gray-800"
            >
              {label}
            </Link>
          ))}
        </nav>
      </aside>
      <div className="flex flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-gray-200 px-6 py-3 dark:border-gray-800">
          <span className="text-sm text-gray-500">Agent workspace</span>
          <div className="flex items-center gap-3 text-sm">
            <span>
              {user.name ?? user.email}{" "}
              <span className="rounded bg-gray-100 px-1.5 py-0.5 text-xs text-gray-600 dark:bg-gray-800 dark:text-gray-300">
                {user.role}
              </span>
            </span>
            <form action={logout}>
              <button className="rounded-md border border-gray-300 px-2.5 py-1 text-xs hover:bg-gray-100 dark:border-gray-700 dark:hover:bg-gray-800">
                Sign out
              </button>
            </form>
          </div>
        </header>
        <main className="flex-1 p-6">{children}</main>
      </div>
    </div>
  );
}
