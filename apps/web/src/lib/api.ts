import "server-only";
import { API_URL } from "@/lib/config";

/**
 * Thin typed client for the FastAPI backend (apps/api).
 * Resilient: returns a fallback on any failure (API down, not yet set up) so the
 * frontend still renders during development. Never throws to the page.
 */
async function apiGet<T>(path: string, fallback: T): Promise<T> {
  try {
    const res = await fetch(`${API_URL}${path}`, {
      headers: { accept: "application/json" },
      cache: "no-store",
    });
    if (!res.ok) return fallback;
    return (await res.json()) as T;
  } catch {
    return fallback;
  }
}

async function apiPost<T>(path: string, body: unknown): Promise<T | null> {
  try {
    const res = await fetch(`${API_URL}${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

// --- Types mirror the FastAPI Pydantic schemas (apps/api/app/schemas). ---

export type Tenant = {
  id: string;
  name: string;
  slug: string;
  custom_domain: string | null;
};

export type DashboardStats = {
  leads: number;
  contacts: number;
  open_deals: number;
  open_tasks: number;
};

export const api = {
  getTenantByKey: (key: string) =>
    apiGet<Tenant | null>(`/v1/tenants/by-key/${encodeURIComponent(key)}`, null),

  getDashboardStats: (orgId: string) =>
    apiGet<DashboardStats>(`/v1/orgs/${orgId}/dashboard`, {
      leads: 0,
      contacts: 0,
      open_deals: 0,
      open_tasks: 0,
    }),

  createLead: (
    orgId: string,
    lead: { name: string; email?: string; phone?: string; message?: string },
  ) => apiPost<{ id: string }>(`/v1/orgs/${orgId}/leads`, { ...lead, source: "website" }),
};
