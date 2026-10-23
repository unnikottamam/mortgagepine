"use server";

import type { QualificationInput } from "@/lib/api";
import { api } from "@/lib/api";

// Shared public server actions for the tenant surface. The calculators are
// org-agnostic (pure computation); captureLead is bound to an org + source by
// each page so builder calculator/estimator blocks can live on any page.

export async function calcPayment(input: {
  principal: number; annual_rate: number; amortization_years: number; frequency: string;
}) {
  return api.calcPayment(input);
}

export async function calcLandTransfer(input: {
  price: number; province?: string; first_time_buyer?: boolean; toronto?: boolean;
}) {
  return api.calcLandTransfer(input);
}

export async function calcGstRebate(input: { price: number; province?: string; first_time_buyer?: boolean }) {
  return api.calcGstRebate(input);
}

export async function estimate(input: QualificationInput) {
  return api.qualify(input);
}

export async function captureLead(
  orgId: string,
  source: string,
  lead: { name: string; email?: string; phone?: string; message?: string },
): Promise<boolean> {
  if (!lead.name?.trim()) return false;
  const res = await api.createLead(orgId, { ...lead, source });
  return res !== null;
}
