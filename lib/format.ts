import type { ExpenseStatus, PayoutMethod, Role, SpendMethod } from "./types";

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
const inrShort = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });

export function money(value: number | string | null | undefined, opts: { short?: boolean } = {}) {
  const n = Number(value ?? 0);
  return (opts.short ? inrShort : inr).format(n);
}

const TZ = "Asia/Kolkata";

export function date(value: string | null | undefined) {
  if (!value) return "—";
  // Plain dates (YYYY-MM-DD) are calendar dates: don't shift them by timezone.
  const d = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(value + "T00:00:00Z") : new Date(value);
  return d.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: /^\d{4}-\d{2}-\d{2}$/.test(value) ? "UTC" : TZ,
  });
}

export function dateTime(value: string | null | undefined) {
  if (!value) return "—";
  return new Date(value).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: TZ,
  });
}

/** Today's date in India as YYYY-MM-DD. */
export function todayIST() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
}

export const STATUS_LABEL: Record<ExpenseStatus, string> = {
  submitted: "Pending approval",
  approved: "Approved · awaiting payment",
  rejected: "Rejected",
  reimbursed: "Reimbursed",
  withdrawn: "Withdrawn",
};

export const STATUS_SHORT: Record<ExpenseStatus, string> = {
  submitted: "Pending",
  approved: "Approved",
  rejected: "Rejected",
  reimbursed: "Reimbursed",
  withdrawn: "Withdrawn",
};

export const SPEND_LABEL: Record<SpendMethod, string> = { cash: "Cash", upi: "UPI" };

export const PAYOUT_LABEL: Record<PayoutMethod, string> = {
  cash: "Cash",
  upi: "UPI",
  bank_transfer: "Bank transfer",
};

export const ROLE_LABEL: Record<Role, string> = {
  member: "Category head",
  approver: "Approver",
  accounts: "Accounts",
};

export function initials(name: string) {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]!.toUpperCase())
      .join("") || "?"
  );
}

export function maskAccount(value: string | null | undefined) {
  if (!value) return "—";
  return value.length <= 4 ? value : "•••• " + value.slice(-4);
}

export function fileSize(bytes: number | null | undefined) {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** How the expense was / will be paid, for display. */
export function paidUsing(e: { payee: "self" | "vendor"; payment_method: SpendMethod | null; vendor_name?: string | null }) {
  if (e.payee === "vendor") return `Pay vendor${e.vendor_name ? ` · ${e.vendor_name}` : ""}`;
  return e.payment_method ? `${SPEND_LABEL[e.payment_method]} (reimburse)` : "—";
}

/** Current Indian financial year (Apr–Mar) as [start, end]. */
export function currentFY(today = todayIST()): [string, string] {
  const [y, m] = today.split("-").map(Number) as [number, number];
  const start = m >= 4 ? y : y - 1;
  return [`${start}-04-01`, `${start + 1}-03-31`];
}
