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
 * tokens, so the per-site accent (--primary) themes every block. Scroll-reveal
 * is added around each section by PuckRender on the public site.
 */

const eyebrow = { type: "text" as const };
const heading = { type: "text" as const };
const intro = { type: "textarea" as const };

// Per-block background tone (applied by PuckRender on the section wrapper).
const tone = {
  type: "select" as const,
  options: [
    { label: "Default", value: "default" },
    { label: "Muted panel", value: "muted" },
    { label: "Accent panel", value: "accent" },
  ],
};

function Eyebrow({ text }: { text?: string }) {
  if (!text) return null;
  return (
    <span className="bg-primary/10 text-primary inline-flex w-fit rounded-full px-3 py-1 text-xs font-semibold tracking-[0.12em] uppercase">
      {text}
    </span>
  );
}

// Centered section header used by most blocks.
function SectionHead({ e, h, intro: sub }: { e?: string; h?: string; intro?: string }) {
  if (!e && !h && !sub) return null;
  return (
    <div className="mx-auto flex max-w-2xl flex-col items-center gap-3 text-center">
      <Eyebrow text={e} />
      {h && <h2 className="text-3xl font-bold tracking-tight text-balance sm:text-4xl">{h}</h2>}
      {sub && <p className="text-muted-foreground text-lg text-pretty">{sub}</p>}
    </div>
  );
}

