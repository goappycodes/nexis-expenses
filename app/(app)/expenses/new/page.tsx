import { ExpenseForm } from "@/components/ExpenseForm";
import { PageHeader, Notice } from "@/components/ui";
import { requireProfile } from "@/lib/auth";
import { getLookups } from "@/lib/data";
import { todayIST } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import Link from "next/link";

export const metadata = { title: "New expense" };

export default async function NewExpensePage() {
  const profile = await requireProfile();
  const supabase = await createClient();
  const [{ categories, events }, { data: payout }] = await Promise.all([
    getLookups(supabase),
    supabase.from("payout_details").select("user_id").eq("user_id", profile.id).maybeSingle(),
  ]);
  const today = todayIST();

  return (
    <>
      <PageHeader kicker="Submit" title={<>New <span className="serif-em text-crimson">expense</span></>} description="Log what you spent, attach the bill, and it goes straight to the approvers." />
      {!payout && (
        <div className="mb-6">
          <Notice tone="warn">
            You haven&apos;t added your UPI or bank details yet. <Link href="/settings" className="font-semibold underline">Add them now</Link> so accounts can reimburse you.
          </Notice>
        </div>
      )}
      <ExpenseForm
        mode="create"
        userId={profile.id}
        today={today}
        categories={categories}
        events={events}
        initial={{
          id: crypto.randomUUID(),
          title: "",
          description: "",
          expense_date: today,
          amount: "",
          payment_method: "upi",
          category_id: "",
          event_id: null,
        }}
      />
    </>
  );
}
