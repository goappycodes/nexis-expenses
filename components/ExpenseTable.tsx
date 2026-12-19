import Link from "next/link";
import { StatusBadge } from "@/components/ui";
import { date, money, SPEND_LABEL } from "@/lib/format";
import type { ExpenseRow } from "@/lib/types";

export function ExpenseTable({ rows, showMember = true }: { rows: ExpenseRow[]; showMember?: boolean }) {
  return (
    <div className="card overflow-x-auto">
      <table className="table min-w-[760px]">
        <thead>
          <tr>
            <th>Ref</th>
            <th>Expense</th>
            {showMember && <th>Member</th>}
            <th>Date</th>
            <th>Category / event</th>
            <th className="text-right">Amount</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((e) => (
            <tr key={e.id} className="row-link">
              <td className="whitespace-nowrap text-xs text-muted">
                <Link href={`/expenses/${e.id}`} className="hover:text-ink">{e.ref}</Link>
              </td>
              <td className="max-w-[280px]">
                <Link href={`/expenses/${e.id}`} className="font-medium hover:text-crimson">
                  <span className="line-clamp-1">{e.title}</span>
                </Link>
                <span className="text-xs text-muted">
                  {SPEND_LABEL[e.payment_method]}
                  {e.attachment_count > 0 && ` · ${e.attachment_count} file${e.attachment_count > 1 ? "s" : ""}`}
                </span>
              </td>
              {showMember && <td className="whitespace-nowrap">{e.member_name}</td>}
              <td className="whitespace-nowrap">{date(e.expense_date)}</td>
              <td className="max-w-[200px]">
                <span className="line-clamp-1">{e.category_name}</span>
                {e.event_name && <span className="line-clamp-1 text-xs text-crimson">{e.event_name}</span>}
              </td>
              <td className="whitespace-nowrap text-right font-semibold tabular-nums">{money(e.amount)}</td>
              <td><StatusBadge status={e.status} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