function Arrow() {
  return (
    <svg aria-hidden viewBox="0 0 20 20" fill="none" className="h-4 w-4">
      <path d="M4 10h11M11 5l5 5-5 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Pill({ label, href, light }: { label: string; href?: string; light?: boolean }) {
  const tone = light
    ? "bg-background text-foreground"
    : "bg-primary text-primary-foreground";
  const cls = `${tone} mt-6 inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-semibold shadow-sm transition-transform hover:translate-x-0.5`;
  const inner = (
    <>
      {label}
      <Arrow />
    </>
  );
  return href ? (
    <a href={href} className={cls}>{inner}</a>
  ) : (
    <span className={cls}>{inner}</span>
  );
}

// A URL/path/anchor the button links to (e.g. /p/contact, #book, https://…).
const buttonHref = { type: "text" as const };

const card = "bg-card rounded-2xl border p-6 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-lg";

// Editor placeholder for the interactive calculator/estimator blocks. On the
// published site PuckRender swaps in the real, lead-capturing widget.
function CalcPlaceholder({ e, h, sub, note }: { e?: string; h?: string; sub?: string; note: string }) {
  return (
    <div className="flex flex-col gap-6">
      <SectionHead e={e} h={h} intro={sub} />
      <div className="bg-primary/5 border-primary/20 text-muted-foreground flex flex-col items-center gap-2 rounded-2xl border border-dashed p-10 text-center text-sm">
        <svg aria-hidden viewBox="0 0 24 24" fill="none" className="text-primary h-8 w-8">
          <rect x="4" y="2" width="16" height="20" rx="2" stroke="currentColor" strokeWidth="1.6" />
          <path d="M8 6h8M8 10h2M12 10h4M8 14h2M12 14h4M8 18h2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
        <p className="font-medium">{note}</p>
        <p>Interactive on your published site — captures leads automatically.</p>
      </div>
    </div>
  );
}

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
        buttonHref,
        backgroundImage: imageField,
      },
      defaultProps: { eyebrow: "", heading: "Your mortgage, handled with care.", subheading: "", buttonLabel: "", buttonHref: "", backgroundImage: "" },
      render: ({ eyebrow: e, heading: h, subheading, buttonLabel, buttonHref: href, backgroundImage }) => {
        const bg = s(backgroundImage);
        if (bg) {
          return (
            <div
              className="relative overflow-hidden rounded-[1.75rem] p-8 text-white shadow-lg sm:p-16"
              style={{
                backgroundImage: `linear-gradient(to bottom right, rgba(10,12,20,.7), rgba(10,12,20,.35)), url(${bg})`,
                backgroundSize: "cover", backgroundPosition: "center",
              }}
            >
              {e && <span className="inline-flex rounded-full bg-white/15 px-3 py-1 text-xs font-semibold tracking-[0.12em] text-white uppercase backdrop-blur">{e}</span>}
              <h1 className="mt-3 text-4xl font-bold tracking-tight text-balance sm:text-6xl">{h}</h1>
              {subheading && <p className="mt-4 max-w-xl text-lg text-white/90 sm:text-xl">{subheading}</p>}
              {buttonLabel && <Pill label={buttonLabel} href={s(href)} light />}
            </div>
          );
        }
        return (
          <div className="from-primary/15 via-primary/5 to-background ring-primary/10 relative overflow-hidden rounded-[1.75rem] border bg-gradient-to-br p-8 shadow-sm ring-1 sm:p-16">
            <div aria-hidden className="bg-primary/20 pointer-events-none absolute -top-20 -right-16 h-64 w-64 rounded-full blur-3xl" />
            <div className="relative flex flex-col items-start">
              <Eyebrow text={e} />
              <h1 className="mt-3 text-4xl font-bold tracking-tight text-balance sm:text-6xl">{h}</h1>
              {subheading && <p className="text-muted-foreground mt-4 max-w-xl text-lg sm:text-xl">{subheading}</p>}
              {buttonLabel && <Pill label={buttonLabel} href={s(href)} />}
            </div>
          </div>
        );
      },
    },

    FeatureSplit: {
      label: "Feature (image + text)",
      fields: {
        eyebrow, heading,
        body: { type: "textarea" },
        bullets: {
          type: "array",
          arrayFields: { text: { type: "text" } },
          defaultItemProps: { text: "" },
        },
        buttonLabel: { type: "text" },
        buttonHref,
        image: imageField,
        imageSide: { type: "select", options: [{ label: "Right", value: "right" }, { label: "Left", value: "left" }] },
        tone,
      },
      defaultProps: { eyebrow: "", heading: "Why choose us", body: "", bullets: [], buttonLabel: "", buttonHref: "", image: "", imageSide: "right", tone: "default" },
      render: ({ eyebrow: e, heading: h, body, bullets, buttonLabel, buttonHref: href, image, imageSide }) => {
        const left = imageSide === "left";
        const media = s(image) ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={s(image)} alt="" className="h-full max-h-[22rem] w-full rounded-2xl border object-cover shadow-sm" />
        ) : (
          <div className="from-primary/20 to-primary/5 flex min-h-56 items-center justify-center rounded-2xl border bg-gradient-to-br">
            <div className="bg-primary/15 h-20 w-20 rounded-2xl" aria-hidden />
          </div>
        );
        return (
          <div className="grid items-center gap-8 sm:grid-cols-2">
            <div className={left ? "sm:order-2" : ""}>
              <div className="flex flex-col items-start gap-3">
                <Eyebrow text={e} />
                {h && <h2 className="text-3xl font-bold tracking-tight text-balance sm:text-4xl">{h}</h2>}
                {body && <p className="text-muted-foreground text-lg leading-relaxed whitespace-pre-wrap">{body}</p>}
                {items(bullets).length > 0 && (
                  <ul className="mt-1 flex flex-col gap-2.5">
                    {items(bullets).map((b, i) => (
                      <li key={i} className="flex items-start gap-2.5">
                        <svg aria-hidden viewBox="0 0 20 20" className="text-primary mt-0.5 h-5 w-5 shrink-0" fill="none">
                          <circle cx="10" cy="10" r="9" className="fill-primary/12" />
                          <path d="M6 10.5l2.5 2.5L14 7.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                        <span className="leading-relaxed">{s(b.text)}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {buttonLabel && <Pill label={buttonLabel} href={s(href)} />}
              </div>
            </div>
            <div className={left ? "sm:order-1" : ""}>{media}</div>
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
            <img src={s(image)} alt={s(alt)} className="w-full rounded-2xl border object-cover shadow-sm" />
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
      fields: { eyebrow, heading, body: { type: "textarea" }, tone },
      defaultProps: { eyebrow: "", heading: "About", body: "", tone: "default" },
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
        eyebrow, heading, intro, tone,
        cards: {
          type: "array",
          arrayFields: { title: { type: "text" }, body: { type: "textarea" }, image: imageField },
          defaultItemProps: { title: "Service", body: "", image: "" },
        },
      },
      defaultProps: { eyebrow: "", heading: "How I can help", intro: "", tone: "default", cards: [] },
      render: ({ eyebrow: e, heading: h, intro: sub, cards }) => (
        <div className="flex flex-col gap-10">
          <SectionHead e={s(e)} h={s(h)} intro={s(sub)} />
          <div className="grid gap-5 sm:grid-cols-3">
            {items(cards).map((it, i) => (
              <div key={i} className={`flex flex-col gap-3 overflow-hidden ${card}`}>
                {s(it.image) ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={s(it.image)} alt="" className="-mx-6 -mt-6 mb-1 h-36 w-[calc(100%+3rem)] object-cover" />
                ) : (
                  <div className="bg-primary/10 text-primary flex h-11 w-11 items-center justify-center rounded-xl text-base font-bold">{s(it.title).slice(0, 1) || "•"}</div>
                )}
                <p className="text-lg font-semibold">{s(it.title)}</p>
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
        eyebrow, heading, intro, tone,
        stats: {
          type: "array",
          arrayFields: { value: { type: "text" }, label: { type: "text" } },
          defaultItemProps: { value: "$0", label: "metric" },
        },
      },
      defaultProps: { eyebrow: "", heading: "By the numbers", intro: "", tone: "default", stats: [] },
      render: ({ eyebrow: e, heading: h, intro: sub, stats }) => (
        <div className="flex flex-col gap-10">
          <SectionHead e={s(e)} h={s(h)} intro={s(sub)} />
          <div className="from-primary/10 to-primary/5 grid gap-6 rounded-3xl border bg-gradient-to-br p-8 sm:grid-cols-3 sm:p-10">
            {items(stats).map((it, i) => (
              <div key={i} className="flex flex-col items-center gap-1 text-center">
                <span className="text-primary text-4xl font-bold tracking-tight sm:text-5xl">{s(it.value)}</span>
                <span className="text-muted-foreground text-sm font-medium">{s(it.label)}</span>
              </div>
            ))}
          </div>
        </div>
      ),
    },

    Steps: {
      label: "Process steps",
      fields: {
        eyebrow, heading, intro, tone,
        steps: {
          type: "array",
          arrayFields: { title: { type: "text" }, body: { type: "textarea" } },
          defaultItemProps: { title: "Step", body: "" },
        },
      },
      defaultProps: { eyebrow: "", heading: "How it works", intro: "", tone: "default", steps: [] },
      render: ({ eyebrow: e, heading: h, intro: sub, steps }) => (
        <div className="flex flex-col gap-10">
          <SectionHead e={s(e)} h={s(h)} intro={s(sub)} />
          <div className="grid gap-5 sm:grid-cols-3">
            {items(steps).map((it, i) => (
              <div key={i} className={`flex flex-col gap-3 ${card}`}>
                <div className="bg-primary text-primary-foreground ring-primary/20 flex h-10 w-10 items-center justify-center rounded-full text-sm font-bold ring-4">{i + 1}</div>
                <p className="text-lg font-semibold">{s(it.title)}</p>
                <p className="text-muted-foreground text-sm leading-relaxed">{s(it.body)}</p>
              </div>
            ))}
          </div>
        </div>
      ),
    },

    Team: {
      label: "Team / people",
      fields: {
        eyebrow, heading, intro, tone,
        members: {
          type: "array",
          arrayFields: { name: { type: "text" }, role: { type: "text" }, bio: { type: "textarea" }, image: imageField },
          defaultItemProps: { name: "Name", role: "", bio: "", image: "" },
        },
      },
      defaultProps: { eyebrow: "", heading: "Meet the team", intro: "", tone: "default", members: [] },
      render: ({ eyebrow: e, heading: h, intro: sub, members }) => (
        <div className="flex flex-col gap-10">
          <SectionHead e={s(e)} h={s(h)} intro={s(sub)} />
          <div className="grid gap-5 sm:grid-cols-3">
            {items(members).map((it, i) => (
              <div key={i} className={`flex flex-col items-center gap-3 text-center ${card}`}>
                {s(it.image) ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={s(it.image)} alt={s(it.name)} className="h-20 w-20 rounded-full border object-cover" />
                ) : (
                  <div className="bg-primary/10 text-primary flex h-20 w-20 items-center justify-center rounded-full text-xl font-bold">{s(it.name).slice(0, 1) || "•"}</div>
                )}
                <div>
                  <p className="font-semibold">{s(it.name)}</p>
                  {s(it.role) && <p className="text-primary text-sm font-medium">{s(it.role)}</p>}
                </div>
                {s(it.bio) && <p className="text-muted-foreground text-sm leading-relaxed">{s(it.bio)}</p>}
              </div>
            ))}
          </div>
        </div>
      ),
    },

    Testimonials: {
      label: "Testimonials",
      fields: {
        eyebrow, heading, intro, tone,
        quotes: {
          type: "array",
          arrayFields: { quote: { type: "textarea" }, author: { type: "text" } },
          defaultItemProps: { quote: "", author: "" },
        },
      },
      defaultProps: { eyebrow: "", heading: "What clients say", intro: "", tone: "default", quotes: [] },
      render: ({ eyebrow: e, heading: h, intro: sub, quotes }) => (
        <div className="flex flex-col gap-10">
          <SectionHead e={s(e)} h={s(h)} intro={s(sub)} />
          <div className="grid gap-5 sm:grid-cols-2">
            {items(quotes).map((it, i) => (
              <figure key={i} className={`flex flex-col gap-3 ${card}`}>
                <span aria-hidden className="text-primary/30 -mb-6 text-5xl leading-none font-serif">&ldquo;</span>
                <blockquote className="text-lg leading-relaxed">{s(it.quote)}</blockquote>
                <figcaption className="text-muted-foreground mt-1 text-sm font-medium">— {s(it.author)}</figcaption>
              </figure>
            ))}
          </div>
        </div>
      ),
    },

    FAQ: {
      label: "FAQ",
      fields: {
        eyebrow, heading, intro, tone,
        faqs: {
          type: "array",
          arrayFields: { q: { type: "text" }, a: { type: "textarea" } },
          defaultItemProps: { q: "", a: "" },
        },
      },
      defaultProps: { eyebrow: "", heading: "Common questions", intro: "", tone: "default", faqs: [] },
      render: ({ eyebrow: e, heading: h, intro: sub, faqs }) => (
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-8">
          <SectionHead e={s(e)} h={s(h)} intro={s(sub)} />
          <div className="bg-card divide-y overflow-hidden rounded-2xl border">
            {items(faqs).map((it, i) => (
              <details key={i} className="group">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 font-medium [&::-webkit-details-marker]:hidden">
                  {s(it.q)}
                  <svg aria-hidden viewBox="0 0 20 20" fill="none" className="text-muted-foreground h-4 w-4 shrink-0 transition-transform duration-200 group-open:rotate-180">
                    <path d="M5 8l5 5 5-5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </summary>
                <p className="text-muted-foreground px-5 pb-4 text-sm leading-relaxed">{s(it.a)}</p>
              </details>
            ))}
          </div>
        </div>
      ),
    },

    CTA: {
      label: "Call to action",
      fields: { heading, body: { type: "textarea" }, buttonLabel: { type: "text" }, buttonHref },
      defaultProps: { heading: "Ready to start?", body: "", buttonLabel: "Get in touch", buttonHref: "" },
      render: ({ heading: h, body, buttonLabel, buttonHref: href }) => (
        <div className="from-primary to-primary/80 text-primary-foreground relative flex flex-col items-start gap-3 overflow-hidden rounded-3xl bg-gradient-to-br p-8 shadow-lg sm:p-12">
          <div aria-hidden className="pointer-events-none absolute -top-16 -right-10 h-52 w-52 rounded-full bg-white/10 blur-2xl" />
          <h2 className="relative text-3xl font-bold tracking-tight text-balance sm:text-4xl">{h}</h2>
          {body && <p className="relative max-w-xl text-lg opacity-90">{body}</p>}
          {buttonLabel && <Pill label={buttonLabel} href={s(href)} light />}
        </div>
      ),
    },

    Columns: {
      label: "Columns (layout)",
      fields: {
        eyebrow, heading, intro, tone,
        cols: { type: "select", options: [{ label: "2 columns", value: "2" }, { label: "3 columns", value: "3" }, { label: "4 columns", value: "4" }] },
        columns: {
          type: "array",
          arrayFields: {
            heading: { type: "text" },
            body: { type: "textarea" },
            image: imageField,
            linkLabel: { type: "text" },
            linkHref: { type: "text" },
          },
          defaultItemProps: { heading: "Heading", body: "", image: "", linkLabel: "", linkHref: "" },
        },
      },
      defaultProps: { eyebrow: "", heading: "", intro: "", tone: "default", cols: "3", columns: [] },
      render: ({ eyebrow: e, heading: h, intro: sub, cols, columns }) => {
        const grid = cols === "2" ? "sm:grid-cols-2" : cols === "4" ? "sm:grid-cols-2 lg:grid-cols-4" : "sm:grid-cols-3";
        return (
          <div className="flex flex-col gap-10">
            <SectionHead e={s(e)} h={s(h)} intro={s(sub)} />
            <div className={`grid gap-6 ${grid}`}>
              {items(columns).map((c, i) => (
                <div key={i} className="flex flex-col gap-3">
                  {s(c.image) && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={s(c.image)} alt="" className="mb-1 h-40 w-full rounded-xl border object-cover" />
                  )}
                  {s(c.heading) && <h3 className="text-lg font-semibold">{s(c.heading)}</h3>}
                  {s(c.body) && <p className="text-muted-foreground text-sm leading-relaxed whitespace-pre-wrap">{s(c.body)}</p>}
                  {s(c.linkLabel) && s(c.linkHref) && (
                    <a href={s(c.linkHref)} className="text-primary mt-1 inline-flex w-fit items-center gap-1 text-sm font-medium hover:underline">
                      {s(c.linkLabel)} <Arrow />
                    </a>
                  )}
                </div>
              ))}
            </div>
          </div>
        );
      },
    },

    Calculators: {
      label: "Mortgage calculators (live)",
      fields: { eyebrow, heading, intro },
      defaultProps: { eyebrow: "Free tools", heading: "Mortgage calculators", intro: "Payment, land transfer tax and first-time-buyer GST rebate — instant estimates." },
      render: ({ eyebrow: e, heading: h, intro: sub }) => (
        <CalcPlaceholder e={s(e)} h={s(h)} sub={s(sub)} note="Mortgage calculators" />
      ),
    },

    Estimator: {
      label: "Affordability estimator (live)",
      fields: { eyebrow, heading, intro },
      defaultProps: { eyebrow: "What can I afford?", heading: "Affordability estimator", intro: "A quick estimate of what you could qualify for." },
      render: ({ eyebrow: e, heading: h, intro: sub }) => (
        <CalcPlaceholder e={s(e)} h={s(h)} sub={s(sub)} note="Affordability estimator" />
      ),
    },

    Contact: {
      label: "Contact",
      fields: { heading, body: { type: "textarea" }, email: { type: "text" }, phone: { type: "text" } },
      defaultProps: { heading: "Get in touch", body: "", email: "", phone: "" },
      render: ({ heading: h, body, email, phone }) => (
        <div className="bg-card flex flex-col items-start gap-4 rounded-3xl border p-8 shadow-sm sm:p-10">
          {h && <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">{h}</h2>}
          {body && <p className="text-muted-foreground text-lg">{body}</p>}
          <div className="flex flex-wrap gap-3">
            {email && <a href={`mailto:${email}`} className="bg-primary text-primary-foreground inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold hover:translate-x-0.5">{email}</a>}
            {phone && <a href={`tel:${phone}`} className="border-input inline-flex items-center gap-2 rounded-full border px-5 py-2.5 text-sm font-semibold hover:bg-muted">{phone}</a>}
          </div>
        </div>
      ),
    },
  },
};
