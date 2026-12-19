import { ExpenseList } from "@/components/ExpenseList";
import { PageHeader } from "@/components/ui";
import { requireProfile } from "@/lib/auth";
import type { ExpenseFilters } from "@/lib/data";

export const metadata = { title: "Payout history" };

export default async function PayoutHistoryPage({ searchParams }: { searchParams: Promise<ExpenseFilters> }) {
  await requireProfile(["accounts", "approver"]);
  const filters = await searchParams;
  return (
    <>
      <PageHeader
        kicker="Accounts"
        title={<>Payout <span className="serif-em text-crimson">history</span></>}
        description="Every reimbursement recorded, with how and when it was paid."
      />
      <ExpenseList base="/payouts/history" filters={{ ...filters, status: "reimbursed" }} />
    </>
  );
}
