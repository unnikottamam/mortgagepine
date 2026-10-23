import { puckConfig } from "@/lib/puck/config";
import Reveal from "./Reveal";

type ContentItem = { type: string; props?: Record<string, unknown> };

// Resolve a button href. Absolute paths, full URLs and anchors pass through;
// a bare slug like "contact" is resolved against the owner's URL base (e.g.
// "/team/<agent>" for an agent site) so starter CTAs link to the right page.
function resolveHref(href: string, base: string): string {
  if (!href || /^([a-z][a-z0-9+.-]*:|\/|#|\.)/i.test(href)) return href;
  return `${base}/${href}`;
}

// Server-render a saved Puck document using the shared component config.
// A thin, deterministic renderer over the flat `content` list (v1 has no nested
// slots); gives each block consistent vertical rhythm and a scroll-reveal.
export default function PuckRender({ data, linkBase = "" }: { data: Record<string, unknown>; linkBase?: string }) {
  const content = Array.isArray(data.content) ? (data.content as ContentItem[]) : [];
  if (!content.length) return null;
  return (
    <div className="flex flex-col gap-16 sm:gap-20">
      {content.map((item, i) => {
        const def = puckConfig.components[item.type];
        if (!def?.render) return null;
        const Render = def.render as (props: Record<string, unknown>) => React.ReactNode;
        const props = { ...(item.props ?? {}) };
        if (typeof props.buttonHref === "string" && props.buttonHref) {
          props.buttonHref = resolveHref(props.buttonHref, linkBase);
        }
        return (
          <Reveal key={(props.id as string) ?? i}>
            <section>{Render(props)}</section>
          </Reveal>
        );
      })}
    </div>
  );
}
