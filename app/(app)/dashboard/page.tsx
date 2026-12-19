import Link from "next/link";
import { ExpenseTable } from "@/components/ExpenseTable";
import { EmptyState, Notice, Stat } from "@/components/ui";
import { requireProfile } from "@/lib/auth";
import { fetchAllExpenses, sumAmount } from "@/lib/data";
import { money, todayIST } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Overview" };

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const [profile, sp] = await Promise.all([requireProfile(), searchParams]);
  const supabase = await createClient();
  const firstName = (profile.full_name || "there").split(" ")[0];

  const [mine, { data: payout }] = await Promise.all([
    fetchAllExpenses(supabase, { member: profile.id }),
    supabase.from("payout_details").select("user_id").eq("user_id", profile.id).maybeSingle(),
  ]);
  const pending = mine.filter((e) => e.status === "submitted");
  const approved = mine.filter((e) => e.status === "approved");
  const rejected = mine.filter((e) => e.status === "rejected");
  const yearStart = `${todayIST().slice(0, 4)}-01-01`;
  const paidThisYear = mine.filter((e) => e.status === "reimbursed" && (e.reimbursed_on ?? "") >= yearStart);

  let queue: { count: number; total: number; people?: number } | null = null;
  let teamMonth: { total: number; count: number } | null = null;
  if (profile.role === "approver") {
    const open = await fetchAllExpenses(supabase, { status: "submitted" });
    const others = open.filter((e) => e.user_id !== profile.id);
    queue = { count: others.length, total: sumAmount(others) };
    const month = await fetchAllExpenses(supabase, { from: `${todayIST().slice(0, 7)}-01` });
    const spend = month.filter((e) => e.status !== "rejected" && e.status !== "withdrawn");
    teamMonth = { total: sumAmount(spend), count: spend.length };
  }
  if (profile.role === "accounts") {
    const open = await fetchAllExpenses(supabase, { status: "approved" });
    queue = { count: open.length, total: sumAmount(open), people: new Set(open.map((e) => e.user_id)).size };
  }

  return (
    <>
      <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="kicker">Overview</p>
          <h1 className="display mt-2 text-4xl sm:text-6xl">
            Hello, <span className="serif-em text-crimson">{firstName}</span>.
          </h1>
        </div>
        <Link href="/expenses/new" className="btn btn-crimson">
          New expense <span aria-hidden>→</span>
        </Link>
      </header>

      <div className="mb-6 space-y-3">
        {sp.welcome && <Notice tone="success">You&apos;re all set. Welcome to NEXIS Expenses.</Notice>}
        {!payout && (
          <Notice tone="warn">
            Add your UPI or bank details so accounts can reimburse you.{" "}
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
          href={profile.role === "approver" ? "/approvals" : "/payouts"}
          className="mb-6 flex flex-col gap-3 rounded-2xl bg-ink p-6 text-white transition hover:-translate-y-0.5 sm:flex-row sm:items-center sm:justify-between sm:p-8"
        >
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-crimson">
              {profile.role === "approver" ? "Waiting for your approval" : "Ready to reimburse"}
            </p>
            <p className="display mt-2 text-4xl tabular-nums sm:text-5xl">{money(queue.total, { short: true })}</p>
            <p className="mt-1 text-sm text-white/60">
              {queue.count} expense{queue.count === 1 ? "" : "s"}
              {queue.people !== undefined && ` · ${queue.people} ${queue.people === 1 ? "person" : "people"}`}
            </p>
          </div>
          <span className="btn btn-crimson self-start sm:self-auto">
            {profile.role === "approver" ? "Review now" : "Pay now"} <span aria-hidden>→</span>
          </span>
        </Link>
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Pending approval" value={money(sumAmount(pending), { short: true })} sub={`${pending.length} of yours`} />
        <Stat label="Approved, to be paid" value={money(sumAmount(approved), { short: true })} sub={`${approved.length} of yours`} />
        <Stat label={`Reimbursed in ${yearStart.slice(0, 4)}`} value={money(sumAmount(paidThisYear), { short: true })} sub={`${paidThisYear.length} expenses`} />
        {teamMonth ? (
          <Stat label="Team spend this month" value={money(teamMonth.total, { short: true })} sub={`${teamMonth.count} expenses`} accent />
        ) : (
          <Stat label="Submitted all-time" value={mine.length} sub="expenses" />
        )}
      </div>

      <section className="mt-10">
        <div className="mb-4 flex items-end justify-between">
          <h2 className="display text-2xl">Your recent expenses</h2>
          {mine.length > 0 && <Link href="/expenses" className="text-sm font-semibold text-crimson hover:underline">See all →</Link>}
        </div>
        {mine.length ? (
          <ExpenseTable rows={mine.slice(0, 6)} showMember={false} />
        ) : (
          <EmptyState title="No expenses yet" body="Spent money on behalf of NEXIS? Log it with the bill and get reimbursed." action={{ href: "/expenses/new", label: "Submit your first expense" }} />
        )}
      </section>
    </>
  );
}
