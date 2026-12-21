import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Category, EventItem, ExpenseRow } from "@/lib/types";

export async function getLookups(supabase: SupabaseClient, includeInactive = false) {
  let cq = supabase.from("categories").select("*").order("sort_order").order("name");
  let eq = supabase.from("events").select("*").order("event_date", { ascending: false, nullsFirst: false }).order("name");
  if (!includeInactive) {
    cq = cq.eq("active", true);
    eq = eq.eq("active", true);
  }
  const [{ data: categories }, { data: events }] = await Promise.all([cq, eq]);
  return { categories: (categories ?? []) as Category[], events: (events ?? []) as EventItem[] };
}

export type ExpenseFilters = {
  q?: string;
  status?: string;
  category?: string;
  event?: string; // uuid | "none" | "any"
  method?: string; // spend method
  paid_via?: string; // reimbursement method
  member?: string;
  vendor?: string;
  payee?: string;
  from?: string;
  to?: string;
  min?: string;
  max?: string;
  sort?: string;
  page?: string;
  /** Expense open in the side panel; not a filter. */
  view?: string;
};

export const SORTS: Record<string, { column: string; ascending: boolean; label: string }> = {
  newest: { column: "submitted_at", ascending: false, label: "Newest submitted" },
  oldest: { column: "submitted_at", ascending: true, label: "Oldest submitted" },
  date_desc: { column: "expense_date", ascending: false, label: "Expense date ↓" },
  date_asc: { column: "expense_date", ascending: true, label: "Expense date ↑" },
  amount_desc: { column: "amount", ascending: false, label: "Amount: high to low" },
  amount_asc: { column: "amount", ascending: true, label: "Amount: low to high" },
};

const UUID = /^[0-9a-f-]{36}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const STATUSES = ["submitted", "approved", "rejected", "reimbursed", "withdrawn"];

/** Apply search/filter params to a query on the expense_list view. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function applyFilters<Q extends { [k: string]: any }>(query: Q, f: ExpenseFilters): Q {
  let q = query as any; // eslint-disable-line @typescript-eslint/no-explicit-any
  const term = f.q?.trim().replace(/[%,()*\\]/g, " ").slice(0, 80);
  if (term) {
    const like = `%${term}%`;
    const refNum = term.replace(/^exp-?/i, "");
    const parts = [
      `title.ilike.${like}`,
      `description.ilike.${like}`,
      `member_name.ilike.${like}`,
      `category_name.ilike.${like}`,
      `event_name.ilike.${like}`,
      `vendor_name.ilike.${like}`,
      `reimbursement_reference.ilike.${like}`,
    ];
    if (/^\d+$/.test(refNum)) parts.push(`ref_no.eq.${Number(refNum)}`);
    q = q.or(parts.join(","));
  }
  const statuses = (f.status || "").split(",").filter((s) => STATUSES.includes(s));
  if (statuses.length) q = q.in("status", statuses);
  if (f.category && UUID.test(f.category)) q = q.eq("category_id", f.category);
  if (f.event === "none") q = q.is("event_id", null);
  else if (f.event === "any") q = q.not("event_id", "is", null);
  else if (f.event && UUID.test(f.event)) q = q.eq("event_id", f.event);
  if (f.method === "cash" || f.method === "upi") q = q.eq("payment_method", f.method);
  if (f.paid_via && ["cash", "upi", "bank_transfer"].includes(f.paid_via)) q = q.eq("reimbursement_method", f.paid_via);
  if (f.member && UUID.test(f.member)) q = q.eq("user_id", f.member);
  if (f.vendor && UUID.test(f.vendor)) q = q.eq("vendor_id", f.vendor);
  if (f.payee === "self" || f.payee === "vendor") q = q.eq("payee", f.payee);
  if (f.from && DAY.test(f.from)) q = q.gte("expense_date", f.from);
  if (f.to && DAY.test(f.to)) q = q.lte("expense_date", f.to);
  if (f.min && Number.isFinite(Number(f.min))) q = q.gte("amount", Number(f.min));
  if (f.max && Number.isFinite(Number(f.max))) q = q.lte("amount", Number(f.max));
  return q as Q;
}

export function applySort<Q>(query: Q, sort?: string): Q {
  const s = SORTS[sort || "newest"] ?? SORTS.newest!;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (query as any).order(s.column, { ascending: s.ascending }).order("ref_no", { ascending: false }) as Q;
}

/** Fetch every matching row (paging past PostgREST's 1000-row cap). */
export async function fetchAllExpenses(supabase: SupabaseClient, filters: ExpenseFilters, extra?: (q: any) => any) {
  // eslint-disable-line @typescript-eslint/no-explicit-any
  const pageSize = 1000;
  const rows: ExpenseRow[] = [];
  for (let from = 0; from < 50_000; from += pageSize) {
    let q = supabase.from("expense_list").select("*");
    q = applyFilters(q, filters);
    if (extra) q = extra(q);
    q = applySort(q, filters.sort);
    const { data, error } = await q.range(from, from + pageSize - 1);
    if (error) throw error;
    rows.push(...((data ?? []) as ExpenseRow[]));
    if (!data || data.length < pageSize) break;
  }
  return rows;
}

export function sumAmount(rows: Pick<ExpenseRow, "amount">[]) {
  return rows.reduce((s, r) => s + Number(r.amount), 0);
}

/** Options for the expense form: categories the user may file in, events, vendors. */
export async function getFormOptions(supabase: SupabaseClient, profile: { id: string; role: string }) {
  const [{ categories, events }, { data: heads }, { data: vendors }] = await Promise.all([
    getLookups(supabase),
    supabase.from("category_heads").select("category_id").eq("user_id", profile.id),
    supabase.from("vendors").select("id, name, notes").eq("active", true).order("name"),
  ]);
  const mine = new Set((heads ?? []).map((h) => h.category_id as string));
  const allowed = profile.role === "approver" || profile.role === "accounts" ? categories : categories.filter((c) => mine.has(c.id));
  return { categories: allowed, events, vendors: (vendors ?? []) as { id: string; name: string; notes?: string | null }[] };
}
