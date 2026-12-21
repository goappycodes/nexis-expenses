import "server-only";
import type { Category, EventItem, ExpenseRow } from "@/lib/types";

/** Spend that counts against a budget: everything not rejected or withdrawn. */
const counts = (e: ExpenseRow) => e.status !== "rejected" && e.status !== "withdrawn";

export type BudgetLine = {
  id: string;
  name: string;
  kind: "category" | "event";
  budget: number | null;
  period?: [string | null, string | null];
  committed: number; // pending + approved + paid
  paid: number;
  pending: number; // awaiting approval
  count: number;
  href: string;
};

export function categoryBudgets(categories: Category[], rows: ExpenseRow[]): BudgetLine[] {
  return categories.map((c) => {
    const inScope = rows.filter(
      (e) =>
        e.category_id === c.id &&
        counts(e) &&
        (!c.budget_start || e.expense_date >= c.budget_start) &&
        (!c.budget_end || e.expense_date <= c.budget_end),
    );
    const sp = new URLSearchParams({ category: c.id });
    if (c.budget_start) sp.set("from", c.budget_start);
    if (c.budget_end) sp.set("to", c.budget_end);
    return {
      id: c.id,
      name: c.name,
      kind: "category",
      budget: c.budget != null ? Number(c.budget) : null,
      period: [c.budget_start ?? null, c.budget_end ?? null],
      committed: sum(inScope),
      paid: sum(inScope.filter((e) => e.status === "reimbursed")),
      pending: sum(inScope.filter((e) => e.status === "submitted")),
      count: inScope.length,
      href: `/records?${sp}`,
    };
  });
}

export function eventBudgets(events: EventItem[], rows: ExpenseRow[]): BudgetLine[] {
  return events.map((ev) => {
    const inScope = rows.filter((e) => e.event_id === ev.id && counts(e));
    return {
      id: ev.id,
      name: ev.name,
      kind: "event",
      budget: ev.budget != null ? Number(ev.budget) : null,
      committed: sum(inScope),
      paid: sum(inScope.filter((e) => e.status === "reimbursed")),
      pending: sum(inScope.filter((e) => e.status === "submitted")),
      count: inScope.length,
      href: `/records?event=${ev.id}`,
    };
  });
}

function sum(rows: ExpenseRow[]) {
  return rows.reduce((s, e) => s + Number(e.amount), 0);
}
