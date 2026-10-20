import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { api } from "@/lib/api";
import { IS_PROD } from "@/lib/config";

const PORTAL_COOKIE = "mg_portal";
const SESSION_MAX_AGE = 4 * 60 * 60; // 4h, matches the API session lifetime

// Client clicks the emailed magic link -> exchange the code for a short-lived
// session, store it in an httpOnly cookie, and land them on their portal.
export async function GET(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const code = req.nextUrl.searchParams.get("code");
  const portalUrl = new URL(`/portal/${token}`, req.url);

  if (!code) {
    portalUrl.searchParams.set("expired", "1");
    return NextResponse.redirect(portalUrl);
  }

  const res = await api.verifyPortal(code);
  if (!res) {
    portalUrl.searchParams.set("expired", "1");
    return NextResponse.redirect(portalUrl);
  }

  (await cookies()).set(PORTAL_COOKIE, res.session_token, {
    httpOnly: true,
    sameSite: "lax",
    secure: IS_PROD,
    path: "/portal",
    maxAge: SESSION_MAX_AGE,
  });
  return NextResponse.redirect(portalUrl);
}
