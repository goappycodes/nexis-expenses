import { PageHeader } from "@/components/ui";
import { requireProfile } from "@/lib/auth";
import { getLookups } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { AddCategoryForm, AddEventForm, LookupRow } from "./SetupClient";

export const metadata = { title: "Categories & events" };

export default async function SetupPage() {
  await requireProfile(["approver"]);
  const supabase = await createClient();
  const { categories, events } = await getLookups(supabase, true);
  return (
    <>
      <PageHeader
        kicker="Manage"
        title={<>Categories &amp; <span className="serif-em text-crimson">events</span></>}
        description="What team members can choose when they submit. Hidden items stay on past expenses but can't be picked for new ones."
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card p-5 sm:p-6">
          <p className="kicker mb-4">Events ({events.length})</p>
          <AddEventForm />
          <ul className="mt-4 divide-y divide-line-soft">
            {events.map((e) => <LookupRow key={e.id} table="events" item={e} />)}
            {!events.length && <li className="py-3 text-sm text-muted">No events yet.</li>}
          </ul>
        </section>
        <section className="card p-5 sm:p-6">
          <p className="kicker mb-4">Categories ({categories.length})</p>
          <AddCategoryForm />
          <ul className="mt-4 divide-y divide-line-soft">
            {categories.map((c) => <LookupRow key={c.id} table="categories" item={c} />)}
          </ul>
        </section>
      </div>
    </>
  );
}
