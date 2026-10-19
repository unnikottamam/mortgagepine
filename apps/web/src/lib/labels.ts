// Human-readable labels for backend enum values (no raw UPPER_SNAKE in the UI).

export const DEAL_STAGE_LABELS: Record<string, string> = {
  INQUIRY: "Inquiry",
  PRE_QUAL: "Pre-qualification",
  PRE_APPROVAL: "Pre-approval",
  APPLICATION: "Application",
  PROCESSING: "Processing",
  UNDERWRITING: "Underwriting",
  CONDITIONAL_APPROVAL: "Conditional approval",
  CLEAR_TO_CLOSE: "Clear to close",
  FUNDED: "Funded",
  POST_CLOSE: "Post-close",
  LOST: "Lost",
};

export const LEAD_STATUS_LABELS: Record<string, string> = {
  NEW: "New",
  CONTACTED: "Contacted",
  QUALIFIED: "Qualified",
  CONVERTED: "Converted",
  LOST: "Lost",
};

export const DOC_TYPE_LABELS: Record<string, string> = {
  PAYSTUB: "Pay stub",
  T4: "T4",
  NOA: "Notice of Assessment",
  BANK_STATEMENT: "Bank statement",
  ID: "ID",
  OTHER: "Other",
};

export const ENROLLMENT_STATUS_LABELS: Record<string, string> = {
  ACTIVE: "Active",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

export const ACTIVITY_TYPE_LABELS: Record<string, string> = {
  NOTE: "Note",
  CALL: "Call",
  EMAIL: "Email",
  SMS: "SMS",
  MEETING: "Meeting",
};

/** Fallback: "PRE_APPROVAL" -> "Pre approval". Prefer the maps above. */
export function humanize(value: string): string {
  if (!value) return "";
  const lower = value.replace(/_/g, " ").toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

export const dealStageLabel = (v: string) => DEAL_STAGE_LABELS[v] ?? humanize(v);
export const leadStatusLabel = (v: string) => LEAD_STATUS_LABELS[v] ?? humanize(v);
export const docTypeLabel = (v: string) => DOC_TYPE_LABELS[v] ?? humanize(v);
export const enrollmentStatusLabel = (v: string) => ENROLLMENT_STATUS_LABELS[v] ?? humanize(v);
export const activityTypeLabel = (v: string) => ACTIVITY_TYPE_LABELS[v] ?? humanize(v);
