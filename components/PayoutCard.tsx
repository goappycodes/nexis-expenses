import Link from "next/link";
import { maskAccount, PAYOUT_LABEL } from "@/lib/format";
import type { PayoutDetails } from "@/lib/types";

export function PayoutCard({ payout, name, reveal, canEdit = false, compact = false, label }: { payout: PayoutDetails | null; name: string; reveal: boolean; canEdit?: boolean; compact?: boolean; label?: string }) {
  const rows: [string, string | null | undefined][] = payout
    ? [
        ["Prefers", PAYOUT_LABEL[payout.preferred_method]],
        ["UPI ID", payout.upi_id],
        ["Account holder", payout.account_holder],
        ["Bank", payout.bank_name],
        ["Account no.", reveal ? payout.account_number : maskAccount(payout.account_number)],
        ["IFSC", payout.ifsc],
      ]
    : [];
  return (
    <div className={compact ? "" : "card p-5"}>
      {!compact && <p className="kicker">{label ?? "Reimburse to"} · {name}</p>}
      {payout ? (
        <dl className="mt-3 space-y-2 text-sm">
          {rows
            .filter(([, v]) => v)
            .map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4">
                <dt className="text-muted">{k}</dt>
                <dd className="select-all text-right font-medium break-all">{v}</dd>
              </div>
            ))}
        </dl>
      ) : (
        <p className="mt-3 text-sm text-muted">
          No payout details yet.{" "}
          {canEdit && (
            <Link href="/settings" className="font-semibold text-crimson hover:underline">
              Add them
            </Link>
          )}
        </p>
      )}
    </div>
  );
}
