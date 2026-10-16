import { NextRequest, NextResponse } from "next/server";
import { ROOT_DOMAIN } from "@/lib/config";

// Hostname-based multi-tenant routing (see PLAN.md §5.0). Pure string work only
// — no DB here (runs on the Edge); the tenant pages do the lookup.
//
//   app.<root>        -> /app/*          (agent dashboard)
//   <root> / www      -> /*              (platform marketing — unchanged)
//   <slug>.<root>     -> /sites/<slug>/*         (tenant site by subdomain)
//   <custom-domain>   -> /sites/<host>/*         (tenant site by custom domain)

export const config = {
  // Skip Next internals, API routes, and static files.
  matcher: ["/((?!api/|_next/|_static/|_vercel|favicon.ico|.*\\..*).*)"],
};

export function proxy(req: NextRequest) {
  const url = req.nextUrl;
  const host = (req.headers.get("host") ?? "").toLowerCase();
  const hostname = host.split(":")[0];
  const root = ROOT_DOMAIN.split(":")[0];

  const path = url.pathname;

  // Rewrite helper that preserves the query string (e.g. ?status=NEW).
  const rewriteTo = (dest: string) => {
    const url2 = new URL(dest, req.url);
    url2.search = url.search;
    return NextResponse.rewrite(url2);
  };

  // Agent application.
  if (hostname === `app.${root}`) {
    return rewriteTo(`/app${path}`);
  }

  // Platform marketing site (root / www) — serve as-is.
  if (hostname === root || hostname === `www.${root}`) {
    return NextResponse.next();
  }

  // Tenant public site: subdomain slug, or full custom-domain host.
  const tenantKey = hostname.endsWith(`.${root}`)
    ? hostname.slice(0, -1 * (root.length + 1))
    : hostname;

  if (!tenantKey || tenantKey === "www") return NextResponse.next();

  return rewriteTo(`/sites/${encodeURIComponent(tenantKey)}${path}`);
}
