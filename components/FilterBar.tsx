import Link from "next/link";
import { SearchSelect } from "@/components/SearchSelect";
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
  const active = Object.entries(filters).some(([k, v]) => v && !["page", "sort", "view"].includes(k));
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
          <SearchSelect
            name="member"
            aria-label="Member"
            defaultValue={filters.member ?? ""}
            emptyLabel="All members"
            searchPlaceholder="Search people…"
            options={members.map((m) => ({ value: m.id, label: m.full_name }))}
          />
        )}
        <SearchSelect
          name="category"
          aria-label="Category"
          defaultValue={filters.category ?? ""}
          emptyLabel="All categories"
          searchPlaceholder="Search categories…"
          options={categories.map((c) => ({ value: c.id, label: c.name }))}
        />
        <SearchSelect
          name="event"
          aria-label="Event"
          defaultValue={filters.event ?? ""}
          emptyLabel="Any event"
          searchPlaceholder="Search events…"
          options={[
            { value: "any", label: "Linked to an event" },
            { value: "none", label: "Not linked to an event" },
            ...events.map((ev) => ({ value: ev.id, label: ev.name })),
          ]}
        />
        <select name="payee" defaultValue={filters.payee ?? ""} className="input" aria-label="Payee">
          <option value="">Reimburse or vendor</option>
          <option value="self">Reimburse member</option>
          <option value="vendor">Pay vendor</option>
        </select>
        {vendors && vendors.length > 0 && (
          <SearchSelect
            name="vendor"
            aria-label="Vendor"
            defaultValue={filters.vendor ?? ""}
            emptyLabel="All vendors"
            searchPlaceholder="Search vendors…"
            options={vendors.map((v) => ({ value: v.id, label: v.name }))}
          />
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
  return new URLSearchParams(Object.entries(filters).filter(([k, v]) => v && k !== "page" && k !== "view") as [string, string][]).toString();
}
