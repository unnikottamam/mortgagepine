import { TrendingUp, DollarSign, Target, Banknote } from "lucide-react";
import { api } from "@/lib/api";
import { getCurrentUser } from "@/lib/session";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const dynamic = "force-dynamic";

const money = new Intl.NumberFormat("en-CA", {
  style: "currency",
  currency: "CAD",
  maximumFractionDigits: 0,
});
const pct = (v: number) => `${(v * 100).toFixed(0)}%`;
const prettyStage = (s: string) =>
  s.toLowerCase().replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
const prettyMonth = (m: string) => {
  const [y, mo] = m.split("-");
  return new Date(Number(y), Number(mo) - 1, 1).toLocaleDateString("en-CA", {
    month: "short",
    year: "2-digit",
  });
};

export default async function ReportsPage() {
  const user = await getCurrentUser();
  const orgId = user?.organizationId ?? "";
  const r = await api.getReports(orgId);

  const maxStage = Math.max(1, ...r.pipeline.map((p) => p.value));
  const maxMonth = Math.max(1, ...r.funded_by_month.map((m) => m.volume));

  const kpis = [
    {
      label: "Open pipeline",
      value: money.format(r.open_pipeline_value),
      sub: `~${money.format(r.pipeline_commission)} commission`,
      icon: TrendingUp,
    },
    { label: "Funded volume", value: money.format(r.funded_volume), sub: `${r.funded_count} deals`, icon: Banknote },
    { label: "Lead conversion", value: pct(r.conversion_rate), sub: `${r.converted_count}/${r.lead_count} leads`, icon: Target },
    {
      label: "Est. commission",
      value: money.format(r.estimated_commission),
      sub: `at ${pct(r.commission_rate)} of funded`,
      icon: DollarSign,
    },
  ];

  return (
    <div className="flex max-w-7xl flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Reports</h1>
        <p className="text-muted-foreground text-sm">Pipeline, conversion, and funded volume.</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((k) => (
          <Card key={k.label}>
            <CardContent className="flex flex-col gap-1 py-4">
              <span className="text-muted-foreground flex items-center gap-1.5 text-xs font-medium">
                <k.icon className="h-3.5 w-3.5" /> {k.label}
              </span>
              <span className="text-2xl font-bold tracking-tight">{k.value}</span>
              {k.sub && <span className="text-muted-foreground text-xs">{k.sub}</span>}
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Pipeline value by stage</CardTitle>
        </CardHeader>
        <CardContent>
          {r.pipeline.length === 0 ? (
            <p className="text-muted-foreground text-sm">No active deals yet.</p>
          ) : (
            <ul className="flex flex-col gap-2.5">
              {r.pipeline.map((p) => (
                <li key={p.stage} className="flex flex-col gap-1">
                  <div className="flex items-baseline justify-between text-sm">
                    <span className="font-medium">{prettyStage(p.stage)}</span>
                    <span className="text-muted-foreground">
                      {money.format(p.value)} · {p.count} {p.count === 1 ? "deal" : "deals"}
                    </span>
                  </div>
                  <div className="bg-muted h-2 overflow-hidden rounded-full">
                    <div
                      className="bg-primary h-full rounded-full"
                      style={{ width: `${Math.max(2, (p.value / maxStage) * 100)}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Conversion by lead source</CardTitle>
          </CardHeader>
          <CardContent>
            {r.sources.length === 0 ? (
              <p className="text-muted-foreground text-sm">No leads yet.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {r.sources.map((s) => (
                  <li
                    key={s.source}
                    className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm"
                  >
                    <span className="font-medium capitalize">{s.source}</span>
                    <span className="text-muted-foreground text-xs">
                      {s.converted}/{s.leads} · <span className="text-foreground font-medium">{pct(s.conversion_rate)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Funded volume — last 6 months</CardTitle>
          </CardHeader>
          <CardContent>
            {r.funded_by_month.length === 0 ? (
              <p className="text-muted-foreground text-sm">No funded deals yet.</p>
            ) : (
              <div className="flex h-40 items-end gap-2">
                {r.funded_by_month.map((m) => (
                  <div key={m.month} className="flex flex-1 flex-col items-center gap-1">
                    <span className="text-muted-foreground text-[10px]">{money.format(m.volume)}</span>
                    <div
                      className="bg-primary/80 w-full rounded-t"
                      style={{ height: `${Math.max(4, (m.volume / maxMonth) * 100)}%` }}
                      title={`${m.count} deals`}
                    />
                    <span className="text-muted-foreground text-[10px]">{prettyMonth(m.month)}</span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <p className="text-muted-foreground text-xs">
        Commission is an estimate using each deal&apos;s rate (default {pct(r.commission_rate)}, set
        per org or per deal), not an actual payout. Set the default in Settings.
      </p>
    </div>
  );
}
