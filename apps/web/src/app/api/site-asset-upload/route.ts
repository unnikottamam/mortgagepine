import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { api, SESSION_COOKIE } from "@/lib/api";
import { API_URL } from "@/lib/config";

// Same-origin upload used by the builder's image field. Reads the session
// cookie, resolves the caller's org, and forwards the file to the API.
export async function POST(req: NextRequest) {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  const me = await api.me(token);
  if (!me) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });

  const form = await req.formData();
  const res = await fetch(`${API_URL}/v1/orgs/${me.organization_id}/site/assets`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}` },
    body: form,
  });
  if (!res.ok) return NextResponse.json({ error: "upload failed" }, { status: res.status });
  return NextResponse.json(await res.json());
}
