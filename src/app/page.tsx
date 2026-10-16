import { APP_HOST } from "@/lib/config";

// Platform marketing site (served on the root domain).
export default function Home() {
  return (
    <main className="mx-auto flex max-w-3xl flex-1 flex-col justify-center gap-8 px-4 py-16">
      <div>
        <p className="text-sm font-medium tracking-wide text-blue-600">
          MortgageGeneral
        </p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight sm:text-5xl">
          Everything a mortgage broker needs, in one place.
        </h1>
        <p className="mt-4 text-lg text-gray-600 dark:text-gray-300">
          Capture leads, run your own branded website, and manage every client
          from first inquiry to funded loan — on free tiers to start.
        </p>
      </div>

      <ul className="grid gap-3 sm:grid-cols-2">
        {[
          ["Lead capture", "Forms, landing pages, and instant follow-up."],
          ["Your own website", "A branded site per broker, custom domain ready."],
          ["Client pipeline", "Track every deal through the mortgage lifecycle."],
          ["Automations", "Email follow-up, tasks, and reminders."],
        ].map(([title, body]) => (
          <li
            key={title}
            className="rounded-xl border border-gray-200 p-4 dark:border-gray-800"
          >
            <p className="font-semibold">{title}</p>
            <p className="text-sm text-gray-600 dark:text-gray-400">{body}</p>
          </li>
        ))}
      </ul>

      <div className="flex gap-3">
        <a
          href={`http://${APP_HOST}`}
          className="rounded-lg bg-blue-600 px-5 py-2.5 font-medium text-white hover:bg-blue-700"
        >
          Open the app
        </a>
        <span className="self-center text-sm text-gray-500">
          Phase 0 skeleton — see PLAN.md for the roadmap.
        </span>
      </div>
    </main>
  );
}
