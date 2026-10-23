import Link from "next/link";
import type { SitePageRow } from "@/lib/api";

// Links across a site's published pages. `base` is "" for the brokerage or
// "/team/<agent>" for an agent. `childSegment` is inserted before the slug:
// "/p" for a brokerage (→ /p/<slug>), "" for an agent (→ /team/<agent>/<slug>).
export default function SiteNav({
  pages, base, activeSlug, childSegment = "/p",
}: {
  pages: SitePageRow[];
  base: string;
  activeSlug: string;
  childSegment?: string;
}) {
  const others = pages.filter((p) => p.slug !== "home");
  if (!others.length) return null;
  const href = (slug: string) => (slug === "home" ? base || "/" : `${base}${childSegment}/${slug}`);
  return (
    <nav className="flex flex-wrap gap-x-5 gap-y-1 border-b pb-3 text-sm">
      <Link href={base || "/"} className={activeSlug === "home" ? "text-foreground font-medium" : "text-muted-foreground hover:text-foreground"}>
        Home
      </Link>
      {others.map((p) => (
        <Link
          key={p.id}
          href={href(p.slug)}
          className={p.slug === activeSlug ? "text-foreground font-medium" : "text-muted-foreground hover:text-foreground"}
        >
          {p.title || p.slug}
        </Link>
      ))}
    </nav>
  );
}
