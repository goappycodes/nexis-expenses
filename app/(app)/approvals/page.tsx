import { ApprovalQueue } from "@/components/ApprovalQueue";
import { ExpensePanel, SplitView } from "@/components/ExpenseDetail";
import { EmptyState, PageHeader } from "@/components/ui";
import { requireProfile } from "@/lib/auth";
import { fetchAllExpenses, sumAmount } from "@/lib/data";
import { money } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Approvals" };

export default async function ApprovalsPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const { view } = await searchParams;
  const profile = await requireProfile(["approver"]);
  const supabase = await createClient();
  const rows = await fetchAllExpenses(supabase, { status: "submitted", sort: "oldest" });
  const mine = rows.filter((r) => r.user_id === profile.id);
  const queue = rows.filter((r) => r.user_id !== profile.id);

  // After approving or rejecting in the panel, move straight on to the next one in the queue.
  const at = view ? queue.findIndex((r) => r.id === view) : -1;
  const next = at >= 0 ? (queue[at + 1] ?? queue[at - 1]) : undefined;
  const doneHref = next ? `/approvals?view=${next.id}` : "/approvals";

  return (
    <>
      <PageHeader
        kicker="Approve"
        title={<>Waiting for <span className="serif-em text-crimson">you</span></>}
        description={
          queue.length
            ? `${queue.length} expense${queue.length === 1 ? "" : "s"} · ${money(sumAmount(queue))} pending approval, oldest first. Click one to see its bills and approve.`
            : undefined
        }
      />
      <SplitView panel={view ? <ExpensePanel id={view} profile={profile} closeHref="/approvals" doneHref={doneHref} /> : undefined}>
        {queue.length ? (
          <ApprovalQueue rows={queue} activeId={view} />
        ) : (
          <EmptyState title="All caught up" body="No expenses are waiting for your approval." />
        )}
      </SplitView>
      {mine.length > 0 && (
        <p className="mt-8 text-sm text-muted">
          {mine.length} of your own expense{mine.length === 1 ? " is" : "s are"} pending — the other approver needs to approve {mine.length === 1 ? "it" : "them"}.
        </p>
      )}
    </>
  );
}
