import Link from "next/link";
import { getCurrentUser } from "@/lib/session";

export default async function AppLayout({ children }: LayoutProps<"/app">) {
  const user = await getCurrentUser();

  if (!user) {
    return (
      <main className="mx-auto flex max-w-md flex-1 flex-col justify-center gap-4 px-4 text-center">
        <h1 className="text-2xl font-bold">Sign in required</h1>
        <p className="text-gray-600 dark:text-gray-400">
          Authentication is wired in Phase 1 (Auth.js). In development a demo
          session is provided automatically.
        </p>
      </main>
    );
  }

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
          <span className="text-sm">
            {user.name ?? user.email}{" "}
            <span className="rounded bg-gray-100 px-1.5 py-0.5 text-xs text-gray-600 dark:bg-gray-800 dark:text-gray-300">
              {user.role}
            </span>
          </span>
        </header>
        <main className="flex-1 p-6">{children}</main>
      </div>
    </div>
  );
}
