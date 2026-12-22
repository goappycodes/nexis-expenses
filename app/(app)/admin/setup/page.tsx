import { PageHeader } from "@/components/ui";
import { requireProfile } from "@/lib/auth";
import { categoryBudgets, eventBudgets } from "@/lib/budgets";
import { fetchAllExpenses, getLookups } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { AddCategoryForm, AddEventForm, CategoryRow, EventRow } from "./SetupClient";

export const metadata = { title: "Categories, events & budgets" };

export default async function SetupPage() {
  await requireProfile(["approver", "accounts"]);
  const supabase = await createClient();
  const [{ categories, events }, rows] = await Promise.all([getLookups(supabase, true), fetchAllExpenses(supabase, {})]);
  const catSpend = new Map(categoryBudgets(categories, rows).map((b) => [b.id, b.committed]));
  const evSpend = new Map(eventBudgets(events, rows).map((b) => [b.id, b.committed]));
  const activeCats = categories.filter((c) => c.active);

  return (
    <>
      <PageHeader
        kicker="Set up"
        title={<>Categories, events &amp; <span className="serif-em text-crimson">budgets</span></>}
        description="Set a budget per category for a period (default: this financial year) and per event. Spend counts everything submitted, approved or paid; rejected and withdrawn expenses don't count."
      />
      <section className="mb-6">
        <div className="mb-2 flex flex-wrap items-end justify-between gap-2">
          <h2 className="display text-xl">Categories ({categories.length})</h2>
          <div className="w-full sm:w-80"><AddCategoryForm /></div>
        </div>
        <div className="card overflow-x-auto">
          <table className="table min-w-[760px]">
            <thead>
              <tr>
                <th>Category</th>
                <th>Budget period</th>
                <th className="num">Budget</th>
                <th className="num">Spent in period</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {categories.map((c) => <CategoryRow key={c.id} item={c} spent={catSpend.get(c.id) ?? 0} />)}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <h2 className="display mb-2 text-xl">Events ({events.length})</h2>
        <div className="card mb-2 p-3">
          <AddEventForm categories={activeCats} />
        </div>
        <div className="card overflow-x-auto">
          <table className="table min-w-[760px]">
            <thead>
              <tr>
                <th>Event</th>
                <th>Category</th>
                <th>Date</th>
                <th className="num">Budget</th>
                <th className="num">Spent</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {events.map((e) => <EventRow key={e.id} item={e} categories={activeCats} spent={evSpend.get(e.id) ?? 0} />)}
              {!events.length && (
                <tr><td colSpan={6} className="text-muted">No events yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
