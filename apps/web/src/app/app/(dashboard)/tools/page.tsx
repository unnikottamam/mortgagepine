import { api } from "@/lib/api";
import type {
  AmortizationResult,
  BridgeResult,
  ClosingCostsResult,
  DscrResult,
  GstRebateResult,
  RentalCashflowResult,
  LandTransferResult,
  LtvResult,
  PaymentInput,
  PaymentResult,
  PrepaymentPenaltyResult,
  RefinanceResult,
  RenewalResult,
  RentVsBuyResult,
} from "@/lib/api";
import ToolsSuite from "./ToolsSuite";

export const dynamic = "force-dynamic";

export default async function ToolsPage({ searchParams }: PageProps<"/app/tools">) {
  const sp = await searchParams;
  const initialSegment = typeof sp?.segment === "string" ? sp.segment : undefined;
  const catalog = await api.getSegments();

  async function payment(input: PaymentInput): Promise<PaymentResult | null> {
    "use server";
    return api.calcPayment(input);
  }
  async function amortization(
    input: PaymentInput & { extra_payment?: number },
  ): Promise<AmortizationResult | null> {
    "use server";
    return api.calcAmortization(input);
  }
  async function prepayment(input: {
    balance: number;
    annual_rate: number;
    months_remaining: number;
    rate_type: string;
    comparison_rate?: number | null;
  }): Promise<PrepaymentPenaltyResult | null> {
    "use server";
    return api.calcPrepaymentPenalty(input);
  }
  async function landTransfer(input: {
    price: number;
    province?: string;
    first_time_buyer?: boolean;
    toronto?: boolean;
  }): Promise<LandTransferResult | null> {
    "use server";
    return api.calcLandTransfer(input);
  }
  async function dscr(input: {
    noi: number;
    annual_rate: number;
    amortization_years: number;
    loan_amount?: number | null;
    min_dscr: number;
  }): Promise<DscrResult | null> {
    "use server";
    return api.calcDscr(input);
  }
  async function ltv(input: {
    property_value: number;
    max_ltv: number;
    existing_debt?: number;
  }): Promise<LtvResult | null> {
    "use server";
    return api.calcLtv(input);
  }
  async function refinance(input: {
    balance: number; current_rate: number; remaining_amortization_years: number;
    new_rate: number; new_amortization_years: number; extra_funds?: number;
    penalty?: number; costs?: number; property_value?: number;
  }): Promise<RefinanceResult | null> {
    "use server";
    return api.calcRefinance(input);
  }
  async function renewal(input: {
    balance: number; remaining_amortization_years: number; term_years: number;
    offer_rate: number; market_rate?: number;
  }): Promise<RenewalResult | null> {
    "use server";
    return api.calcRenewal(input);
  }
  async function gstRebate(input: {
    price: number; province?: string; first_time_buyer?: boolean;
  }): Promise<GstRebateResult | null> {
    "use server";
    return api.calcGstRebate(input);
  }
  async function bridge(input: {
    amount: number; annual_rate: number; days: number; admin_fee?: number;
  }): Promise<BridgeResult | null> {
    "use server";
    return api.calcBridge(input);
  }
  async function rentalCashflow(input: {
    purchase_price: number; down_payment: number; monthly_rent: number;
    mortgage_rate?: number; amortization_years?: number; vacancy_rate?: number;
    operating_costs_monthly?: number; closing_costs?: number;
  }): Promise<RentalCashflowResult | null> {
    "use server";
    return api.calcRentalCashflow(input);
  }
  async function rentVsBuy(input: {
    monthly_rent: number; home_price: number; down_payment: number;
    mortgage_rate?: number; amortization_years?: number; horizon_years: number;
    rent_growth?: number; appreciation?: number; investment_return?: number;
    property_tax_monthly?: number; maintenance_monthly?: number; condo_fees_monthly?: number;
    closing_costs?: number; selling_cost_pct?: number;
  }): Promise<RentVsBuyResult | null> {
    "use server";
    return api.calcRentVsBuy(input);
  }
  async function closingCosts(input: {
    price: number; down_payment: number; province?: string;
    first_time_buyer?: boolean; toronto?: boolean; amortization_years?: number;
  }): Promise<ClosingCostsResult | null> {
    "use server";
    return api.calcClosingCosts(input);
  }

  return (
    <div className="flex max-w-5xl flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Mortgage calculators</h1>
        <p className="text-muted-foreground text-sm">
          Payment, amortization, prepayment penalty and land-transfer tax — Canadian conventions
          (semi-annual compounding). Estimates, not lender approvals.
        </p>
      </div>
      <ToolsSuite
        payment={payment}
        amortization={amortization}
        prepayment={prepayment}
        landTransfer={landTransfer}
        dscr={dscr}
        ltv={ltv}
        refinance={refinance}
        renewal={renewal}
        rentVsBuy={rentVsBuy}
        closingCosts={closingCosts}
        bridge={bridge}
        rentalCashflow={rentalCashflow}
        gstRebate={gstRebate}
        segments={catalog.segments}
        initialSegment={initialSegment}
      />
    </div>
  );
}
