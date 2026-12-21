import Link from "next/link";
import { ExpensePanel, SplitView } from "@/components/ExpenseDetail";
import { PayoutGroup, type PayTo } from "@/components/PayoutGroup";
import { EmptyState, PageHeader } from "@/components/ui";
import { requireProfile } from "@/lib/auth";
import { fetchAllExpenses, sumAmount } from "@/lib/data";
import { money, todayIST } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { ExpenseRow, PayoutDetails, Vendor } from "@/lib/types";

export const metadata = { title: "Pay" };

export default async function PayoutsPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const { view } = await searchParams;
  const profile = await requireProfile(["accounts"]);
  const supabase = await createClient();
  const rows = await fetchAllExpenses(supabase, { status: "approved", sort: "date_asc" });

  const userIds = [...new Set(rows.filter((r) => r.payee === "self").map((r) => r.user_id))];
  const vendorIds = [...new Set(rows.filter((r) => r.payee === "vendor" && r.vendor_id).map((r) => r.vendor_id!))];
  const [{ data: payouts }, { data: vendors }] = await Promise.all([
    userIds.length ? supabase.from("payout_details").select("*").in("user_id", userIds) : Promise.resolve({ data: [] }),
    vendorIds.length ? supabase.from("vendors").select("*").in("id", vendorIds) : Promise.resolve({ data: [] }),
  ]);

  // One group per payee: a team member to reimburse, or a vendor to pay.
  const groups = new Map<string, { kind: "self" | "vendor"; name: string; email: string; rows: ExpenseRow[]; payout: PayTo | null }>();
  for (const r of rows) {
    const key = r.payee === "vendor" ? `v:${r.vendor_id}` : `u:${r.user_id}`;
    if (!groups.has(key)) {
      if (r.payee === "vendor") {
        const v = ((vendors ?? []) as Vendor[]).find((x) => x.id === r.vendor_id) ?? null;
        groups.set(key, {
          kind: "vendor",
          name: r.vendor_name ?? "Vendor",
          email: [v?.contact_name, v?.phone, v?.gstin && `GSTIN ${v.gstin}`].filter(Boolean).join(" · "),
          rows: [],
          payout: v ? { preferred_method: null, upi_id: v.upi_id, account_holder: v.account_holder, bank_name: v.bank_name, account_number: v.account_number, ifsc: v.ifsc } : null,
        });
      } else {
        const p = ((payouts ?? []) as PayoutDetails[]).find((x) => x.user_id === r.user_id) ?? null;
        groups.set(key, { kind: "self", name: r.member_name, email: r.member_email, rows: [], payout: p });
      }
    }
    groups.get(key)!.rows.push(r);
  }
  const sorted = [...groups.entries()].sort((a, b) => sumAmount(b[1].rows) - sumAmount(a[1].rows));
  const today = todayIST();
  const vendorCount = sorted.filter(([, g]) => g.kind === "vendor").length;

  // After paying one from the panel, open the next unpaid expense in the same order as on screen.
  const ordered = sorted.flatMap(([, g]) => g.rows);
  const at = view ? ordered.findIndex((r) => r.id === view) : -1;
  const next = at >= 0 ? (ordered[at + 1] ?? ordered[at - 1]) : undefined;
  const doneHref = next ? `/payouts?view=${next.id}` : "/payouts";

  return (
    <>
      <PageHeader
        kicker="Accounts"
        title={<>Ready to <span className="serif-em text-crimson">pay</span></>}
        description={
          rows.length
            ? `${money(sumAmount(rows))} across ${rows.length} approved expense${rows.length === 1 ? "" : "s"}: ${[
                sorted.length - vendorCount && `${sorted.length - vendorCount} ${sorted.length - vendorCount === 1 ? "person" : "people"} to reimburse`,
                vendorCount && `${vendorCount} vendor${vendorCount === 1 ? "" : "s"} to pay`,
              ]
                .filter(Boolean)
                .join(" and ")}. Pay each once, then record how you paid.`
            : undefined
        }
        actions={<Link href="/payouts/history" className="btn btn-ghost">Payment history</Link>}
      />
      <SplitView panel={view ? <ExpensePanel id={view} profile={profile} closeHref="/payouts" doneHref={doneHref} /> : undefined}>
        {sorted.length ? (
          <div className="space-y-5">
            {sorted.map(([key, g]) => (
              <PayoutGroup key={key} kind={g.kind} name={g.name} email={g.email} rows={g.rows} payout={g.payout} today={today} activeId={view} stacked={!!view} />
            ))}
          </div>
        ) : (
          <EmptyState title="Nothing to pay" body="Approved expenses appear here, grouped by the person or vendor to be paid." />
        )}
      </SplitView>
    </>
  );
}
