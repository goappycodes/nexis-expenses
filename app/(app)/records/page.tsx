import { ExpenseList } from "@/components/ExpenseList";
import { PageHeader } from "@/components/ui";
import { requireProfile } from "@/lib/auth";
import type { ExpenseFilters } from "@/lib/data";

export const metadata = { title: "All expenses" };

export default async function RecordsPage({ searchParams }: { searchParams: Promise<ExpenseFilters> }) {
  await requireProfile(["approver", "accounts"]);
  const filters = await searchParams;
  return (
    <>
      <PageHeader
        kicker="Records"
        title={<>All <span className="serif-em text-crimson">expenses</span></>}
        description="Every expense from every team member. Search, filter, and export what you see to CSV."
      />
      <ExpenseList base="/records" filters={filters} />
    </>
  );
}
