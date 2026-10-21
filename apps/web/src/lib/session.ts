import "server-only";
import { cookies } from "next/headers";
import { api, SESSION_COOKIE } from "@/lib/api";

// Roles mirror the backend (apps/api).
export type Role = "OWNER" | "ADMIN" | "AGENT";

export type SessionUser = {
  id: string;
  email: string;
  name: string | null;
  role: Role;
  organizationId: string;
  isPlatformAdmin: boolean;
};

/** The signed-in user, or null. Validates the JWT cookie against the API. */
export async function getCurrentUser(): Promise<SessionUser | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const me = await api.me(token);
  if (!me) return null;

  return {
    id: me.id,
    email: me.email,
    name: me.name,
    role: me.role as Role,
    organizationId: me.organization_id,
    isPlatformAdmin: me.is_platform_admin,
  };
}

const RANK: Record<Role, number> = { AGENT: 1, ADMIN: 2, OWNER: 3 };

/** Returns the user if signed in and at/above the required role, else null. */
export async function requireRole(min: Role): Promise<SessionUser | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  return RANK[user.role] >= RANK[min] ? user : null;
}
