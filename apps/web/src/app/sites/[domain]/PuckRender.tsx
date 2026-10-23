import { puckConfig } from "@/lib/puck/config";
import type { GstRebateResult, LandTransferResult, PaymentResult, QualificationInput, QualificationResult } from "@/lib/api";
import Reveal from "./Reveal";
import PublicCalculators from "./PublicCalculators";
import PublicEstimator from "./PublicEstimator";

type ContentItem = { type: string; props?: Record<string, unknown> };

type Lead = { name: string; email?: string; phone?: string; message?: string };
export type CalcActions = {
  orgName: string;
  payment: (i: { principal: number; annual_rate: number; amortization_years: number; frequency: string }) => Promise<PaymentResult | null>;
  landTransfer: (i: { price: number; province?: string; first_time_buyer?: boolean; toronto?: boolean }) => Promise<LandTransferResult | null>;
  gstRebate: (i: { price: number; province?: string; first_time_buyer?: boolean }) => Promise<GstRebateResult | null>;
  estimate: (input: QualificationInput) => Promise<QualificationResult | null>;
  capture: (lead: Lead) => Promise<boolean>;
};

const LIVE_BLOCKS = new Set(["Calculators", "Estimator"]);

// Resolve a button href. Absolute paths, full URLs and anchors pass through;
// a bare slug like "contact" is resolved against the owner's URL base (e.g.
// "/team/<agent>" for an agent site) so starter CTAs link to the right page.
function resolveHref(href: string, base: string): string {
  if (!href || /^([a-z][a-z0-9+.-]*:|\/|#|\.)/i.test(href)) return href;
  return `${base}/${href}`;
}

// Optional per-block background tone, wrapping the section in a rounded panel.
function toneClass(t: unknown): string {
  if (t === "muted") return "bg-muted/40 rounded-3xl p-6 sm:p-10";
  if (t === "accent") return "bg-primary/5 rounded-3xl p-6 sm:p-10";
  return "";
}

function BlockHead({ e, h, sub }: { e?: string; h?: string; sub?: string }) {
  if (!e && !h && !sub) return null;
  return (
    <div className="mx-auto mb-8 flex max-w-2xl flex-col items-center gap-3 text-center">
      {e && <span className="bg-primary/10 text-primary inline-flex w-fit rounded-full px-3 py-1 text-xs font-semibold tracking-[0.12em] uppercase">{e}</span>}
      {h && <h2 className="text-3xl font-bold tracking-tight text-balance sm:text-4xl">{h}</h2>}
      {sub && <p className="text-muted-foreground text-lg text-pretty">{sub}</p>}
    </div>
  );
}

// The live, interactive version of a calculator/estimator block.
function LiveBlock({ type, props, calc }: { type: string; props: Record<string, unknown>; calc: CalcActions }) {
  const head = (
    <BlockHead e={props.eyebrow as string} h={props.heading as string} sub={props.intro as string} />
  );
  if (type === "Estimator") {
    return (
      <div>
        {head}
        <PublicEstimator orgName={calc.orgName} estimate={calc.estimate} capture={calc.capture} />
      </div>
    );
  }
  return (
    <div>
      {head}
      <PublicCalculators
        orgName={calc.orgName}
        payment={calc.payment}
        landTransfer={calc.landTransfer}
        gstRebate={calc.gstRebate}
        capture={calc.capture}
      />
    </div>
  );
}

// Server-render a saved Puck document using the shared component config.
// A thin, deterministic renderer over the flat `content` list (v1 has no nested
// slots); gives each block consistent vertical rhythm and a scroll-reveal.
// When `calc` is supplied, the Calculators/Estimator blocks render as live,
// lead-capturing widgets instead of their editor placeholder.
export default function PuckRender({
  data, linkBase = "", calc,
}: {
  data: Record<string, unknown>;
  linkBase?: string;
  calc?: CalcActions;
}) {
  const content = Array.isArray(data.content) ? (data.content as ContentItem[]) : [];
  if (!content.length) return null;
  return (
    <div className="flex flex-col gap-16 sm:gap-20">
      {content.map((item, i) => {
        const props = { ...(item.props ?? {}) };
        const key = (props.id as string) ?? i;
        const panel = toneClass(props.tone);

        if (calc && LIVE_BLOCKS.has(item.type)) {
          return (
            <Reveal key={key}>
              <section className={panel || undefined}>
                <LiveBlock type={item.type} props={props} calc={calc} />
              </section>
            </Reveal>
          );
        }

        const def = puckConfig.components[item.type];
        if (!def?.render) return null;
        const Render = def.render as (props: Record<string, unknown>) => React.ReactNode;
        if (typeof props.buttonHref === "string" && props.buttonHref) {
          props.buttonHref = resolveHref(props.buttonHref, linkBase);
        }
        return (
          <Reveal key={key}>
            <section className={panel || undefined}>{Render(props)}</section>
          </Reveal>
        );
      })}
    </div>
  );
}
