import { puckConfig } from "@/lib/puck/config";

type ContentItem = { type: string; props?: Record<string, unknown> };

// Server-render a saved Puck document using the shared component config.
// A thin, deterministic renderer over the flat `content` list (v1 has no nested
// slots); gives each block consistent vertical rhythm.
export default function PuckRender({ data }: { data: Record<string, unknown> }) {
  const content = Array.isArray(data.content) ? (data.content as ContentItem[]) : [];
  if (!content.length) return null;
  return (
    <div className="flex flex-col gap-12">
      {content.map((item, i) => {
        const def = puckConfig.components[item.type];
        if (!def?.render) return null;
        const Render = def.render as (props: Record<string, unknown>) => React.ReactNode;
        return <section key={(item.props?.id as string) ?? i}>{Render(item.props ?? {})}</section>;
      })}
    </div>
  );
}
