// Central runtime config. ROOT_DOMAIN drives multi-tenant hostname routing.
// Dev default: "localhost:3000" (use acme.localhost:3000 to test a tenant site).
// Prod: "mortgagepine.com" (app lives at app.mortgagepine.com; tenants at <slug>.mortgagepine.com).

export const ROOT_DOMAIN =
  process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? "localhost:3000";

// Hostname of the agent/admin application (the dashboard).
export const APP_HOST = `app.${ROOT_DOMAIN}`;

// Base URL of the FastAPI backend (apps/api). Server-side only.
export const API_URL = process.env.API_URL ?? "http://localhost:8000";

export const APP_ENV = process.env.APP_ENV ?? "development";
export const IS_PROD = process.env.NODE_ENV === "production";

/** Public URL of a brokerage's tenant site: <slug>.<root> (custom domains differ). */
export function publicSiteUrl(slug: string): string {
  return `${IS_PROD ? "https" : "http"}://${slug}.${ROOT_DOMAIN}`;
}
