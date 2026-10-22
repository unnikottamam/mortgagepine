import type { SiteBlock } from "@/lib/api";

// Render a broker's / agent's reorderable content blocks (read-only, public).
// `data` is loosely typed (JSON); helpers coerce the kind-specific fields.
const str = (v: unknown): string => (typeof v === "string" ? v : "");
const list = (v: unknown): Record<string, unknown>[] =>
  Array.isArray(v) ? (v as Record<string, unknown>[]) : [];

export default function PublicBlocks({ blocks }: { blocks: SiteBlock[] }) {
  if (!blocks.length) return null;
  return (
    <div className="flex flex-col gap-14">
      {blocks.map((b) => (
        <section key={b.id}>{renderBlock(b)}</section>
      ))}
    </div>
  );
}

// Section header with an optional uppercase "eyebrow" above the heading.
function SectionHead({ eyebrow, heading, center }: { eyebrow?: string; heading?: string; center?: boolean }) {
  if (!heading && !eyebrow) return null;
  return (
    <div className={`flex flex-col gap-1.5 ${center ? "items-center text-center" : ""}`}>
      {eyebrow && (
        <span className="text-primary text-xs font-semibold tracking-[0.14em] uppercase">{eyebrow}</span>
      )}
      {heading && <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">{heading}</h2>}
    </div>
  );
}

const cardCls =
  "bg-card rounded-xl border p-5 shadow-sm transition-shadow hover:shadow-md";

function renderBlock(b: SiteBlock) {
  const d = b.data;
  const eyebrow = str(d.eyebrow);

  switch (b.kind) {
    case "hero":
      return (
        <div className="from-primary/10 via-primary/5 relative overflow-hidden rounded-3xl border bg-gradient-to-br to-transparent p-8 sm:p-12">
          {eyebrow && <span className="text-primary text-xs font-semibold tracking-[0.14em] uppercase">{eyebrow}</span>}
          <h2 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">{str(d.heading)}</h2>
          {str(d.subheading) && (
            <p className="text-muted-foreground mt-3 max-w-xl text-lg">{str(d.subheading)}</p>
          )}
          {str(d.cta_label) && (
            <span className="bg-primary text-primary-foreground mt-5 inline-block rounded-lg px-5 py-2.5 text-sm font-medium">
              {str(d.cta_label)}
            </span>
          )}
        </div>
      );

    case "about":
      return (
        <div className="flex flex-col gap-3">
          <SectionHead eyebrow={eyebrow} heading={str(d.heading)} />
          {str(d.body) && (
            <p className="text-muted-foreground max-w-2xl text-lg leading-relaxed whitespace-pre-wrap">
              {str(d.body)}
            </p>
          )}
        </div>
      );

    case "services":
      return (
        <div className="flex flex-col gap-6">
          <SectionHead eyebrow={eyebrow} heading={str(d.heading)} center />
          <div className="grid gap-4 sm:grid-cols-3">
            {list(d.items).map((it, i) => (
              <div key={i} className={`flex flex-col gap-2 ${cardCls}`}>
                <div className="bg-primary/10 text-primary flex h-9 w-9 items-center justify-center rounded-lg text-sm font-bold">
                  {str(it.title).slice(0, 1) || "•"}
                </div>
                <p className="font-semibold">{str(it.title)}</p>
                <p className="text-muted-foreground text-sm leading-relaxed">{str(it.body)}</p>
              </div>
            ))}
          </div>
        </div>
      );

    case "stats":
      return (
        <div className="flex flex-col gap-6">
          <SectionHead eyebrow={eyebrow} heading={str(d.heading)} center />
          <div className="bg-primary/5 grid gap-6 rounded-2xl border p-8 sm:grid-cols-3">
            {list(d.items).map((it, i) => (
              <div key={i} className="flex flex-col items-center gap-1 text-center">
                <span className="text-primary text-3xl font-bold tracking-tight sm:text-4xl">{str(it.value)}</span>
                <span className="text-muted-foreground text-sm">{str(it.label)}</span>
              </div>
            ))}
          </div>
        </div>
      );

    case "steps":
      return (
        <div className="flex flex-col gap-6">
          <SectionHead eyebrow={eyebrow} heading={str(d.heading)} center />
          <div className="grid gap-4 sm:grid-cols-3">
            {list(d.items).map((it, i) => (
              <div key={i} className={`flex flex-col gap-2 ${cardCls}`}>
                <div className="bg-primary text-primary-foreground flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold">
                  {i + 1}
                </div>
                <p className="font-semibold">{str(it.title)}</p>
                <p className="text-muted-foreground text-sm leading-relaxed">{str(it.body)}</p>
              </div>
            ))}
          </div>
        </div>
      );

    case "testimonials":
      return (
        <div className="flex flex-col gap-6">
          <SectionHead eyebrow={eyebrow} heading={str(d.heading)} center />
          <div className="grid gap-4 sm:grid-cols-2">
            {list(d.items).map((it, i) => (
              <figure key={i} className={`flex flex-col gap-3 ${cardCls}`}>
                <blockquote className="text-lg leading-relaxed">&ldquo;{str(it.quote)}&rdquo;</blockquote>
                <figcaption className="flex items-center gap-2.5">
                  <span className="bg-primary/10 text-primary flex h-9 w-9 items-center justify-center rounded-full text-sm font-semibold">
                    {str(it.author).slice(0, 1) || "—"}
                  </span>
                  <span className="text-muted-foreground text-sm font-medium">{str(it.author)}</span>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      );

    case "faq":
      return (
        <div className="flex flex-col gap-5">
          <SectionHead eyebrow={eyebrow} heading={str(d.heading)} />
          <div className="divide-y rounded-xl border">
            {list(d.items).map((it, i) => (
              <div key={i} className="flex flex-col gap-1 p-4">
                <p className="font-medium">{str(it.q)}</p>
                <p className="text-muted-foreground text-sm leading-relaxed">{str(it.a)}</p>
              </div>
            ))}
          </div>
        </div>
      );

    case "logos":
      return (
        <div className="flex flex-col gap-5">
          <SectionHead eyebrow={eyebrow} heading={str(d.heading)} center />
          <div className="flex flex-wrap items-center justify-center gap-3">
            {list(d.items).map((it, i) => (
              <span key={i} className="bg-muted text-muted-foreground rounded-lg px-4 py-2 text-sm font-semibold">
                {str(it.name)}
              </span>
            ))}
          </div>
        </div>
      );

    case "contact":
      return (
        <div className="bg-card flex flex-col items-start gap-3 rounded-2xl border p-8">
          <SectionHead eyebrow={eyebrow} heading={str(d.heading)} />
          {str(d.body) && <p className="text-muted-foreground">{str(d.body)}</p>}
          <div className="text-sm font-medium">
            {str(d.email) && <a href={`mailto:${str(d.email)}`} className="text-primary mr-4 hover:underline">{str(d.email)}</a>}
            {str(d.phone) && <a href={`tel:${str(d.phone)}`} className="text-primary hover:underline">{str(d.phone)}</a>}
          </div>
        </div>
      );

    case "cta":
      return (
        <div className="bg-primary text-primary-foreground flex flex-col items-start gap-3 rounded-2xl p-8 sm:p-10">
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">{str(d.heading)}</h2>
          {str(d.body) && <p className="max-w-xl opacity-90">{str(d.body)}</p>}
          {str(d.button_label) && (
            <span className="bg-background text-foreground mt-2 rounded-lg px-5 py-2.5 text-sm font-medium shadow-sm">
              {str(d.button_label)}
            </span>
          )}
        </div>
      );

    default:
      return null;
  }
}
