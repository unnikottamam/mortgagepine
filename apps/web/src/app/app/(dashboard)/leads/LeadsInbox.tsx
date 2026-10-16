"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Lead } from "@/lib/api";

const STATUSES = ["NEW", "CONTACTED", "QUALIFIED", "CONVERTED", "LOST"];

const STATUS_STYLE: Record<string, string> = {
  NEW: "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300",
  CONTACTED: "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
  QUALIFIED: "bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300",
  CONVERTED: "bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300",
  LOST: "bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400",
};

function when(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export default function LeadsInbox({
  leads,
  setStatus,
  convert,
}: {
  leads: Lead[];
  setStatus: (leadId: string, status: string) => Promise<boolean>;
  convert: (leadId: string) => Promise<boolean>;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [busyId, setBusyId] = useState<string | null>(null);

  function act(id: string, fn: () => Promise<boolean>) {
    setBusyId(id);
    start(async () => {
      await fn();
      setBusyId(null);
      router.refresh();
    });
  }

  if (leads.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-gray-300 p-10 text-center text-sm text-gray-400 dark:border-gray-700">
        No leads here yet. New website inquiries land in this inbox.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-gray-200 dark:border-gray-800">
      <table className="w-full text-sm">
        <thead className="border-b border-gray-200 text-left text-xs text-gray-500 dark:border-gray-800">
          <tr>
            <th className="px-4 py-2 font-medium">Name</th>
            <th className="px-4 py-2 font-medium">Contact</th>
            <th className="px-4 py-2 font-medium">Source</th>
            <th className="px-4 py-2 font-medium">Received</th>
            <th className="px-4 py-2 font-medium">Status</th>
            <th className="px-4 py-2 font-medium"></th>
          </tr>
        </thead>
        <tbody>
          {leads.map((lead) => {
            const busy = pending && busyId === lead.id;
            return (
              <tr
                key={lead.id}
                className={`border-b border-gray-100 last:border-0 dark:border-gray-800/60 ${
                  busy ? "opacity-50" : ""
                }`}
              >
                <td className="px-4 py-3">
                  <div className="font-medium">{lead.name ?? "—"}</div>
                  {lead.message && (
                    <div className="max-w-xs truncate text-xs text-gray-400" title={lead.message}>
                      {lead.message}
                    </div>
                  )}
                </td>
                <td className="px-4 py-3 text-gray-600 dark:text-gray-300">
                  {lead.email && <div>{lead.email}</div>}
                  {lead.phone && <div className="text-xs text-gray-400">{lead.phone}</div>}
                  {!lead.email && !lead.phone && "—"}
                </td>
                <td className="px-4 py-3 text-gray-500">{lead.source ?? "—"}</td>
                <td className="px-4 py-3 text-gray-500">{when(lead.created_at)}</td>
                <td className="px-4 py-3">
                  <select
                    value={lead.status}
                    disabled={busy}
                    onChange={(e) => act(lead.id, () => setStatus(lead.id, e.target.value))}
                    className={`rounded-full border-0 px-2 py-1 text-xs font-medium ${
                      STATUS_STYLE[lead.status] ?? ""
                    }`}
                  >
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="px-4 py-3 text-right">
                  {lead.contact_id ? (
                    <span className="text-xs text-green-600">✓ Contact</span>
                  ) : (
                    <button
                      disabled={busy}
                      onClick={() => act(lead.id, () => convert(lead.id))}
                      className="rounded-md border border-gray-300 px-2.5 py-1 text-xs hover:bg-gray-100 disabled:opacity-50 dark:border-gray-700 dark:hover:bg-gray-800"
                    >
                      Convert
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
