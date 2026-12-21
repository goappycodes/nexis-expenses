import { ExpenseList } from "@/components/ExpenseList";
import { PageHeader } from "@/components/ui";
import { getHeadedCategories, isStaff, requireProfile } from "@/lib/auth";
import type { ExpenseFilters } from "@/lib/data";

export const metadata = { title: "All expenses" };

export default async function RecordsPage({ searchParams }: { searchParams: Promise<ExpenseFilters> }) {
  const profile = await requireProfile(["approver", "accounts"]);
  const filters = await searchParams;
  const staff = isStaff(profile);
  const headed = staff ? [] : await getHeadedCategories(profile.id);
  return (
    <>
      <PageHeader
        kicker="Records"
        title={staff ? <>All <span className="serif-em text-crimson">expenses</span></> : <><span className="serif-em text-crimson">{headed.length === 1 ? headed[0]!.name : "Category"}</span> expenses</>}
        description={
          staff
            ? "Every expense across all categories. Search, filter, and export what you see to CSV."
            : `Every expense in ${headed.map((c) => c.name).join(", ") || "your categories"}, from everyone. Search, filter and export.`
        }
      />
      <ExpenseList base="/records" filters={filters} />
    </>
  );
}
