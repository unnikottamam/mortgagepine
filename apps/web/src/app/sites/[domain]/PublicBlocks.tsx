import type { SiteBlock } from "@/lib/api";
import { Card, CardContent } from "@/components/ui/card";

// Render the broker's reorderable content blocks (read-only, public site).
// `data` is loosely typed (JSON); helpers coerce the kind-specific fields.
const str = (v: unknown): string => (typeof v === "string" ? v : "");
const list = (v: unknown): Record<string, unknown>[] =>
  Array.isArray(v) ? (v as Record<string, unknown>[]) : [];

export default function PublicBlocks({ blocks }: { blocks: SiteBlock[] }) {
  if (!blocks.length) return null;
  return (
    <div className="flex flex-col gap-10">
      {blocks.map((b) => (
        <section key={b.id} className="flex flex-col gap-4">
          {renderBlock(b)}
        </section>
      ))}
    </div>
  );
}

function Heading({ children }: { children: string }) {
  if (!children) return null;
  return <h2 className="text-2xl font-bold tracking-tight">{children}</h2>;
}

function renderBlock(b: SiteBlock) {
  const d = b.data;
  switch (b.kind) {
    case "hero":
      return (
        <div className="border-primary/20 bg-primary/5 flex flex-col gap-2 rounded-2xl border p-6">
          <h2 className="text-3xl font-bold tracking-tight">{str(d.heading)}</h2>
          {str(d.subheading) && <p className="text-muted-foreground text-lg">{str(d.subheading)}</p>}
        </div>
      );
    case "about":
      return (
        <>
          <Heading>{str(d.heading)}</Heading>
          {str(d.body) && <p className="text-muted-foreground whitespace-pre-wrap">{str(d.body)}</p>}
        </>
      );
    case "services":
      return (
        <>
          <Heading>{str(d.heading)}</Heading>
          <div className="grid gap-4 sm:grid-cols-3">
            {list(d.items).map((it, i) => (
              <Card key={i}>
                <CardContent className="flex flex-col gap-1.5">
                  <p className="font-semibold">{str(it.title)}</p>
                  <p className="text-muted-foreground text-sm">{str(it.body)}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </>
      );
    case "testimonials":
      return (
        <>
          <Heading>{str(d.heading)}</Heading>
          <div className="grid gap-4 sm:grid-cols-2">
            {list(d.items).map((it, i) => (
              <Card key={i}>
                <CardContent className="flex flex-col gap-2">
                  <p className="italic">&ldquo;{str(it.quote)}&rdquo;</p>
                  <p className="text-muted-foreground text-sm">— {str(it.author)}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </>
      );
    case "faq":
      return (
        <>
          <Heading>{str(d.heading)}</Heading>
          <div className="flex flex-col gap-3">
            {list(d.items).map((it, i) => (
              <div key={i} className="flex flex-col gap-1 border-b pb-3 last:border-0">
                <p className="font-medium">{str(it.q)}</p>
                <p className="text-muted-foreground text-sm">{str(it.a)}</p>
              </div>
            ))}
          </div>
        </>
      );
    case "cta":
      return (
        <div className="bg-primary text-primary-foreground flex flex-col items-start gap-2 rounded-2xl p-6">
          <h2 className="text-2xl font-bold tracking-tight">{str(d.heading)}</h2>
          {str(d.body) && <p className="opacity-90">{str(d.body)}</p>}
          {str(d.button_label) && (
            <span className="bg-background text-foreground mt-2 rounded-lg px-4 py-2 text-sm font-medium">
              {str(d.button_label)}
            </span>
          )}
        </div>
      );
    default:
      return null;
  }
}
