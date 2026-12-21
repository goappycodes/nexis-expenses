import { PageHeader } from "@/components/ui";
import { requireProfile } from "@/lib/auth";
import { categoryBudgets, eventBudgets } from "@/lib/budgets";
import { fetchAllExpenses, getLookups } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { AddCategoryForm, AddEventForm, CategoryRow, EventRow } from "./SetupClient";

export const metadata = { title: "Categories, events & budgets" };

export default async function SetupPage() {
  await requireProfile(["approver"]);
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
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card p-5 sm:p-6">
          <p className="kicker mb-4">Categories ({categories.length})</p>
          <AddCategoryForm />
          <ul className="mt-2 divide-y divide-line-soft">
            {categories.map((c) => <CategoryRow key={c.id} item={c} spent={catSpend.get(c.id) ?? 0} />)}
          </ul>
        </section>
        <section className="card p-5 sm:p-6">
          <p className="kicker mb-4">Events ({events.length})</p>
          <AddEventForm categories={activeCats} />
          <ul className="mt-2 divide-y divide-line-soft">
            {events.map((e) => <EventRow key={e.id} item={e} categories={activeCats} spent={evSpend.get(e.id) ?? 0} />)}
            {!events.length && <li className="py-3 text-sm text-muted">No events yet.</li>}
          </ul>
        </section>
      </div>
    </>
  );
}
