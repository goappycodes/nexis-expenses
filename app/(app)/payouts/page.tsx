import Link from "next/link";
import { PayoutGroup } from "@/components/PayoutGroup";
import { EmptyState, PageHeader } from "@/components/ui";
import { requireProfile } from "@/lib/auth";
import { fetchAllExpenses, sumAmount } from "@/lib/data";
import { money, todayIST } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { ExpenseRow, PayoutDetails } from "@/lib/types";

export const metadata = { title: "Reimburse" };

export default async function PayoutsPage() {
  await requireProfile(["accounts"]);
  const supabase = await createClient();
  const rows = await fetchAllExpenses(supabase, { status: "approved", sort: "date_asc" });
  const userIds = [...new Set(rows.map((r) => r.user_id))];
  const { data: payouts } = userIds.length
    ? await supabase.from("payout_details").select("*").in("user_id", userIds)
    : { data: [] as PayoutDetails[] };

  const groups = new Map<string, ExpenseRow[]>();
  rows.forEach((r) => groups.set(r.user_id, [...(groups.get(r.user_id) ?? []), r]));
  const sorted = [...groups.entries()].sort((a, b) => sumAmount(b[1]) - sumAmount(a[1]));
  const today = todayIST();

  return (
    <>
      <PageHeader
        kicker="Accounts"
        title={<>Ready to <span className="serif-em text-crimson">reimburse</span></>}
        description={
          rows.length
            ? `${money(sumAmount(rows))} across ${rows.length} approved expense${rows.length === 1 ? "" : "s"} for ${groups.size} ${groups.size === 1 ? "person" : "people"}. Pay each person once, then record how you paid.`
            : undefined
        }
        actions={<Link href="/payouts/history" className="btn btn-ghost">Payout history</Link>}
      />
      {sorted.length ? (
        <div className="space-y-6">
          {sorted.map(([userId, list]) => (
            <PayoutGroup
              key={userId}
              name={list[0]!.member_name}
              email={list[0]!.member_email}
              rows={list}
              payout={((payouts ?? []) as PayoutDetails[]).find((p) => p.user_id === userId) ?? null}
              today={today}
            />
          ))}
        </div>
      ) : (
        <EmptyState title="Nothing to pay" body="Approved expenses will appear here, grouped by person." />
      )}
    </>
  );
}
