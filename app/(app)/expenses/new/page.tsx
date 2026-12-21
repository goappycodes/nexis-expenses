import Link from "next/link";
import { ExpenseForm } from "@/components/ExpenseForm";
import { EmptyState, Notice, PageHeader } from "@/components/ui";
import { requireProfile } from "@/lib/auth";
import { getFormOptions } from "@/lib/data";
import { todayIST } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "New expense" };

export default async function NewExpensePage() {
  const profile = await requireProfile();
  const supabase = await createClient();
  const [{ categories, events, vendors }, { data: payout }] = await Promise.all([
    getFormOptions(supabase, profile),
    supabase.from("payout_details").select("user_id").eq("user_id", profile.id).maybeSingle(),
  ]);
  const today = todayIST();

  return (
    <>
      <PageHeader
        kicker="Submit"
        title={<>New <span className="serif-em text-crimson">expense</span></>}
        description="For petty expenses: log what was spent or what needs paying, attach the bill, and it goes to Ritesh or Aman for approval."
      />
      {!categories.length ? (
        <EmptyState title="No category assigned yet" body="You can add expenses once an approver makes you head of a category (Events, Campus Life, VON or Academics)." />
      ) : (
        <>
          {!payout && (
            <div className="mb-6">
              <Notice tone="warn">
                If you pay out of pocket, add your UPI or bank details so accounts can reimburse you.{" "}
                <Link href="/settings" className="font-semibold underline">Add them now</Link>
              </Notice>
            </div>
          )}
          <ExpenseForm
            mode="create"
            userId={profile.id}
            today={today}
            categories={categories}
            events={events}
            vendors={vendors}
            initial={{
              id: crypto.randomUUID(),
              title: "",
              description: "",
              expense_date: today,
              amount: "",
              payee: "self",
              payment_method: "upi",
              vendor_id: null,
              category_id: categories.length === 1 ? categories[0]!.id : "",
              event_id: null,
            }}
          />
        </>
      )}
    </>
  );
}
