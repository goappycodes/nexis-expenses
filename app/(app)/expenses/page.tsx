import Link from "next/link";
import { ExpenseList } from "@/components/ExpenseList";
import { PageHeader } from "@/components/ui";
import { requireProfile } from "@/lib/auth";
import type { ExpenseFilters } from "@/lib/data";

export const metadata = { title: "My expenses" };

export default async function MyExpensesPage({ searchParams }: { searchParams: Promise<ExpenseFilters> }) {
  const [profile, filters] = await Promise.all([requireProfile(), searchParams]);
  return (
    <>
      <PageHeader
        kicker="History"
        title={<>My <span className="serif-em text-crimson">expenses</span></>}
        description="Everything you've submitted, with where each one is in approval and payment."
        actions={<Link href="/expenses/new" className="btn btn-crimson">New expense <span aria-hidden>→</span></Link>}
      />
      <ExpenseList base="/expenses" filters={filters} ownerId={profile.id} />
    </>
  );
}
