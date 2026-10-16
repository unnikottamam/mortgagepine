// Central runtime config. ROOT_DOMAIN drives multi-tenant hostname routing.
// Dev default: "localhost:3000" (use acme.localhost:3000 to test a tenant site).
// Prod: "mgeneral.app" (app lives at app.mgeneral.app; tenants at <slug>.mgeneral.app).

export const ROOT_DOMAIN =
  process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? "localhost:3000";

// Hostname of the agent/admin application (the dashboard).
export const APP_HOST = `app.${ROOT_DOMAIN}`;

// Base URL of the FastAPI backend (apps/api). Server-side only.
export const API_URL = process.env.API_URL ?? "http://localhost:8000";

export const APP_ENV = process.env.APP_ENV ?? "development";
export const IS_PROD = process.env.NODE_ENV === "production";
