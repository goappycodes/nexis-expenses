import Link from "next/link";
import { BudgetGrid } from "@/components/BudgetCards";
import { ExpenseTable } from "@/components/ExpenseTable";
import { EmptyState, Notice, Stat } from "@/components/ui";
import { getHeadedCategories, isStaff, requireProfile } from "@/lib/auth";
import { categoryBudgets, eventBudgets, headBudgets, type BudgetTotal } from "@/lib/budgets";
import { fetchAllExpenses, getLookups, sumAmount } from "@/lib/data";
import { money, todayIST } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Overview" };

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const [profile, sp] = await Promise.all([requireProfile(), searchParams]);
  const supabase = await createClient();
  const firstName = (profile.full_name || "there").split(" ")[0];
  const staff = isStaff(profile);
  const headed = (await getHeadedCategories(profile.id)).filter((c) => c.active);
  const headedIds = new Set(headed.map((c) => c.id));
  const canFile = staff || headed.length > 0;

  // RLS already limits rows: staff see everything, everyone else only what they submitted.
  const [visible, { categories, events }, { data: payout }, { data: totals }] = await Promise.all([
    fetchAllExpenses(supabase, {}),
    getLookups(supabase),
    supabase.from("payout_details").select("user_id").eq("user_id", profile.id).maybeSingle(),
    staff || !headed.length ? Promise.resolve({ data: [] }) : supabase.rpc("my_budget_totals"),
  ]);

  const myCategories = staff ? categories : categories.filter((c) => headedIds.has(c.id));
  const myEvents = staff
    ? events.filter((e) => e.budget != null)
    : events.filter((e) => e.budget != null && e.category_id && headedIds.has(e.category_id));
  // Heads get category-wide totals (not individual expenses) from my_budget_totals().
  const headLines = staff ? null : headBudgets(myCategories, myEvents, (totals ?? []) as BudgetTotal[]);
  const budgets = headLines ? headLines.categories : categoryBudgets(myCategories, visible);
  const eventLines = headLines ? headLines.events : eventBudgets(myEvents, visible);

  const mine = visible.filter((e) => e.user_id === profile.id);
  const rejected = mine.filter((e) => e.status === "rejected");

  let queue: { count: number; total: number; label: string; href: string; cta: string } | null = null;
  if (profile.role === "approver") {
    const open = visible.filter((e) => e.status === "submitted" && e.user_id !== profile.id);
    queue = { count: open.length, total: sumAmount(open), label: "Waiting for your approval", href: "/approvals", cta: "Review now" };
  } else if (profile.role === "accounts") {
    const open = visible.filter((e) => e.status === "approved");
    queue = { count: open.length, total: sumAmount(open), label: "Approved and ready to pay", href: "/payouts", cta: "Pay now" };
  }

  const monthStart = `${todayIST().slice(0, 7)}-01`;
  const counted = visible.filter((e) => e.status !== "rejected" && e.status !== "withdrawn");
  const month = counted.filter((e) => e.expense_date >= monthStart);
  const pending = counted.filter((e) => e.status === "submitted");
  const approved = counted.filter((e) => e.status === "approved");
  const scopeLabel = staff ? "All categories" : "Your expenses";

  return (
    <>
      <header className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="kicker">Overview · {scopeLabel || "Your expenses"}</p>
          <h1 className="display mt-1 text-3xl sm:text-4xl">
            Hello, <span className="serif-em text-crimson">{firstName}</span>.
          </h1>
        </div>
        {canFile && (
          <Link href="/expenses/new" className="btn btn-crimson">
            New expense <span aria-hidden>→</span>
          </Link>
        )}
      </header>

      <div className="mb-4 space-y-2">
        {sp.welcome && <Notice tone="success">You&apos;re all set. Welcome to NEXIS Expenses.</Notice>}
        {!staff && !headed.length && (
          <Notice tone="warn">You haven&apos;t been made head of a category yet. Ask Ritesh or Aman to assign you one under Team.</Notice>
        )}
        {canFile && !payout && (
          <Notice tone="warn">
            If you ever pay out of pocket, add your UPI or bank details so accounts can reimburse you.{" "}
            <Link href="/settings" className="font-semibold underline">Add payout details →</Link>
          </Notice>
        )}
        {rejected.length > 0 && (
          <Notice tone="error">
            {rejected.length} of your expenses {rejected.length === 1 ? "was" : "were"} not approved.{" "}
            <Link href="/expenses?status=rejected" className="font-semibold underline">Review and resubmit →</Link>
          </Notice>
        )}
      </div>

      {queue && queue.count > 0 && (
        <Link
          href={queue.href}
          className="mb-5 flex flex-col gap-3 rounded-xl bg-ink px-5 py-4 text-white transition hover:-translate-y-0.5 sm:flex-row sm:items-center sm:justify-between"
        >
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-crimson">{queue.label}</p>
            <p className="display mt-1 text-3xl tabular-nums">{money(queue.total, { short: true })}</p>
            <p className="mt-1 text-sm text-white/60">
              {queue.count} expense{queue.count === 1 ? "" : "s"}
            </p>
          </div>
          <span className="btn btn-crimson self-start sm:self-auto">
            {queue.cta} <span aria-hidden>→</span>
          </span>
        </Link>
      )}

      {(staff || headed.length > 0) && (
        <section className="mb-6">
          <div className="mb-2 flex items-end justify-between">
            <h2 className="display text-xl">Budgets</h2>
            {!staff && <span className="text-xs text-muted">Total spent by everyone in your categories</span>}
            {profile.role === "approver" && (
              <Link href="/admin/setup" className="text-sm font-semibold text-crimson hover:underline">Set budgets →</Link>
            )}
          </div>
          <BudgetGrid lines={budgets} />
          {eventLines.length > 0 && (
            <>
              <h3 className="kicker mb-2 mt-4">Event budgets</h3>
              <BudgetGrid lines={eventLines} label="Event" />
            </>
          )}
        </section>
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Spent this month" value={money(sumAmount(month), { short: true })} sub={plural(month.length)} accent />
        <Stat label="Pending approval" value={money(sumAmount(pending), { short: true })} sub={plural(pending.length)} />
        <Stat label="Approved, to be paid" value={money(sumAmount(approved), { short: true })} sub={plural(approved.length)} />
        <Stat
          label="Paid this financial year"
          value={money(sumAmount(counted.filter((e) => e.status === "reimbursed" && (e.reimbursed_on ?? "") >= fyStart())), { short: true })}
          sub="reimbursements + vendor payments"
        />
      </div>

      <section className="mt-6">
        <div className="mb-2 flex items-end justify-between">
          <h2 className="display text-xl">{staff ? "Latest expenses" : "Your expenses"}</h2>
          {visible.length > 0 && (
            <Link href={staff ? "/records" : "/expenses"} className="text-sm font-semibold text-crimson hover:underline">
              See all →
            </Link>
          )}
        </div>
        {visible.length ? (
          <ExpenseTable rows={visible.slice(0, 8)} hrefFor={(id) => `${staff ? "/records" : "/expenses"}?view=${id}`} showMember={staff} />
        ) : (
          <EmptyState
            title="No expenses yet"
            body={canFile ? "Spent money for your category, or have a bill to pay? Log it here." : "Expenses will appear here once category heads start submitting."}
            action={canFile ? { href: "/expenses/new", label: "Submit an expense" } : undefined}
          />
        )}
      </section>
    </>
  );
}

function fyStart() {
  const [y, m] = todayIST().split("-").map(Number) as [number, number];
  return `${m >= 4 ? y : y - 1}-04-01`;
}

function plural(n: number) {
  return `${n} expense${n === 1 ? "" : "s"}`;
}
