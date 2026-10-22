import { puckConfig } from "@/lib/puck/config";
import Reveal from "./Reveal";

type ContentItem = { type: string; props?: Record<string, unknown> };

// Server-render a saved Puck document using the shared component config.
// A thin, deterministic renderer over the flat `content` list (v1 has no nested
// slots); gives each block consistent vertical rhythm and a scroll-reveal.
export default function PuckRender({ data }: { data: Record<string, unknown> }) {
  const content = Array.isArray(data.content) ? (data.content as ContentItem[]) : [];
  if (!content.length) return null;
  return (
    <div className="flex flex-col gap-16 sm:gap-20">
      {content.map((item, i) => {
        const def = puckConfig.components[item.type];
        if (!def?.render) return null;
        const Render = def.render as (props: Record<string, unknown>) => React.ReactNode;
        return (
          <Reveal key={(item.props?.id as string) ?? i}>
            <section>{Render(item.props ?? {})}</section>
          </Reveal>
        );
      })}
    </div>
  );
}
