import Link from "next/link";
import { BarList, MonthColumns, type BarDatum } from "@/components/Bars";
import { PageHeader, Stat } from "@/components/ui";
import { BudgetGrid } from "@/components/BudgetCards";
import { SearchSelect } from "@/components/SearchSelect";
import { getHeadedCategories, isStaff, requireProfile } from "@/lib/auth";
import { categoryBudgets, eventBudgets } from "@/lib/budgets";
import { fetchAllExpenses, getLookups, sumAmount, type ExpenseFilters } from "@/lib/data";
import { money, PAYOUT_LABEL, SPEND_LABEL } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { ExpenseRow } from "@/lib/types";

export const metadata = { title: "Reports" };

function group(rows: ExpenseRow[], keyOf: (r: ExpenseRow) => string, labelOf: (r: ExpenseRow) => string, hrefOf?: (key: string) => string): BarDatum[] {
  const map = new Map<string, BarDatum>();
  for (const r of rows) {
    const key = keyOf(r);
    const d = map.get(key) ?? { key, label: labelOf(r), value: 0, count: 0, href: hrefOf?.(key) };
    d.value += Number(r.amount);
    d.count += 1;
    map.set(key, d);
  }
  return [...map.values()].sort((a, b) => b.value - a.value);
}

function months(rows: ExpenseRow[], from?: string, to?: string) {
  const dates = rows.map((r) => r.expense_date).sort();
  const start = (from || dates[0] || new Date().toISOString().slice(0, 10)).slice(0, 7);
  const end = (to || dates[dates.length - 1] || new Date().toISOString().slice(0, 10)).slice(0, 7);
  const out: { key: string; label: string; value: number; count: number }[] = [];
  let [y, m] = start.split("-").map(Number) as [number, number];
  const [ey, em] = end.split("-").map(Number) as [number, number];
  // Show at most the last 24 months of the range.
  while ((y < ey || (y === ey && m <= em)) && out.length < 120) {
    const key = `${y}-${String(m).padStart(2, "0")}`;
    const label = new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-IN", { month: "short", year: "2-digit", timeZone: "UTC" });
    const inMonth = rows.filter((r) => r.expense_date.startsWith(key));
    out.push({ key, label, value: sumAmount(inMonth), count: inMonth.length });
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return out.slice(-24);
}

export default async function ReportsPage({ searchParams }: { searchParams: Promise<ExpenseFilters> }) {
  const profile = await requireProfile(["approver", "accounts"]);
  const filters = await searchParams;
  const supabase = await createClient();
  const staff = isStaff(profile);
  const headedIds = new Set((await getHeadedCategories(profile.id)).map((c) => c.id));
  const hasFilters = Object.entries(filters).some(([k, v]) => v && !["status", "page"].includes(k));
  const [all, everything, lookups, { data: members }] = await Promise.all([
    fetchAllExpenses(supabase, { ...filters, status: undefined }),
    hasFilters ? fetchAllExpenses(supabase, {}) : Promise.resolve(null),
    getLookups(supabase, true),
    supabase.from("profiles").select("id, full_name").order("full_name"),
  ]);

  // Budgets always use each budget's own period, independent of the filters above.
  const budgetRows = everything ?? all;
  const myCats = lookups.categories.filter((c) => c.active && (staff || headedIds.has(c.id)));
  const budgetLines = categoryBudgets(myCats, budgetRows);
  const eventLines = eventBudgets(
    lookups.events.filter((e) => e.active && e.budget != null && (staff || (e.category_id && headedIds.has(e.category_id)))),
    budgetRows,
  );
  const events = staff ? lookups.events : lookups.events.filter((e) => !e.category_id || headedIds.has(e.category_id));

  // Spend = everything not rejected or withdrawn.
  const rows = all.filter((r) => r.status !== "rejected" && r.status !== "withdrawn");
  const pending = rows.filter((r) => r.status === "submitted");
  const approved = rows.filter((r) => r.status === "approved");
  const reimbursed = rows.filter((r) => r.status === "reimbursed");

  const base = new URLSearchParams(Object.entries(filters).filter(([k, v]) => v && !["status", "page"].includes(k)) as [string, string][]);
  const recordsHref = (extra: Record<string, string>) => {
    const sp = new URLSearchParams(base);
    Object.entries(extra).forEach(([k, v]) => sp.set(k, v));
    return `/records?${sp}`;
  };

  const byCategory = group(rows, (r) => r.category_id, (r) => r.category_name, (k) => recordsHref({ category: k }));
  const byEvent = group(rows, (r) => r.event_id ?? "none", (r) => r.event_name ?? "Not linked to an event", (k) => recordsHref({ event: k }));
  const byMember = group(rows, (r) => r.user_id, (r) => r.member_name, (k) => recordsHref({ member: k }));
  const byMethod = group(rows, (r) => (r.payee === "vendor" ? "vendor" : r.payment_method ?? "unknown"), (r) => (r.payee === "vendor" ? "Paid to vendor by accounts" : r.payment_method ? `${SPEND_LABEL[r.payment_method]} (reimbursed)` : "—"), (k) => (k === "vendor" ? recordsHref({ payee: "vendor" }) : recordsHref({ method: k })));
  const byVendor = group(rows.filter((r) => r.vendor_id), (r) => r.vendor_id!, (r) => r.vendor_name ?? "Vendor", (k) => recordsHref({ vendor: k }));
  const byPayout = group(reimbursed, (r) => r.reimbursement_method ?? "unknown", (r) => (r.reimbursement_method ? PAYOUT_LABEL[r.reimbursement_method] : "—"), (k) => recordsHref({ paid_via: k, status: "reimbursed" }));
  const monthly = months(rows, filters.from, filters.to);

  return (
    <>
      <PageHeader
        title={<>Where the <span className="serif-em text-crimson">money</span> goes</>}
        kicker={staff ? "Reports · all categories" : "Reports · your categories"}
        description="Spend excludes rejected and withdrawn expenses. Click any row to see the expenses behind it."
        actions={<a href={`/api/export?${base}`} className="btn btn-ghost">Export CSV</a>}
      />

      <form method="get" className="card mb-5 grid grid-cols-2 gap-3 p-4 md:grid-cols-5">
        <label className="text-xs text-muted">From<input type="date" name="from" defaultValue={filters.from} className="input mt-1" /></label>
        <label className="text-xs text-muted">To<input type="date" name="to" defaultValue={filters.to} className="input mt-1" /></label>
        <div className="text-xs text-muted">
          Event
          <SearchSelect
            name="event"
            aria-label="Event"
            className="mt-1"
            defaultValue={filters.event ?? ""}
            emptyLabel="All"
            searchPlaceholder="Search events…"
            options={[
              { value: "any", label: "Any event" },
              { value: "none", label: "No event" },
              ...events.map((e) => ({ value: e.id, label: e.name })),
            ]}
          />
        </div>
        <div className="text-xs text-muted">
          Member
          <SearchSelect
            name="member"
            aria-label="Member"
            className="mt-1"
            defaultValue={filters.member ?? ""}
            emptyLabel="Everyone"
            searchPlaceholder="Search people…"
            options={(members ?? []).map((m) => ({ value: m.id, label: m.full_name }))}
          />
        </div>
        <div className="flex items-end gap-2">
          <button className="btn flex-1">Apply</button>
          {base.toString() && <Link href="/reports" className="btn btn-ghost">Reset</Link>}
        </div>
      </form>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Total spend" value={money(sumAmount(rows), { short: true })} sub={`${rows.length} expenses`} accent />
        <Stat label="Pending approval" value={money(sumAmount(pending), { short: true })} sub={`${pending.length} expenses`} />
        <Stat label="Awaiting payment" value={money(sumAmount(approved), { short: true })} sub={`${approved.length} approved`} />
        <Stat label="Reimbursed" value={money(sumAmount(reimbursed), { short: true })} sub={`${reimbursed.length} paid`} />
      </div>

      <section className="mt-6">
        <h2 className="display mb-2 text-xl">Budget vs spend</h2>
        <BudgetGrid lines={budgetLines} />
        {eventLines.length > 0 && (
          <>
            <h3 className="kicker mb-2 mt-4">Events</h3>
            <BudgetGrid lines={eventLines} label="Event" />
          </>
        )}
      </section>

      <section className="card mt-6 p-5 sm:p-6">
        <p className="kicker">Spend by month (expense date)</p>
        <div className="mt-6"><MonthColumns data={monthly} /></div>
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="card p-5 sm:p-6">
          <p className="kicker mb-5">By category</p>
          <BarList data={byCategory} />
        </section>
        <section className="card p-5 sm:p-6">
          <p className="kicker mb-5">By event</p>
          <BarList data={byEvent} />
        </section>
        <section className="card p-5 sm:p-6">
          <p className="kicker mb-5">By vendor</p>
          <BarList data={byVendor} empty="No vendors on these expenses" />
        </section>
        <section className="card p-5 sm:p-6">
          <p className="kicker mb-5">By team member</p>
          <BarList data={byMember} />
        </section>
        <section className="card p-5 sm:p-6">
          <p className="kicker mb-5">Paid using</p>
          <BarList data={byMethod} />
          <p className="kicker mt-8 mb-5">Paid out via</p>
          <BarList data={byPayout} empty="Nothing reimbursed yet" />
        </section>
      </div>
      <p className="mt-6 text-xs text-muted">
        {all.length - rows.length} rejected or withdrawn expense{all.length - rows.length === 1 ? "" : "s"} ({money(sumAmount(all) - sumAmount(rows), { short: true })}) excluded.
      </p>
    </>
  );
}
