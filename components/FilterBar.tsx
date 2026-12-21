import Link from "next/link";
import { SORTS, type ExpenseFilters } from "@/lib/data";
import { STATUS_SHORT } from "@/lib/format";
import type { Category, EventItem, Profile } from "@/lib/types";

/** Plain GET form: filters live in the URL so views can be bookmarked and shared. */
export function FilterBar({
  action,
  filters,
  categories,
  events,
  members,
  vendors,
  exportHref,
}: {
  action: string;
  filters: ExpenseFilters;
  categories: Category[];
  events: EventItem[];
  members?: Pick<Profile, "id" | "full_name">[];
  vendors?: { id: string; name: string }[];
  exportHref?: string;
}) {
  const active = Object.entries(filters).some(([k, v]) => v && !["page", "sort"].includes(k));
  return (
    <form action={action} method="get" className="card mb-6 p-4 sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row">
        <input
          name="q"
          defaultValue={filters.q}
          className="input flex-1"
          placeholder="Search title, details, member, vendor, category, event, EXP-1001, UTR…"
          aria-label="Search"
        />
        <div className="flex gap-2">
          <button className="btn">Search</button>
          {active && (
            <Link href={action} className="btn btn-ghost">
              Clear
            </Link>
          )}
          {exportHref && (
            <a href={exportHref} className="btn btn-ghost" title="Download the filtered list as CSV">
              Export CSV
            </a>
          )}
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">
        <select name="status" defaultValue={filters.status ?? ""} className="input" aria-label="Status">
          <option value="">Any status</option>
          <option value="submitted,approved">Open (pending + approved)</option>
          {Object.entries(STATUS_SHORT).map(([v, l]) => (
            <option key={v} value={v}>{l}</option>
          ))}
        </select>
        {members && (
          <select name="member" defaultValue={filters.member ?? ""} className="input" aria-label="Member">
            <option value="">All members</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>{m.full_name}</option>
            ))}
          </select>
        )}
        <select name="category" defaultValue={filters.category ?? ""} className="input" aria-label="Category">
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <select name="event" defaultValue={filters.event ?? ""} className="input" aria-label="Event">
          <option value="">Any event</option>
          <option value="any">Linked to an event</option>
          <option value="none">Not linked to an event</option>
          {events.map((ev) => (
            <option key={ev.id} value={ev.id}>{ev.name}</option>
          ))}
        </select>
        <select name="payee" defaultValue={filters.payee ?? ""} className="input" aria-label="Payee">
          <option value="">Reimburse or vendor</option>
          <option value="self">Reimburse member</option>
          <option value="vendor">Pay vendor</option>
        </select>
        {vendors && vendors.length > 0 && (
          <select name="vendor" defaultValue={filters.vendor ?? ""} className="input" aria-label="Vendor">
            <option value="">All vendors</option>
            {vendors.map((v) => (
              <option key={v.id} value={v.id}>{v.name}</option>
            ))}
          </select>
        )}
        <select name="method" defaultValue={filters.method ?? ""} className="input" aria-label="Paid using">
          <option value="">Cash or UPI</option>
          <option value="upi">Member paid UPI</option>
          <option value="cash">Member paid cash</option>
        </select>
        <select name="paid_via" defaultValue={filters.paid_via ?? ""} className="input" aria-label="Reimbursed via">
          <option value="">Any payout method</option>
          <option value="upi">Reimbursed via UPI</option>
          <option value="bank_transfer">Reimbursed via bank</option>
          <option value="cash">Reimbursed in cash</option>
        </select>
        <label className="text-xs text-muted">
          From
          <input type="date" name="from" defaultValue={filters.from} className="input mt-1" />
        </label>
        <label className="text-xs text-muted">
          To
          <input type="date" name="to" defaultValue={filters.to} className="input mt-1" />
        </label>
        <label className="text-xs text-muted">
          Min ₹
          <input name="min" inputMode="decimal" defaultValue={filters.min} className="input mt-1" />
        </label>
        <label className="text-xs text-muted">
          Max ₹
          <input name="max" inputMode="decimal" defaultValue={filters.max} className="input mt-1" />
        </label>
        <label className="text-xs text-muted">
          Sort
          <select name="sort" defaultValue={filters.sort ?? "newest"} className="input mt-1">
            {Object.entries(SORTS).map(([v, s]) => (
              <option key={v} value={v}>{s.label}</option>
            ))}
          </select>
        </label>
        <div className="flex items-end">
          <button className="btn btn-ghost w-full">Apply filters</button>
        </div>
      </div>
    </form>
  );
}

export function Pagination({ base, filters, page, pages }: { base: string; filters: ExpenseFilters; page: number; pages: number }) {
  if (pages <= 1) return null;
  const href = (p: number) => {
    const sp = new URLSearchParams(Object.entries({ ...filters, page: String(p) }).filter(([, v]) => v) as [string, string][]);
    return `${base}?${sp}`;
  };
  return (
    <nav className="mt-6 flex items-center justify-between text-sm">
      <span className="text-muted">Page {page} of {pages}</span>
      <div className="flex gap-2">
        {page > 1 && <Link href={href(page - 1)} className="btn btn-ghost btn-sm">← Previous</Link>}
        {page < pages && <Link href={href(page + 1)} className="btn btn-ghost btn-sm">Next →</Link>}
      </div>
    </nav>
  );
}

export function toQuery(filters: ExpenseFilters) {
  return new URLSearchParams(Object.entries(filters).filter(([k, v]) => v && k !== "page") as [string, string][]).toString();
}
