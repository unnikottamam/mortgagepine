import "server-only";
import { cookies } from "next/headers";
import { API_URL } from "@/lib/config";

export const SESSION_COOKIE = "mg_token";

/** Bearer header from the session cookie, if present (server-side). */
async function authHeader(): Promise<Record<string, string>> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return token ? { authorization: `Bearer ${token}` } : {};
}

async function apiGet<T>(
  path: string,
  fallback: T,
  opts: { auth?: boolean } = {},
): Promise<T> {
  try {
    const res = await fetch(`${API_URL}${path}`, {
      headers: { accept: "application/json", ...(opts.auth ? await authHeader() : {}) },
      cache: "no-store",
    });
    if (!res.ok) return fallback;
    return (await res.json()) as T;
  } catch {
    return fallback;
  }
}

async function apiPost<T>(path: string, body: unknown): Promise<T | null> {
  try {
    const res = await fetch(`${API_URL}${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

// --- Types mirror the FastAPI Pydantic schemas (apps/api/app/schemas.py). ---

export type SiteContent = {
  site_headline: string | null;
  site_subheadline: string | null;
  site_about: string | null;
  site_cta: string | null;
  has_logo: boolean;
  has_person_image: boolean;
};

export type SiteBlockKind =
  | "hero" | "about" | "services" | "testimonials" | "faq" | "cta"
  | "stats" | "steps" | "logos" | "contact";

export type SiteBlock = {
  id: string;
  kind: SiteBlockKind;
  position: number;
  visible: boolean;
  data: Record<string, unknown>;
};

export type SitePage = {
  id: string;
  slug: string;
  title: string | null;
  data: Record<string, unknown>; // Puck Data (content/root/zones)
  published: boolean;
};

export type SitePageRow = {
  id: string;
  slug: string;
  title: string | null;
  published: boolean;
};

export type BlogPostRow = {
  id: string;
  title: string;
  slug: string;
  excerpt: string | null;
  published: boolean;
  published_at: string | null;
};

export type BlogPost = BlogPostRow & { body: string; data?: Record<string, unknown> | null };

export type Tenant = SiteContent & {
  id: string;
  name: string;
  slug: string;
  custom_domain: string | null;
  legal_name: string | null;
  license_number: string | null;
  province: string | null;
  theme: Record<string, unknown> | null;
  social_website: string | null;
  social_linkedin: string | null;
  social_facebook: string | null;
  social_instagram: string | null;
  social_twitter: string | null;
};

export type DashboardStats = {
  leads: number;
  contacts: number;
  open_deals: number;
  open_tasks: number;
};

export type Me = {
  id: string;
  email: string;
  name: string | null;
  role: string;
  organization_id: string;
  is_platform_admin: boolean;
};

export type PaymentInput = {
  principal: number;
  annual_rate: number; // fraction, 0.0499 = 4.99%
  amortization_years: number;
  frequency: string;
};

export type PaymentResult = {
  frequency: string;
  payments_per_year: number;
  payment: number;
  periodic_rate: number;
  n_payments: number;
  total_paid: number;
  total_interest: number;
  effective_amortization_months: number;
};

export type ScheduleYear = { year: number; interest: number; principal: number; balance: number };

export type AmortizationResult = {
  frequency: string;
  payment: number;
  n_payments: number;
  total_interest: number;
  payoff_months: number;
  years: ScheduleYear[];
  baseline_total_interest: number | null;
  baseline_payoff_months: number | null;
  interest_saved: number | null;
  months_saved: number | null;
};

export type PrepaymentPenaltyResult = {
  rate_type: string;
  three_month_interest: number;
  ird: number;
  penalty: number;
  method: string;
  notes: string[];
};

export type LandTransferResult = {
  province: string;
  price: number;
  gross_ltt: number;
  rebate: number;
  net_ltt: number;
};

export type DscrResult = {
  noi: number;
  min_dscr: number;
  annual_rate: number;
  amortization_years: number;
  max_loan: number;
  monthly_payment_at_max: number;
  loan_amount: number | null;
  annual_debt_service: number | null;
  dscr: number | null;
  passes: boolean | null;
  notes: string[];
};

export type LtvResult = {
  property_value: number;
  max_ltv: number;
  gross_max_loan: number;
  existing_debt: number;
  available: number;
};

export type RefinanceResult = {
  current_payment: number;
  new_loan: number;
  new_payment: number;
  monthly_change: number;
  upfront_cost: number;
  break_even_months: number | null;
  current_remaining_interest: number;
  new_total_interest: number;
  interest_delta: number;
  max_refinance_loan: number | null;
  over_ltv_limit: boolean;
  frequency: string;
  notes: string[];
};

export type RenewalResult = {
  term_years: number;
  payment_offer: number;
  payment_market: number;
  monthly_savings: number;
  term_interest_offer: number;
  term_interest_market: number;
  interest_saved_over_term: number;
  balance_end_offer: number;
  frequency: string;
  notes: string[];
};

export type BridgeResult = {
  amount: number;
  annual_rate: number;
  days: number;
  daily_interest: number;
  interest: number;
  admin_fee: number;
  total_cost: number;
  notes: string[];
};

export type RentalCashflowResult = {
  gross_annual_rent: number;
  vacancy_loss: number;
  effective_gross_income: number;
  operating_costs_annual: number;
  noi: number;
  cap_rate: number;
  mortgage_payment_monthly: number;
  annual_debt_service: number;
  monthly_cash_flow: number;
  annual_cash_flow: number;
  cash_invested: number;
  cash_on_cash_return: number | null;
  notes: string[];
};

export type GstRebateResult = {
  rules_version: string;
  price: number;
  province: string;
  first_time_buyer: boolean;
  gst: number;
  provincial_tax: number;
  provincial_tax_label: string | null;
  total_tax_before_rebate: number;
  federal_rebate: number;
  federal_rebate_type: string; // "standard" | "first_time_buyer" | "none"
  provincial_rebate: number;
  total_rebate: number;
  net_tax: number;
  notes: string[];
};

export type RentVsBuyYear = { year: number; buy_net: number; rent_net: number };

export type RentVsBuyResult = {
  horizon_years: number;
  buy_net_worth: number;
  rent_net_worth: number;
  advantage: number;
  winner: string;
  breakeven_year: number | null;
  home_value_end: number;
  mortgage_balance_end: number;
  years: RentVsBuyYear[];
  notes: string[];
};

export type ClosingCostsResult = {
  rules_version: string;
  price: number;
  down_payment: number;
  mortgage: number;
  ltv: number;
  insured: boolean;
  cmhc_premium: number;
  pst_on_premium: number;
  land_transfer_tax: number;
  ltt_rebate: number;
  closing_items: Record<string, number>;
  total_closing_costs: number;
  cash_to_close: number;
};

export type PlatformOrg = {
  id: string;
  name: string;
  slug: string;
  province: string | null;
  users: number;
  leads: number;
  contacts: number;
  deals: number;
  created_at: string;
};

export type Deal = {
  id: string;
  stage: string;
  loan_amount: number | null;
  interest_rate: number | null;
  product: string | null;
  segment: string | null;
  segment_label: string | null;
  lender: string | null;
  closing_date: string | null;
  renewal_date: string | null;
  commission_rate: number; // effective rate (deal override or org default), fraction
  commission_rate_override: number | null; // per-deal override, if set
  expected_commission: number | null;
  contact_id: string;
  contact_name: string;
  applicant_names: string[];
};

export type DealDetailsUpdate = {
  loan_amount?: number | null;
  interest_rate?: number | null;
  product?: string | null;
  segment?: string | null;
  lender?: string | null;
  closing_date?: string | null;
  renewal_date?: string | null;
  commission_rate?: number | null;
};

export type DealCreateInput = {
  contact_id: string;
  stage?: string;
  product?: string | null;
  segment?: string | null;
  loan_amount?: number | null;
  interest_rate?: number | null;
  lender?: string | null;
  closing_date?: string | null;
  commission_rate?: number | null;
};

export type Lender = { id: string; name: string };
export type OrgOption = { id: string; name: string };

export type MortgageSegment = {
  code: string;
  category: string;
  label: string;
  description: string;
  qualifying_method: string;
  min_down_label: string;
  max_ltv: number | null;
  max_amortization_years: number | null;
  insurable: boolean;
  highlights: string[];
};

export type SegmentCatalog = {
  categories: Record<string, string>;
  segments: MortgageSegment[];
};

export type Lead = {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  source: string | null;
  message: string | null;
  status: string;
  contact_id: string | null;
  assignee_id: string | null;
  assignee_name: string | null;
  co_applicants: { name: string; email: string | null; phone: string | null }[];
  created_at: string;
};

export type CoApplicantInput = { name: string; email?: string; phone?: string };

export type OrgUser = {
  id: string;
  name: string | null;
  email: string;
  role: string;
  nmls_id?: string | null;
};

export type AgentProfile = {
  name: string | null;
  email: string;
  title: string | null;
  nmls_id: string | null;
  signature: string | null;
  social_website: string | null;
  social_linkedin: string | null;
  social_facebook: string | null;
  social_instagram: string | null;
  social_twitter: string | null;
  has_photo: boolean;
  branding_enabled: boolean;
  site_slug: string | null;
  custom_domain: string | null;
  site_headline: string | null;
  site_about: string | null;
  theme: Record<string, unknown> | null;
};

export type AgentSiteCard = {
  slug: string;
  name: string;
  title: string | null;
  has_photo: boolean;
  user_id: string;
};

export type HostResolve = { org_key: string; agent_slug: string | null };

export type AgentSite = {
  user_id: string;
  slug: string;
  name: string;
  title: string | null;
  nmls_id: string | null;
  headline: string | null;
  about: string | null;
  has_photo: boolean;
  theme: Record<string, unknown> | null;
  social_website: string | null;
  social_linkedin: string | null;
  social_facebook: string | null;
  social_instagram: string | null;
  social_twitter: string | null;
  blocks: SiteBlock[];
  brokerage_name: string;
  brokerage_license: string | null;
  province: string | null;
};

export type ContactRow = {
  id: string;
  first_name: string;
  last_name: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  created_at: string;
};

export type Activity = {
  id: string;
  type: string;
  body: string;
  created_at: string;
};

export type ContactDetail = ContactRow & {
  deals: Deal[];
  activities: Activity[];
};

export type EmailTemplate = {
  id: string;
  name: string;
  subject: string;
  body: string;
};

export type SequenceSummary = {
  id: string;
  name: string;
  trigger: string;
  trigger_stage: string | null;
  active: boolean;
  step_count: number;
};

export type SequenceStepDetail = {
  template_id: string;
  template_name: string;
  delay_hours: number;
  step_order: number;
  channel: string; // "EMAIL" | "SMS"
};

export type SequenceDetail = {
  id: string;
  name: string;
  trigger: string;
  trigger_stage: string | null;
  active: boolean;
  steps: SequenceStepDetail[];
};

export type SequenceSavePayload = {
  name: string;
  trigger: string;
  trigger_stage: string | null;
  active: boolean;
  steps: { template_id: string; delay_hours: number; channel: string }[];
};

export type Enrollment = {
  id: string;
  sequence_id: string;
  sequence_name: string;
  status: string;
  current_step: number;
  step_count: number;
  next_run_at: string | null;
};

export type Attendee = {
  id: string;
  name: string | null;
  email: string;
  status: string;
};

export type Meeting = {
  id: string;
  title: string;
  start_at: string;
  end_at: string;
  location: string | null;
  notes: string | null;
  contact_id: string;
  series_id: string | null;
  attendees: Attendee[];
};

export type ActivityFeedRow = {
  id: string;
  type: string;
  body: string;
  created_at: string;
  contact_id: string;
  contact_name: string;
};

export type MeetingRow = {
  id: string;
  title: string;
  start_at: string;
  end_at: string;
  location: string | null;
  contact_id: string;
  contact_name: string;
  series_id: string | null;
};

export type Applicant = {
  id: string;
  contact_id: string;
  name: string;
  email: string | null;
  role: string; // PRIMARY | CO_BORROWER | GUARANTOR
  is_primary: boolean;
  order: number;
};

export type ChecklistItem = {
  id: string;
  label: string;
  doc_type: string;
  required: boolean;
  status: string; // MISSING | UPLOADED | CONFIRMED
  document_id: string | null;
  filename: string | null;
  applicant_contact_id: string | null;
  applicant_name: string | null;
};

export type PortalDeal = {
  deal_id: string;
  stage: string;
  product: string | null;
  items: ChecklistItem[];
};

export type PortalView = {
  contact_first_name: string;
  org_name: string;
  deals: PortalDeal[];
};

export type Reports = {
  open_pipeline_value: number;
  funded_count: number;
  funded_volume: number;
  lead_count: number;
  converted_count: number;
  conversion_rate: number;
  commission_rate: number;
  estimated_commission: number;
  pipeline_commission: number;
  pipeline: { stage: string; count: number; value: number }[];
  sources: { source: string; leads: number; converted: number; conversion_rate: number }[];
  funded_by_month: { month: string; count: number; volume: number }[];
};

export type AuditEntry = {
  id: string;
  action: string;
  entity_type: string | null;
  entity_id: string | null;
  summary: string;
  ip: string | null;
  actor_email: string | null;
  created_at: string;
};

export type AuditPage = {
  items: AuditEntry[];
  total: number;
  actions: string[];
};

export type OrgSettings = {
  name: string;
  slug: string;
  custom_domain: string | null;
  timezone: string;
  work_start_hour: number;
  work_end_hour: number;
  slot_minutes: number;
  workdays: string;
  reminder_lead_minutes: number;
  commission_rate: number; // org default finder's-fee rate, fraction (0.01 = 1%)
  legal_name: string | null;
  license_number: string | null;
  province: string | null;
  allow_agent_branding: boolean;
  agent_data_scope: string; // "own" | "org" — agent record visibility
  theme: Record<string, unknown> | null;
  email_signature: string | null;
  social_website: string | null;
  social_linkedin: string | null;
  social_facebook: string | null;
  social_instagram: string | null;
  social_twitter: string | null;
};

export type AvailabilityBlock = {
  id: string;
  day: string; // YYYY-MM-DD
  start_minute: number | null; // minutes from midnight; null/null => whole day
  end_minute: number | null;
  note: string | null;
};

export type Document = {
  id: string;
  doc_type: string;
  name: string | null;
  filename: string;
  status: string;
  extracted: Record<string, unknown> | null;
  contact_id: string;
  created_at: string;
  deleted_at: string | null;
};

export type Task = {
  id: string;
  title: string;
  due_at: string | null;
  done: boolean;
  contact_id: string | null;
  contact_name: string | null;
  created_at: string;
};

export type QualificationInput = {
  annual_income: number;
  monthly_debts: number;
  property_taxes_monthly: number;
  heating_monthly: number;
  condo_fees_monthly: number;
  contract_rate: number; // annual decimal, e.g. 0.05
  amortization_years: number;
  down_payment: number;
  credit_score?: number | null; // self-reported (estimate only)
  province?: string | null; // ON | BC | AB | QC | MB | SK | NB | NS | PE | NL | OTHER
  first_time_buyer?: boolean;
  toronto?: boolean;
  new_build?: boolean; // new build → 30yr insured amortization w/ first-time buyer
  rental_income_monthly?: number; // gross monthly rent (investment property)
  rental_offset_rate?: number; // fraction of rent counted (add-back), e.g. 0.5
};

export type QualificationResult = {
  rules_version: string;
  qualifying_rate: number;
  max_monthly_payment: number;
  gds_limited_payment: number;
  tds_limited_payment: number;
  max_mortgage: number;
  is_estimate: boolean;
  amortization_years: number;
  rental_income_monthly: number | null;
  rental_offset_rate: number | null;
  counted_rental_income: number | null;
  down_payment: number | null;
  purchase_price: number | null;
  ltv: number | null;
  insured: boolean | null;
  cmhc_premium_rate: number | null;
  cmhc_premium: number | null;
  total_mortgage: number | null;
  min_down_payment: number | null;
  insurance_eligible: boolean | null;
  credit_score: number | null;
  credit_band: string | null;
  credit_source: string | null;
  province: string | null;
  land_transfer_tax: number | null;
  ltt_rebate: number | null;
  closing_costs: Record<string, number> | null;
  total_closing_costs: number | null;
  cash_to_close: number | null;
  notes: string[];
};

async function apiPostAuth<T>(path: string, body: unknown): Promise<T | null> {
  try {
    const res = await fetch(`${API_URL}${path}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        ...(await authHeader()),
      },
      body: JSON.stringify(body),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

async function apiDelete(path: string): Promise<boolean> {
  try {
    const res = await fetch(`${API_URL}${path}`, {
      method: "DELETE",
      headers: { ...(await authHeader()) },
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function apiPatch<T>(path: string, body: unknown): Promise<T | null> {
  try {
    const res = await fetch(`${API_URL}${path}`, {
      method: "PATCH",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        ...(await authHeader()),
      },
      body: JSON.stringify(body),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

async function apiPut<T>(path: string, body: unknown): Promise<T | null> {
  try {
    const res = await fetch(`${API_URL}${path}`, {
      method: "PUT",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        ...(await authHeader()),
      },
      body: JSON.stringify(body),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export const api = {
  getSiteBlocks: (orgId: string) =>
    apiGet<SiteBlock[]>(`/v1/orgs/${orgId}/site/blocks`, [], { auth: true }),

  createSiteBlock: (orgId: string, data: { kind: SiteBlockKind; data: Record<string, unknown> }) =>
    apiPostAuth<SiteBlock>(`/v1/orgs/${orgId}/site/blocks`, data),

  updateSiteBlock: (
    orgId: string,
    id: string,
    data: { data?: Record<string, unknown>; visible?: boolean },
  ) => apiPatch<SiteBlock>(`/v1/orgs/${orgId}/site/blocks/${id}`, data),

  deleteSiteBlock: (orgId: string, id: string) =>
    apiDelete(`/v1/orgs/${orgId}/site/blocks/${id}`),

  reorderSiteBlocks: (orgId: string, ids: string[]) =>
    apiPostAuth<SiteBlock[]>(`/v1/orgs/${orgId}/site/blocks/reorder`, { ids }),

  getTenantBlocks: (key: string) =>
    apiGet<SiteBlock[]>(`/v1/tenants/by-key/${encodeURIComponent(key)}/site-blocks`, [], {}),

  // --- Visual builder (Puck) pages (multi-page) ---
  getSitePage: (orgId: string, slug = "home") =>
    apiGet<SitePage | null>(`/v1/orgs/${orgId}/site/page?slug=${encodeURIComponent(slug)}`, null, { auth: true }),
  saveSitePage: (orgId: string, slug: string, data: { data: Record<string, unknown>; title?: string; published?: boolean }) =>
    apiPut<SitePage>(`/v1/orgs/${orgId}/site/page?slug=${encodeURIComponent(slug)}`, data),
  listSitePages: (orgId: string) =>
    apiGet<SitePageRow[]>(`/v1/orgs/${orgId}/site/pages`, [], { auth: true }),
  createSitePage: (orgId: string, data: { title: string; slug?: string }) =>
    apiPostAuth<SitePage>(`/v1/orgs/${orgId}/site/pages`, data),
  deleteSitePage: (orgId: string, id: string) =>
    apiDelete(`/v1/orgs/${orgId}/site/pages/${id}`),

  getMySitePage: (slug = "home") =>
    apiGet<SitePage | null>(`/v1/users/me/site/page?slug=${encodeURIComponent(slug)}`, null, { auth: true }),
  saveMySitePage: (slug: string, data: { data: Record<string, unknown>; title?: string; published?: boolean }) =>
    apiPut<SitePage>(`/v1/users/me/site/page?slug=${encodeURIComponent(slug)}`, data),
  listMySitePages: () =>
    apiGet<SitePageRow[]>(`/v1/users/me/site/pages`, [], { auth: true }),
  createMySitePage: (data: { title: string; slug?: string }) =>
    apiPostAuth<SitePage>(`/v1/users/me/site/pages`, data),
  deleteMySitePage: (id: string) =>
    apiDelete(`/v1/users/me/site/pages/${id}`),

  // Public
  getTenantPage: (key: string) =>
    apiGet<SitePage | null>(`/v1/tenants/by-key/${encodeURIComponent(key)}/page`, null, {}),
  getTenantPageBySlug: (key: string, slug: string) =>
    apiGet<SitePage | null>(`/v1/tenants/by-key/${encodeURIComponent(key)}/pages/${encodeURIComponent(slug)}`, null, {}),
  listTenantPages: (key: string) =>
    apiGet<SitePageRow[]>(`/v1/tenants/by-key/${encodeURIComponent(key)}/pages`, [], {}),
  getTenantAgentPage: (key: string, slug: string) =>
    apiGet<SitePage | null>(
      `/v1/tenants/by-key/${encodeURIComponent(key)}/team/${encodeURIComponent(slug)}/page`, null, {},
    ),
  getTenantAgentPageBySlug: (key: string, agent: string, pageSlug: string) =>
    apiGet<SitePage | null>(
      `/v1/tenants/by-key/${encodeURIComponent(key)}/team/${encodeURIComponent(agent)}/pages/${encodeURIComponent(pageSlug)}`, null, {},
    ),
  listTenantAgentPages: (key: string, agent: string) =>
    apiGet<SitePageRow[]>(
      `/v1/tenants/by-key/${encodeURIComponent(key)}/team/${encodeURIComponent(agent)}/pages`, [], {},
    ),

  // --- Individual agent site (the agent edits their own blocks) ---
  getMySiteBlocks: () =>
    apiGet<SiteBlock[]>(`/v1/users/me/site/blocks`, [], { auth: true }),
  createMySiteBlock: (data: { kind: SiteBlockKind; data: Record<string, unknown> }) =>
    apiPostAuth<SiteBlock>(`/v1/users/me/site/blocks`, data),
  updateMySiteBlock: (id: string, data: { data?: Record<string, unknown>; visible?: boolean }) =>
    apiPatch<SiteBlock>(`/v1/users/me/site/blocks/${id}`, data),
  deleteMySiteBlock: (id: string) => apiDelete(`/v1/users/me/site/blocks/${id}`),
  reorderMySiteBlocks: (ids: string[]) =>
    apiPostAuth<SiteBlock[]>(`/v1/users/me/site/blocks/reorder`, { ids }),

  // Map a hostname to a brokerage site or an agent's own-domain site.
  resolveHost: (key: string) =>
    apiGet<HostResolve | null>(`/v1/tenants/resolve/${encodeURIComponent(key)}`, null, {}),

  getTenantTeam: (key: string) =>
    apiGet<AgentSiteCard[]>(`/v1/tenants/by-key/${encodeURIComponent(key)}/team`, [], {}),
  getTenantAgentSite: (key: string, slug: string) =>
    apiGet<AgentSite | null>(
      `/v1/tenants/by-key/${encodeURIComponent(key)}/team/${encodeURIComponent(slug)}`,
      null, {},
    ),

  // --- Blog ---
  getBlogPosts: (orgId: string) =>
    apiGet<BlogPostRow[]>(`/v1/orgs/${orgId}/blog/posts`, [], { auth: true }),

  getBlogPost: (orgId: string, id: string) =>
    apiGet<BlogPost | null>(`/v1/orgs/${orgId}/blog/posts/${id}`, null, { auth: true }),

  createBlogPost: (orgId: string, data: { title: string; excerpt?: string; body?: string; data?: Record<string, unknown> | null; published?: boolean }) =>
    apiPostAuth<BlogPost>(`/v1/orgs/${orgId}/blog/posts`, data),

  updateBlogPost: (
    orgId: string,
    id: string,
    data: { title?: string; excerpt?: string; body?: string; data?: Record<string, unknown> | null; published?: boolean },
  ) => apiPatch<BlogPost>(`/v1/orgs/${orgId}/blog/posts/${id}`, data),

  deleteBlogPost: (orgId: string, id: string) =>
    apiDelete(`/v1/orgs/${orgId}/blog/posts/${id}`),

  getTenantBlog: (key: string) =>
    apiGet<BlogPostRow[]>(`/v1/tenants/by-key/${encodeURIComponent(key)}/blog`, [], {}),

  getTenantBlogPost: (key: string, slug: string) =>
    apiGet<BlogPost | null>(
      `/v1/tenants/by-key/${encodeURIComponent(key)}/blog/${encodeURIComponent(slug)}`,
      null, {},
    ),

  getTenantByKey: (key: string) =>
    apiGet<Tenant | null>(`/v1/tenants/by-key/${encodeURIComponent(key)}`, null),

  getDashboardStats: (orgId: string) =>
    apiGet<DashboardStats>(
      `/v1/orgs/${orgId}/dashboard`,
      { leads: 0, contacts: 0, open_deals: 0, open_tasks: 0 },
      { auth: true },
    ),

  getRecentActivities: (orgId: string, limit = 8) =>
    apiGet<ActivityFeedRow[]>(
      `/v1/orgs/${orgId}/activities?limit=${limit}`,
      [],
      { auth: true },
    ),

  createLead: (
    orgId: string,
    lead: {
      name: string;
      email?: string;
      phone?: string;
      message?: string;
      source?: string;
      co_applicants?: CoApplicantInput[];
      co_name?: string;
      co_email?: string;
      co_phone?: string;
    },
  ) =>
    apiPost<{ id: string }>(`/v1/orgs/${orgId}/leads`, {
      source: "website",
      ...lead,
    }),

  getDeals: (orgId: string) =>
    apiGet<Deal[]>(`/v1/orgs/${orgId}/deals`, [], { auth: true }),

  updateDealStage: (orgId: string, dealId: string, stage: string) =>
    apiPatch<Deal>(`/v1/orgs/${orgId}/deals/${dealId}`, { stage }),

  updateDealDetails: (orgId: string, dealId: string, data: DealDetailsUpdate) =>
    apiPatch<Deal>(`/v1/orgs/${orgId}/deals/${dealId}/details`, data),

  createDeal: (orgId: string, data: DealCreateInput) =>
    apiPostAuth<Deal>(`/v1/orgs/${orgId}/deals`, data),

  getLeads: (orgId: string, status?: string, unassigned?: boolean) => {
    const qs = new URLSearchParams();
    if (status) qs.set("status", status);
    if (unassigned) qs.set("unassigned", "true");
    const q = qs.toString();
    return apiGet<Lead[]>(`/v1/orgs/${orgId}/leads${q ? `?${q}` : ""}`, [], { auth: true });
  },

  updateLeadStatus: (orgId: string, leadId: string, status: string) =>
    apiPatch<Lead>(`/v1/orgs/${orgId}/leads/${leadId}`, { status }),

  assignLead: (orgId: string, leadId: string, assigneeId: string | null) =>
    apiPatch<Lead>(`/v1/orgs/${orgId}/leads/${leadId}/assign`, { assignee_id: assigneeId }),

  getUsers: (orgId: string) =>
    apiGet<OrgUser[]>(`/v1/orgs/${orgId}/users`, [], { auth: true }),

  createUser: (
    orgId: string,
    data: { name: string; email: string; role: string; nmls_id?: string },
  ) =>
    apiPostAuth<OrgUser & { invite_link: string }>(`/v1/orgs/${orgId}/users`, data),

  acceptInvite: (token: string, password: string) =>
    apiPost<{ access_token: string }>(`/v1/auth/accept-invite`, { token, password }),

  convertLead: (orgId: string, leadId: string) =>
    apiPostAuth<{ contact_id: string; deal_id: string | null }>(
      `/v1/orgs/${orgId}/leads/${leadId}/convert`,
      {},
    ),

  getContacts: (orgId: string) =>
    apiGet<ContactRow[]>(`/v1/orgs/${orgId}/contacts`, [], { auth: true }),

  createContact: (
    orgId: string,
    data: { first_name: string; last_name?: string; email?: string; phone?: string; owner_id?: string },
  ) => apiPostAuth<ContactRow>(`/v1/orgs/${orgId}/contacts`, data),

  getContact: (orgId: string, contactId: string) =>
    apiGet<ContactDetail | null>(
      `/v1/orgs/${orgId}/contacts/${contactId}`,
      null,
      { auth: true },
    ),

  addActivity: (orgId: string, contactId: string, type: string, body: string) =>
    apiPostAuth<Activity>(`/v1/orgs/${orgId}/contacts/${contactId}/activities`, {
      type,
      body,
    }),

  sendContactEmail: (orgId: string, contactId: string, subject: string, body: string) =>
    apiPostAuth<Activity>(`/v1/orgs/${orgId}/contacts/${contactId}/email`, {
      subject,
      body,
    }),

  getTemplates: (orgId: string) =>
    apiGet<EmailTemplate[]>(`/v1/orgs/${orgId}/templates`, [], { auth: true }),

  createTemplate: (orgId: string, data: { name: string; subject: string; body: string }) =>
    apiPostAuth<EmailTemplate>(`/v1/orgs/${orgId}/templates`, data),

  updateTemplate: (
    orgId: string,
    id: string,
    data: { name: string; subject: string; body: string },
  ) => apiPatch<EmailTemplate>(`/v1/orgs/${orgId}/templates/${id}`, data),

  deleteTemplate: (orgId: string, id: string) =>
    apiDelete(`/v1/orgs/${orgId}/templates/${id}`),

  // --- Lenders (brokerage-managed list) ---
  getLenders: (orgId: string) =>
    apiGet<Lender[]>(`/v1/orgs/${orgId}/lenders`, [], { auth: true }),

  createLender: (orgId: string, name: string) =>
    apiPostAuth<Lender>(`/v1/orgs/${orgId}/lenders`, { name }),

  deleteLender: (orgId: string, id: string) =>
    apiDelete(`/v1/orgs/${orgId}/lenders/${id}`),

  // --- Generic brokerage option lists (deal_product, …) ---
  getOptions: (orgId: string, kind: string) =>
    apiGet<OrgOption[]>(`/v1/orgs/${orgId}/options/${kind}`, [], { auth: true }),

  createOption: (orgId: string, kind: string, name: string) =>
    apiPostAuth<OrgOption>(`/v1/orgs/${orgId}/options/${kind}`, { name }),

  deleteOption: (orgId: string, kind: string, id: string) =>
    apiDelete(`/v1/orgs/${orgId}/options/${kind}/${id}`),

  previewEmail: (
    orgId: string,
    data: { subject: string; body: string; signature?: string },
  ) => apiPostAuth<{ subject: string; html: string }>(`/v1/orgs/${orgId}/email/preview`, data),

  getSequences: (orgId: string) =>
    apiGet<SequenceSummary[]>(`/v1/orgs/${orgId}/sequences`, [], { auth: true }),

  getSequence: (orgId: string, id: string) =>
    apiGet<SequenceDetail | null>(`/v1/orgs/${orgId}/sequences/${id}`, null, { auth: true }),

  createSequence: (orgId: string, data: SequenceSavePayload) =>
    apiPostAuth<SequenceDetail>(`/v1/orgs/${orgId}/sequences`, data),

  updateSequence: (orgId: string, id: string, data: SequenceSavePayload) =>
    apiPatch<SequenceDetail>(`/v1/orgs/${orgId}/sequences/${id}`, data),

  deleteSequence: (orgId: string, id: string) =>
    apiDelete(`/v1/orgs/${orgId}/sequences/${id}`),

  getEnrollments: (orgId: string, contactId: string) =>
    apiGet<Enrollment[]>(`/v1/orgs/${orgId}/contacts/${contactId}/enrollments`, [], {
      auth: true,
    }),

  enrollContact: (orgId: string, contactId: string, sequenceId: string) =>
    apiPostAuth<Enrollment>(`/v1/orgs/${orgId}/contacts/${contactId}/enrollments`, {
      sequence_id: sequenceId,
    }),

  updateContact: (
    orgId: string,
    contactId: string,
    data: {
      first_name: string;
      last_name?: string;
      email: string;
      phone: string;
      address: string;
    },
  ) => apiPatch<ContactRow>(`/v1/orgs/${orgId}/contacts/${contactId}`, data),

  getTasks: (orgId: string, status = "open") =>
    apiGet<Task[]>(`/v1/orgs/${orgId}/tasks?status=${status}`, [], { auth: true }),

  createTask: (
    orgId: string,
    data: { title: string; due_at?: string | null; contact_id?: string | null },
  ) => apiPostAuth<Task>(`/v1/orgs/${orgId}/tasks`, data),

  updateTask: (
    orgId: string,
    taskId: string,
    data: { done?: boolean; title?: string; due_at?: string },
  ) => apiPatch<Task>(`/v1/orgs/${orgId}/tasks/${taskId}`, data),

  deleteTask: (orgId: string, taskId: string) =>
    apiDelete(`/v1/orgs/${orgId}/tasks/${taskId}`),

  qualify: (input: QualificationInput) =>
    apiPost<QualificationResult>(`/v1/qualify`, input),

  getSegments: () =>
    apiGet<SegmentCatalog>(`/v1/segments`, { categories: {}, segments: [] }, {}),

  calcPayment: (input: PaymentInput) =>
    apiPost<PaymentResult>(`/v1/calc/payment`, input),

  calcAmortization: (input: PaymentInput & { extra_payment?: number }) =>
    apiPost<AmortizationResult>(`/v1/calc/amortization`, input),

  calcPrepaymentPenalty: (input: {
    balance: number;
    annual_rate: number;
    months_remaining: number;
    rate_type: string;
    comparison_rate?: number | null;
  }) => apiPost<PrepaymentPenaltyResult>(`/v1/calc/prepayment-penalty`, input),

  calcLandTransfer: (input: {
    price: number;
    province?: string;
    first_time_buyer?: boolean;
    toronto?: boolean;
  }) => apiPost<LandTransferResult>(`/v1/calc/land-transfer-tax`, input),

  calcDscr: (input: {
    noi: number;
    annual_rate: number;
    amortization_years: number;
    loan_amount?: number | null;
    min_dscr: number;
  }) => apiPost<DscrResult>(`/v1/calc/dscr`, input),

  calcLtv: (input: { property_value: number; max_ltv: number; existing_debt?: number }) =>
    apiPost<LtvResult>(`/v1/calc/ltv`, input),

  calcRefinance: (input: {
    balance: number; current_rate: number; remaining_amortization_years: number;
    new_rate: number; new_amortization_years: number; extra_funds?: number;
    penalty?: number; costs?: number; property_value?: number; frequency?: string;
  }) => apiPost<RefinanceResult>(`/v1/calc/refinance`, input),

  calcRenewal: (input: {
    balance: number; remaining_amortization_years: number; term_years: number;
    offer_rate: number; market_rate?: number; frequency?: string;
  }) => apiPost<RenewalResult>(`/v1/calc/renewal`, input),

  calcGstRebate: (input: { price: number; province?: string; first_time_buyer?: boolean }) =>
    apiPost<GstRebateResult>(`/v1/calc/gst-hst-rebate`, input),

  calcBridge: (input: { amount: number; annual_rate: number; days: number; admin_fee?: number }) =>
    apiPost<BridgeResult>(`/v1/calc/bridge`, input),

  calcRentalCashflow: (input: {
    purchase_price: number; down_payment: number; monthly_rent: number;
    mortgage_rate?: number; amortization_years?: number; vacancy_rate?: number;
    operating_costs_monthly?: number; closing_costs?: number;
  }) => apiPost<RentalCashflowResult>(`/v1/calc/rental-cashflow`, input),

  calcRentVsBuy: (input: {
    monthly_rent: number; home_price: number; down_payment: number;
    mortgage_rate?: number; amortization_years?: number; horizon_years: number;
    rent_growth?: number; appreciation?: number; investment_return?: number;
    property_tax_monthly?: number; maintenance_monthly?: number; condo_fees_monthly?: number;
    closing_costs?: number; selling_cost_pct?: number;
  }) => apiPost<RentVsBuyResult>(`/v1/calc/rent-vs-buy`, input),

  calcClosingCosts: (input: {
    price: number; down_payment: number; province?: string;
    first_time_buyer?: boolean; toronto?: boolean; amortization_years?: number;
  }) => apiPost<ClosingCostsResult>(`/v1/calc/closing-costs`, input),
  // (amortization_years feeds the CMHC 30-yr premium surcharge)

  getDocuments: (orgId: string, contactId: string) =>
    apiGet<Document[]>(`/v1/orgs/${orgId}/contacts/${contactId}/documents`, [], {
      auth: true,
    }),

  uploadDocument: async (
    orgId: string,
    contactId: string,
    formData: FormData,
  ): Promise<Document | null> => {
    try {
      const res = await fetch(
        `${API_URL}/v1/orgs/${orgId}/contacts/${contactId}/documents`,
        { method: "POST", headers: { ...(await authHeader()) }, body: formData },
      );
      if (!res.ok) return null;
      return (await res.json()) as Document;
    } catch {
      return null;
    }
  },

  // --- applicants on a deal (agent) ---
  getApplicants: (orgId: string, dealId: string) =>
    apiGet<Applicant[]>(`/v1/orgs/${orgId}/deals/${dealId}/applicants`, [], { auth: true }),

  addApplicant: (
    orgId: string,
    dealId: string,
    data: {
      contact_id?: string;
      first_name?: string;
      last_name?: string;
      email?: string;
      phone?: string;
      role: string;
    },
  ) => apiPostAuth<Applicant>(`/v1/orgs/${orgId}/deals/${dealId}/applicants`, data),

  updateApplicant: (
    orgId: string,
    dealId: string,
    applicantId: string,
    data: { role?: string; make_primary?: boolean },
  ) => apiPatch<Applicant>(`/v1/orgs/${orgId}/deals/${dealId}/applicants/${applicantId}`, data),

  removeApplicant: (orgId: string, dealId: string, applicantId: string) =>
    apiDelete(`/v1/orgs/${orgId}/deals/${dealId}/applicants/${applicantId}`),

  // --- document checklist (agent) ---
  getChecklist: (orgId: string, dealId: string) =>
    apiGet<ChecklistItem[]>(`/v1/orgs/${orgId}/deals/${dealId}/checklist`, [], { auth: true }),

  addChecklistItem: (
    orgId: string,
    dealId: string,
    data: { label: string; doc_type: string; required: boolean; applicant_contact_id?: string | null },
  ) => apiPostAuth<ChecklistItem>(`/v1/orgs/${orgId}/deals/${dealId}/checklist`, data),

  seedChecklist: (orgId: string, dealId: string, applicantContactId?: string) =>
    apiPostAuth<ChecklistItem[]>(
      `/v1/orgs/${orgId}/deals/${dealId}/checklist/seed${applicantContactId ? `?applicant_contact_id=${encodeURIComponent(applicantContactId)}` : ""}`,
      {},
    ),

  deleteChecklistItem: (orgId: string, dealId: string, itemId: string) =>
    apiDelete(`/v1/orgs/${orgId}/deals/${dealId}/checklist/${itemId}`),

  getPortalLink: (orgId: string, contactId: string) =>
    apiGet<{ token: string }>(
      `/v1/orgs/${orgId}/contacts/${contactId}/portal-link`,
      { token: "" },
      { auth: true },
    ),

  // --- client portal (email magic-link + short-lived session) ---
  getPortalInfo: (token: string) =>
    apiGet<{ org_name: string; email_masked: string | null; has_email: boolean } | null>(
      `/v1/portal/${token}/info`,
      null,
    ),

  requestPortalLink: async (token: string): Promise<boolean> => {
    const res = await apiPost<{ ok: boolean }>(`/v1/portal/${token}/request-link`, {});
    return res !== null;
  },

  verifyPortal: (code: string) =>
    apiPost<{ session_token: string; contact_first_name: string }>(`/v1/portal/verify`, { code }),

  getPortalMe: async (session: string): Promise<PortalView | null> => {
    try {
      const res = await fetch(`${API_URL}/v1/portal/me`, {
        headers: { authorization: `Bearer ${session}` },
        cache: "no-store",
      });
      if (!res.ok) return null;
      return (await res.json()) as PortalView;
    } catch {
      return null;
    }
  },

  portalUpload: async (session: string, itemId: string, formData: FormData): Promise<ChecklistItem | null> => {
    try {
      const res = await fetch(`${API_URL}/v1/portal/checklist/${itemId}/upload`, {
        method: "POST",
        headers: { authorization: `Bearer ${session}` },
        body: formData,
      });
      if (!res.ok) return null;
      return (await res.json()) as ChecklistItem;
    } catch {
      return null;
    }
  },

  confirmDocument: (orgId: string, docId: string, extracted: Record<string, unknown>) =>
    apiPatch<Document>(`/v1/orgs/${orgId}/documents/${docId}`, { extracted }),

  getMeetings: (orgId: string, contactId: string) =>
    apiGet<Meeting[]>(`/v1/orgs/${orgId}/contacts/${contactId}/meetings`, [], { auth: true }),

  getOrgMeetings: (orgId: string, scope = "upcoming") =>
    apiGet<MeetingRow[]>(`/v1/orgs/${orgId}/meetings?scope=${scope}`, [], { auth: true }),

  updateMeeting: (
    orgId: string,
    meetingId: string,
    data: { title?: string; start_at?: string; duration_minutes?: number; location?: string },
  ) => apiPatch<Meeting>(`/v1/orgs/${orgId}/meetings/${meetingId}`, data),

  createMeeting: (
    orgId: string,
    contactId: string,
    data: {
      title: string;
      start_at: string;
      duration_minutes: number;
      location?: string;
      notes?: string;
      repeat?: string;
      occurrences?: number;
      attendees?: { name?: string; email: string }[];
    },
  ) => apiPostAuth<Meeting>(`/v1/orgs/${orgId}/contacts/${contactId}/meetings`, data),

  deleteMeeting: (orgId: string, meetingId: string) =>
    apiDelete(`/v1/orgs/${orgId}/meetings/${meetingId}`),

  getAudit: (
    orgId: string,
    opts: { action?: string; actorId?: string; limit?: number; offset?: number } = {},
  ) => {
    const q = new URLSearchParams();
    if (opts.action) q.set("action", opts.action);
    if (opts.actorId) q.set("actor_id", opts.actorId);
    q.set("limit", String(opts.limit ?? 50));
    q.set("offset", String(opts.offset ?? 0));
    return apiGet<AuditPage>(
      `/v1/orgs/${orgId}/audit?${q.toString()}`,
      { items: [], total: 0, actions: [] },
      { auth: true },
    );
  },

  getAuditCsv: async (
    orgId: string,
    opts: { action?: string; actorId?: string } = {},
  ): Promise<string | null> => {
    const q = new URLSearchParams();
    if (opts.action) q.set("action", opts.action);
    if (opts.actorId) q.set("actor_id", opts.actorId);
    try {
      const res = await fetch(`${API_URL}/v1/orgs/${orgId}/audit.csv?${q.toString()}`, {
        headers: { accept: "text/csv", ...(await authHeader()) },
        cache: "no-store",
      });
      if (!res.ok) return null;
      return await res.text();
    } catch {
      return null;
    }
  },

  getReports: (orgId: string) =>
    apiGet<Reports>(
      `/v1/orgs/${orgId}/reports`,
      {
        open_pipeline_value: 0,
        funded_count: 0,
        funded_volume: 0,
        lead_count: 0,
        converted_count: 0,
        conversion_rate: 0,
        commission_rate: 0.01,
        estimated_commission: 0,
        pipeline_commission: 0,
        pipeline: [],
        sources: [],
        funded_by_month: [],
      },
      { auth: true },
    ),

  getWebhookInfo: (orgId: string) =>
    apiGet<{ url: string; token: string }>(
      `/v1/orgs/${orgId}/webhook-info`,
      { url: "", token: "" },
      { auth: true },
    ),

  getSite: (orgId: string) =>
    apiGet<SiteContent>(
      `/v1/orgs/${orgId}/site`,
      {
        site_headline: null, site_subheadline: null, site_about: null, site_cta: null,
        has_logo: false, has_person_image: false,
      },
      { auth: true },
    ),

  updateSite: (orgId: string, data: Partial<SiteContent>) =>
    apiPatch<SiteContent>(`/v1/orgs/${orgId}/site`, data),

  uploadSiteLogo: async (orgId: string, formData: FormData): Promise<boolean> => {
    try {
      const res = await fetch(`${API_URL}/v1/orgs/${orgId}/site/logo`, {
        method: "POST",
        headers: { ...(await authHeader()) },
        body: formData,
      });
      return res.ok;
    } catch {
      return false;
    }
  },

  deleteSiteLogo: (orgId: string) => apiDelete(`/v1/orgs/${orgId}/site/logo`),

  uploadPersonImage: async (orgId: string, formData: FormData): Promise<boolean> => {
    try {
      const res = await fetch(`${API_URL}/v1/orgs/${orgId}/site/person-image`, {
        method: "POST",
        headers: { ...(await authHeader()) },
        body: formData,
      });
      return res.ok;
    } catch {
      return false;
    }
  },

  deletePersonImage: (orgId: string) => apiDelete(`/v1/orgs/${orgId}/site/person-image`),

  getMyProfile: () =>
    apiGet<AgentProfile | null>(`/v1/users/me/profile`, null, { auth: true }),

  updateMyProfile: (data: Partial<Omit<AgentProfile, "email" | "has_photo" | "branding_enabled">>) =>
    apiPatch<AgentProfile>(`/v1/users/me/profile`, data),

  uploadMyPhoto: async (formData: FormData): Promise<boolean> => {
    try {
      const res = await fetch(`${API_URL}/v1/users/me/photo`, {
        method: "POST",
        headers: { ...(await authHeader()) },
        body: formData,
      });
      return res.ok;
    } catch {
      return false;
    }
  },

  deleteMyPhoto: () => apiDelete(`/v1/users/me/photo`),

  getOrgSettings: (orgId: string) =>
    apiGet<OrgSettings>(
      `/v1/orgs/${orgId}/settings`,
      {
        name: "",
        slug: "",
        custom_domain: null,
        timezone: "America/Toronto",
        work_start_hour: 9,
        work_end_hour: 17,
        slot_minutes: 30,
        workdays: "0,1,2,3,4",
        reminder_lead_minutes: 60,
        commission_rate: 0.01,
        legal_name: null,
        license_number: null,
        province: null,
        allow_agent_branding: true,
        agent_data_scope: "own",
        theme: null,
        email_signature: null,
        social_website: null,
        social_linkedin: null,
        social_facebook: null,
        social_instagram: null,
        social_twitter: null,
      },
      { auth: true },
    ),

  updateOrgSettings: (orgId: string, data: Partial<OrgSettings>) =>
    apiPatch<OrgSettings>(`/v1/orgs/${orgId}/settings`, data),

  getAvailabilityBlocks: (orgId: string) =>
    apiGet<AvailabilityBlock[]>(`/v1/orgs/${orgId}/availability/blocks`, [], { auth: true }),

  addAvailabilityBlock: (
    orgId: string,
    data: { day: string; start_minute?: number; end_minute?: number; note?: string },
  ) => apiPostAuth<AvailabilityBlock>(`/v1/orgs/${orgId}/availability/blocks`, data),

  removeAvailabilityBlock: (orgId: string, blockId: string) =>
    apiDelete(`/v1/orgs/${orgId}/availability/blocks/${blockId}`),

  getCalendarFeed: (orgId: string) =>
    apiGet<{ url: string; timezone: string }>(
      `/v1/orgs/${orgId}/calendar-feed`,
      { url: "", timezone: "America/Toronto" },
      { auth: true },
    ),

  getBookingSlots: (orgId: string, days = 7) =>
    apiGet<{ timezone: string; slots: string[] }>(
      `/v1/orgs/${orgId}/booking/slots?days=${days}`,
      { timezone: "America/Toronto", slots: [] },
    ),

  book: (
    orgId: string,
    data: {
      name: string;
      email: string;
      phone?: string;
      start_at: string;
      title?: string;
      co_name?: string;
      co_email?: string;
      co_phone?: string;
    },
  ) => apiPost<{ meeting_id: string; start_at: string }>(`/v1/orgs/${orgId}/booking`, data),

  getDealIncome: (orgId: string, dealId: string) =>
    apiGet<{
      combined_annual_income: number;
      borrower_count: number;
      breakdown: {
        contact_id: string;
        name: string;
        role: string;
        annual_income: number | null;
        source: string | null;
        counted: boolean;
      }[];
    }>(
      `/v1/orgs/${orgId}/deals/${dealId}/income`,
      { combined_annual_income: 0, borrower_count: 0, breakdown: [] },
      { auth: true },
    ),

  getContactIncome: (orgId: string, contactId: string) =>
    apiGet<{ annual_income: number | null; source: string | null }>(
      `/v1/orgs/${orgId}/contacts/${contactId}/income`,
      { annual_income: null, source: null },
      { auth: true },
    ),

  // --- auth ---
  login: (email: string, password: string) =>
    apiPost<{ access_token: string }>(`/v1/auth/login`, { email, password }),

  register: (organization_name: string, email: string, password: string, name?: string) =>
    apiPost<{ access_token: string }>(`/v1/auth/register`, {
      organization_name,
      email,
      password,
      name,
    }),

  me: async (token: string): Promise<Me | null> => {
    try {
      const res = await fetch(`${API_URL}/v1/auth/me`, {
        headers: { accept: "application/json", authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      if (!res.ok) return null;
      return (await res.json()) as Me;
    } catch {
      return null;
    }
  },

  // --- Platform operator (cross-tenant) ---
  getPlatformOrgs: () =>
    apiGet<PlatformOrg[]>(`/v1/platform/orgs`, [], { auth: true }),

  createPlatformOrg: (data: { name: string; owner_email?: string; owner_name?: string }) =>
    apiPostAuth<{ id: string; name: string; slug: string; owner_invite_link: string | null }>(
      `/v1/platform/orgs`,
      data,
    ),

  impersonateOrg: (orgId: string) =>
    apiPostAuth<{
      access_token: string;
      organization_id: string;
      organization_name: string;
      acting_as_email: string;
    }>(`/v1/platform/orgs/${orgId}/impersonate`, {}),
};
