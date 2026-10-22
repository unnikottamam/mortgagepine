import type { Config } from "@puckeditor/core";
import { ImageField } from "./ImageField";
import { Carousel } from "./Carousel";

// Custom Puck field: upload/pick an image, stored as a URL string.
const imageField = {
  type: "custom" as const,
  render: ({ value, onChange }: { value?: string; onChange: (v: string) => void }) => (
    <ImageField value={value} onChange={onChange} />
  ),
};

/**
 * Shared Puck config — the component library brokers and agents design with.
 * Plain React render fns (no client hooks) so the saved doc renders server-side
 * via <Render> and in the editor via <Puck>. Styling uses the app's Tailwind
 * tokens, so the per-site accent (--primary) themes every block.
 */

const eyebrow = { type: "text" as const };
const heading = { type: "text" as const };

function Eyebrow({ text }: { text?: string }) {
  if (!text) return null;
  return <span className="text-primary text-xs font-semibold tracking-[0.14em] uppercase">{text}</span>;
}

const card = "bg-card rounded-xl border p-5 shadow-sm transition-shadow hover:shadow-md";

type Item = Record<string, unknown>;
const items = (v: unknown): Item[] => (Array.isArray(v) ? (v as Item[]) : []);
const s = (v: unknown) => (typeof v === "string" ? v : "");

