import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE } from "@/lib/api";
import { API_URL } from "@/lib/config";
import { getCurrentUser } from "@/lib/session";

// Download proxy for client documents. Keeps the API bearer token server-side:
// the browser hits this same-origin route (cookie attached), and we either
// redirect to a short-lived signed URL (R2) or stream the decrypted bytes.
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const user = await getCurrentUser();
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!user || !token) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  const res = await fetch(
    `${API_URL}/v1/orgs/${user.organizationId}/documents/${id}/download`,
    { headers: { authorization: `Bearer ${token}` }, redirect: "manual", cache: "no-store" },
  );

  // R2-backed: the API redirects to a signed URL — send the browser there.
  if (res.status >= 300 && res.status < 400) {
    const location = res.headers.get("location");
    if (location) return NextResponse.redirect(location);
  }
  if (!res.ok || !res.body) {
    return new NextResponse("Not found", { status: res.status === 404 ? 404 : 502 });
  }

  // Local/encrypted backend: stream the bytes straight through.
  return new NextResponse(res.body, {
    status: 200,
    headers: {
      "content-type": res.headers.get("content-type") ?? "application/octet-stream",
      "content-disposition": res.headers.get("content-disposition") ?? `attachment; filename="${id}"`,
    },
  });
}
