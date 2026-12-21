import { ExpensePanel, SplitView } from "@/components/ExpenseDetail";
import { ExpenseTable } from "@/components/ExpenseTable";
import { FilterBar, Pagination, toQuery } from "@/components/FilterBar";
import { EmptyState } from "@/components/ui";
import { fetchAllExpenses, getLookups, sumAmount, type ExpenseFilters } from "@/lib/data";
import { money } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile, getHeadedCategories, isStaff } from "@/lib/auth";
import type { Profile } from "@/lib/types";

const PAGE_SIZE = 30;

/** Search + filter + paginate expenses. `ownerId` scopes the list to one member. */
export async function ExpenseList({ base, filters, ownerId }: { base: string; filters: ExpenseFilters; ownerId?: string }) {
  const supabase = await createClient();
  const scoped = ownerId ? { ...filters, member: ownerId } : filters;
  const [rows, lookups, members, vendors] = await Promise.all([
    fetchAllExpenses(supabase, scoped),
    getLookups(supabase, true),
    ownerId
      ? Promise.resolve(undefined)
      : supabase
          .from("profiles")
          .select("id, full_name")
          .order("full_name")
          .then((r) => (r.data ?? []) as Pick<Profile, "id" | "full_name">[]),
    supabase
      .from("vendors")
      .select("id, name")
      .order("name")
      .then((r) => (r.data ?? []) as { id: string; name: string }[]),
  ]);

  const profile = await getCurrentProfile();
  if (profile && !isStaff(profile)) {
    const headed = new Set((await getHeadedCategories(profile.id)).map((c) => c.id));
    lookups.categories = lookups.categories.filter((c) => headed.has(c.id) || rows.some((r) => r.category_id === c.id));
    lookups.events = lookups.events.filter((e) => !e.category_id || headed.has(e.category_id));
  }

  const page = Math.max(1, Number(filters.page) || 1);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const visible = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const byStatus = (s: string) => sumAmount(rows.filter((r) => r.status === s));
  const query = toQuery(filters);

  // ?view=<id> opens that expense in a panel beside the list; filters and page are kept.
  const keep = new URLSearchParams(query);
  if (page > 1) keep.set("page", String(page));
  const closeHref = `${base}${keep.size ? `?${keep}` : ""}`;
  const hrefFor = (id: string) => {
    const sp = new URLSearchParams(keep);
    sp.set("view", id);
    return `${base}?${sp}`;
  };
  const view = filters.view && profile ? filters.view : undefined;

  return (
    <>
      <FilterBar
        action={base}
        filters={filters}
        categories={lookups.categories}
        events={lookups.events}
        members={members}
        vendors={vendors}
        exportHref={`/api/export?${ownerId ? "mine=1&" : ""}${query}`}
      />

      <div className="mb-4 flex flex-wrap items-baseline gap-x-6 gap-y-1 text-sm">
        <span>
          <strong className="tabular-nums">{rows.length}</strong> <span className="text-muted">expense{rows.length === 1 ? "" : "s"}</span>
        </span>
        <span>
          <strong className="tabular-nums">{money(sumAmount(rows.filter((r) => r.status !== "withdrawn" && r.status !== "rejected")))}</strong>{" "}
          <span className="text-muted">total</span>
        </span>
        <span className="text-muted">
          Pending {money(byStatus("submitted"), { short: true })} · Approved {money(byStatus("approved"), { short: true })} · Reimbursed{" "}
          {money(byStatus("reimbursed"), { short: true })}
        </span>
      </div>

      <SplitView panel={view && profile ? <ExpensePanel id={view} profile={profile} closeHref={closeHref} /> : undefined}>
      {visible.length ? (
        <ExpenseTable rows={visible} showMember={!ownerId} hrefFor={hrefFor} activeId={view} compact={!!view} />
      ) : (
        <EmptyState
          title="Nothing here"
          body={query ? "No expenses match these filters." : "No expenses yet."}
          action={ownerId && !query ? { href: "/expenses/new", label: "Submit an expense" } : undefined}
        />
      )}
      <Pagination base={base} filters={filters} page={page} pages={pages} />
      </SplitView>
    </>
  );
}