export const puckConfig: Config = {
  components: {
    Hero: {
      label: "Hero banner",
      fields: {
        eyebrow, heading,
        subheading: { type: "textarea" },
        buttonLabel: { type: "text" },
        backgroundImage: imageField,
      },
      defaultProps: { eyebrow: "", heading: "Your mortgage, handled with care.", subheading: "", buttonLabel: "", backgroundImage: "" },
      render: ({ eyebrow: e, heading: h, subheading, buttonLabel, backgroundImage }) => {
        const bg = s(backgroundImage);
        if (bg) {
          return (
            <div
              className="relative overflow-hidden rounded-3xl p-8 text-white sm:p-14"
              style={{
                backgroundImage: `linear-gradient(to bottom right, rgba(0,0,0,.55), rgba(0,0,0,.35)), url(${bg})`,
                backgroundSize: "cover", backgroundPosition: "center",
              }}
            >
              {e && <span className="text-xs font-semibold tracking-[0.14em] text-white/80 uppercase">{e}</span>}
              <h2 className="mt-2 text-3xl font-bold tracking-tight sm:text-5xl">{h}</h2>
              {subheading && <p className="mt-3 max-w-xl text-lg text-white/90">{subheading}</p>}
              {buttonLabel && <span className="bg-background text-foreground mt-5 inline-block rounded-lg px-5 py-2.5 text-sm font-medium shadow">{buttonLabel}</span>}
            </div>
          );
        }
        return (
          <div className="from-primary/10 via-primary/5 relative overflow-hidden rounded-3xl border bg-gradient-to-br to-transparent p-8 sm:p-12">
            <Eyebrow text={e} />
            <h2 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">{h}</h2>
            {subheading && <p className="text-muted-foreground mt-3 max-w-xl text-lg">{subheading}</p>}
            {buttonLabel && (
              <span className="bg-primary text-primary-foreground mt-5 inline-block rounded-lg px-5 py-2.5 text-sm font-medium">{buttonLabel}</span>
            )}
          </div>
        );
      },
    },

    Image: {
      label: "Image",
      fields: { image: imageField, alt: { type: "text" }, caption: { type: "text" } },
      defaultProps: { image: "", alt: "", caption: "" },
      render: ({ image, alt, caption }) =>
        s(image) ? (
          <figure className="flex flex-col gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={s(image)} alt={s(alt)} className="w-full rounded-2xl border object-cover" />
            {s(caption) && <figcaption className="text-muted-foreground text-center text-sm">{s(caption)}</figcaption>}
          </figure>
        ) : (
          <div className="text-muted-foreground rounded-2xl border border-dashed p-8 text-center text-sm">Add an image</div>
        ),
    },

    Carousel: {
      label: "Image carousel / slider",
      fields: {
        slides: {
          type: "array",
          arrayFields: { image: imageField, caption: { type: "text" } },
          defaultItemProps: { image: "", caption: "" },
        },
      },
      defaultProps: { slides: [] },
      render: ({ slides }) => (
        <Carousel slides={items(slides).map((sl) => ({ url: s(sl.image), caption: s(sl.caption) }))} />
      ),
    },

    Text: {
      label: "Text section",
      fields: { eyebrow, heading, body: { type: "textarea" } },
      defaultProps: { eyebrow: "", heading: "About", body: "" },
      render: ({ eyebrow: e, heading: h, body }) => (
        <div className="flex flex-col gap-3">
          <Eyebrow text={e} />
          {h && <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">{h}</h2>}
          {body && <p className="text-muted-foreground max-w-2xl text-lg leading-relaxed whitespace-pre-wrap">{body}</p>}
        </div>
      ),
    },

    Services: {
      label: "Services (cards)",
      fields: {
        eyebrow, heading,
        cards: {
          type: "array",
          arrayFields: { title: { type: "text" }, body: { type: "textarea" }, image: imageField },
          defaultItemProps: { title: "Service", body: "", image: "" },
        },
      },
      defaultProps: { eyebrow: "", heading: "How I can help", cards: [] },
      render: ({ eyebrow: e, heading: h, cards }) => (
        <div className="flex flex-col gap-6">
          <div className="flex flex-col items-center gap-1.5 text-center"><Eyebrow text={e} />{h && <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">{h}</h2>}</div>
          <div className="grid gap-4 sm:grid-cols-3">
            {items(cards).map((it, i) => (
              <div key={i} className={`flex flex-col gap-2 overflow-hidden ${card}`}>
                {s(it.image) ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={s(it.image)} alt="" className="-mx-5 -mt-5 mb-1 h-32 w-[calc(100%+2.5rem)] object-cover" />
                ) : (
                  <div className="bg-primary/10 text-primary flex h-9 w-9 items-center justify-center rounded-lg text-sm font-bold">{s(it.title).slice(0, 1) || "•"}</div>
                )}
                <p className="font-semibold">{s(it.title)}</p>
                <p className="text-muted-foreground text-sm leading-relaxed">{s(it.body)}</p>
              </div>
            ))}
          </div>
        </div>
      ),
    },

    Stats: {
      label: "Stats / numbers",
      fields: {
        eyebrow, heading,
        stats: {
          type: "array",
          arrayFields: { value: { type: "text" }, label: { type: "text" } },
          defaultItemProps: { value: "$0", label: "metric" },
        },
      },
      defaultProps: { eyebrow: "", heading: "By the numbers", stats: [] },
      render: ({ eyebrow: e, heading: h, stats }) => (
        <div className="flex flex-col gap-6">
          <div className="flex flex-col items-center gap-1.5 text-center"><Eyebrow text={e} />{h && <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">{h}</h2>}</div>
          <div className="bg-primary/5 grid gap-6 rounded-2xl border p-8 sm:grid-cols-3">
            {items(stats).map((it, i) => (
              <div key={i} className="flex flex-col items-center gap-1 text-center">
                <span className="text-primary text-3xl font-bold tracking-tight sm:text-4xl">{s(it.value)}</span>
                <span className="text-muted-foreground text-sm">{s(it.label)}</span>
              </div>
            ))}
          </div>
        </div>
      ),
    },

    Steps: {
      label: "Process steps",
      fields: {
        eyebrow, heading,
        steps: {
          type: "array",
          arrayFields: { title: { type: "text" }, body: { type: "textarea" } },
          defaultItemProps: { title: "Step", body: "" },
        },
      },
      defaultProps: { eyebrow: "", heading: "How it works", steps: [] },
      render: ({ eyebrow: e, heading: h, steps }) => (
        <div className="flex flex-col gap-6">
          <div className="flex flex-col items-center gap-1.5 text-center"><Eyebrow text={e} />{h && <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">{h}</h2>}</div>
          <div className="grid gap-4 sm:grid-cols-3">
            {items(steps).map((it, i) => (
              <div key={i} className={`flex flex-col gap-2 ${card}`}>
                <div className="bg-primary text-primary-foreground flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold">{i + 1}</div>
                <p className="font-semibold">{s(it.title)}</p>
                <p className="text-muted-foreground text-sm leading-relaxed">{s(it.body)}</p>
              </div>
            ))}
          </div>
        </div>
      ),
    },

    Testimonials: {
      label: "Testimonials",
      fields: {
        eyebrow, heading,
        quotes: {
          type: "array",
          arrayFields: { quote: { type: "textarea" }, author: { type: "text" } },
          defaultItemProps: { quote: "", author: "" },
        },
      },
      defaultProps: { eyebrow: "", heading: "What clients say", quotes: [] },
      render: ({ eyebrow: e, heading: h, quotes }) => (
        <div className="flex flex-col gap-6">
          <div className="flex flex-col items-center gap-1.5 text-center"><Eyebrow text={e} />{h && <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">{h}</h2>}</div>
          <div className="grid gap-4 sm:grid-cols-2">
            {items(quotes).map((it, i) => (
              <figure key={i} className={`flex flex-col gap-3 ${card}`}>
                <blockquote className="text-lg leading-relaxed">&ldquo;{s(it.quote)}&rdquo;</blockquote>
                <figcaption className="text-muted-foreground text-sm font-medium">— {s(it.author)}</figcaption>
              </figure>
            ))}
          </div>
        </div>
      ),
    },

    FAQ: {
      label: "FAQ",
      fields: {
        eyebrow, heading,
        faqs: {
          type: "array",
          arrayFields: { q: { type: "text" }, a: { type: "textarea" } },
          defaultItemProps: { q: "", a: "" },
        },
      },
      defaultProps: { eyebrow: "", heading: "Common questions", faqs: [] },
      render: ({ eyebrow: e, heading: h, faqs }) => (
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-1.5"><Eyebrow text={e} />{h && <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">{h}</h2>}</div>
          <div className="divide-y rounded-xl border">
            {items(faqs).map((it, i) => (
              <div key={i} className="flex flex-col gap-1 p-4">
                <p className="font-medium">{s(it.q)}</p>
                <p className="text-muted-foreground text-sm leading-relaxed">{s(it.a)}</p>
              </div>
            ))}
          </div>
        </div>
      ),
    },

    CTA: {
      label: "Call to action",
      fields: { heading, body: { type: "textarea" }, buttonLabel: { type: "text" } },
      defaultProps: { heading: "Ready to start?", body: "", buttonLabel: "Get in touch" },
      render: ({ heading: h, body, buttonLabel }) => (
        <div className="bg-primary text-primary-foreground flex flex-col items-start gap-3 rounded-2xl p-8 sm:p-10">
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">{h}</h2>
          {body && <p className="max-w-xl opacity-90">{body}</p>}
          {buttonLabel && <span className="bg-background text-foreground mt-2 rounded-lg px-5 py-2.5 text-sm font-medium shadow-sm">{buttonLabel}</span>}
        </div>
      ),
    },

    Contact: {
      label: "Contact",
      fields: { heading, body: { type: "textarea" }, email: { type: "text" }, phone: { type: "text" } },
      defaultProps: { heading: "Get in touch", body: "", email: "", phone: "" },
      render: ({ heading: h, body, email, phone }) => (
        <div className="bg-card flex flex-col items-start gap-3 rounded-2xl border p-8">
          {h && <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">{h}</h2>}
          {body && <p className="text-muted-foreground">{body}</p>}
          <div className="text-sm font-medium">
            {email && <a href={`mailto:${email}`} className="text-primary mr-4 hover:underline">{email}</a>}
            {phone && <a href={`tel:${phone}`} className="text-primary hover:underline">{phone}</a>}
          </div>
        </div>
      ),
    },
  },
};
