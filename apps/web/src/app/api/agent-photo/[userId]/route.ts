import { NextRequest, NextResponse } from "next/server";
import { API_URL } from "@/lib/config";

// Public, same-origin proxy for an agent's headshot (used in their email
// signature previews/sends). Streams the image from the API's public endpoint.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ userId: string }> }) {
  const { userId } = await params;
  const res = await fetch(`${API_URL}/v1/users/${userId}/photo`, { cache: "no-store" });
  if (!res.ok || !res.body) return new NextResponse("Not found", { status: 404 });
  return new NextResponse(res.body, {
    status: 200,
    headers: {
      "content-type": res.headers.get("content-type") ?? "image/png",
      "cache-control": "public, max-age=300",
    },
  });
}
