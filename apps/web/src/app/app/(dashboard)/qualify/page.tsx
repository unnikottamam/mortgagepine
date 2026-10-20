import type { QualificationInput, QualificationResult } from "@/lib/api";
import { api } from "@/lib/api";
import QualifyCalculator from "./QualifyCalculator";

export const dynamic = "force-dynamic";

export default function QualifyPage() {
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
      <QualifyCalculator runQualify={runQualify} />
    </div>
  );
}
