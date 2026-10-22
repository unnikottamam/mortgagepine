import type { QualificationInput, QualificationResult } from "@/lib/api";
import { api } from "@/lib/api";
import QualifyCalculator from "./QualifyCalculator";

export const dynamic = "force-dynamic";

export default async function QualifyPage({ searchParams }: PageProps<"/app/qualify">) {
  const sp = await searchParams;
  const segmentCode = typeof sp?.segment === "string" ? sp.segment : undefined;
  // Pre-enable rental mode when arriving from a rental/investment deal.
  let rentalDefault = false;
  if (segmentCode) {
    const catalog = await api.getSegments();
    rentalDefault =
      catalog.segments.find((s) => s.code === segmentCode)?.qualifying_method === "rental";
  }

  async function runQualify(input: QualificationInput): Promise<QualificationResult | null> {
    "use server";
    return api.qualify(input);
  }

  return (
    <div className="flex max-w-7xl flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Affordability estimator</h1>
        <p className="text-muted-foreground text-sm">
          A quick pre-qualification estimate using Canadian GDS/TDS limits and the mortgage
          stress test. This is an estimate, not a lender approval.
        </p>
      </div>
      <QualifyCalculator runQualify={runQualify} rentalDefault={rentalDefault} />
    </div>
  );
}
