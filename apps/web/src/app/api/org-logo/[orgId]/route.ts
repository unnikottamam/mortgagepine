import { NextRequest, NextResponse } from "next/server";
import { API_URL } from "@/lib/config";

// Public, same-origin proxy for a broker's site logo so the browser never needs
// to know the API origin. Streams the image from the API's public logo endpoint.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ orgId: string }> }) {
  const { orgId } = await params;
  const res = await fetch(`${API_URL}/v1/orgs/${orgId}/site/logo`, { cache: "no-store" });
  if (!res.ok || !res.body) return new NextResponse("Not found", { status: 404 });
  return new NextResponse(res.body, {
    status: 200,
    headers: {
      "content-type": res.headers.get("content-type") ?? "image/png",
      "cache-control": "public, max-age=300",
    },
  });
}
