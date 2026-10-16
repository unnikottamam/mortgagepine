import "server-only";

// Roles mirror the backend (apps/api). Kept local now that the web app is a
// pure frontend (no Prisma).
export type Role = "OWNER" | "ADMIN" | "AGENT";

/**
 * Session & role-based access — PLACEHOLDER for Phase 0.
 *
 * Phase 1 wires real auth (Auth.js / NextAuth) here. Until then, in development
 * we return a demo session so the dashboard and role gates are exercisable.
 * In production this throws, so nothing ships silently unauthenticated.
 */
export type SessionUser = {
  id: string;
  email: string;
  name: string | null;
  role: Role;
  organizationId: string;
};

export async function getCurrentUser(): Promise<SessionUser | null> {
  if (process.env.NODE_ENV === "production") {
    // TODO(Phase 1): read the real session from Auth.js and return the user.
    return null;
  }
  // Dev stand-in. Matches the seeded demo owner (see prisma/seed.ts).
  return {
    id: "dev-user",
    email: "owner@acme.test",
    name: "Demo Owner",
    role: "OWNER",
    organizationId: "dev-org",
  };
}

const RANK: Record<Role, number> = { AGENT: 1, ADMIN: 2, OWNER: 3 };

/** Returns the user if signed in and at/above the required role, else null. */
export async function requireRole(min: Role): Promise<SessionUser | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  return RANK[user.role] >= RANK[min] ? user : null;
}
