import { PanelLink } from "@/components/PanelLink";
import { StatusBadge } from "@/components/ui";
import { date, money, paidUsing } from "@/lib/format";
import type { ExpenseRow } from "@/lib/types";

/**
 * Expense list. Clicking a row opens it via `hrefFor` (normally the side panel).
 * With `compact` (a panel is open beside it) it renders as a narrow list instead of a table.
 */
export function ExpenseTable({
  rows,
  showMember = true,
  hrefFor = (id) => `/expenses/${id}`,
  activeId,
  compact = false,
}: {
  rows: ExpenseRow[];
  showMember?: boolean;
  hrefFor?: (id: string) => string;
  activeId?: string;
  compact?: boolean;
}) {
  if (compact) {
    return (
      <ul className="card divide-y divide-line-soft overflow-hidden">
        {rows.map((e) => {
          const active = e.id === activeId;
          return (
            <li key={e.id}>
              <PanelLink
                href={hrefFor(e.id)}
                active={active}
                className={`block border-l-[3px] px-3 py-2.5 transition ${active ? "border-crimson bg-crimson/[0.05]" : "border-transparent hover:bg-paper"}`}
              >
                <span className="flex items-baseline justify-between gap-3 text-xs text-muted">
                  <span className="truncate">
                    {e.ref}
                    {showMember && ` · ${e.member_name}`}
                  </span>
                  <span className="shrink-0 text-sm font-semibold tabular-nums text-ink">{money(e.amount)}</span>
                </span>
                <span className="mt-0.5 flex items-center justify-between gap-2">
                  <span className={`truncate text-sm ${active ? "font-semibold" : "font-medium"}`}>{e.title}</span>
                  <StatusBadge status={e.status} />
                </span>
                <span className="mt-0.5 block truncate text-xs text-muted">
                  {date(e.expense_date)} · {e.category_name}
                  {e.event_name && ` · ${e.event_name}`}
                </span>
              </PanelLink>
            </li>
          );
        })}
      </ul>
    );
  }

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
            <th className="num">Amount</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((e) => (
            <tr key={e.id} className="row-link relative cursor-pointer">
              <td className="whitespace-nowrap text-xs text-muted">{e.ref}</td>
              <td className="max-w-[280px]">
                <PanelLink href={hrefFor(e.id)} stretch className="font-medium hover:text-crimson">
                  <span className="line-clamp-1">{e.title}</span>
                </PanelLink>
                <span className="text-xs text-muted">
                  {paidUsing(e)}
                  {e.attachment_count > 0 && ` · ${e.attachment_count} file${e.attachment_count > 1 ? "s" : ""}`}
                </span>
              </td>
              {showMember && <td className="whitespace-nowrap">{e.member_name}</td>}
              <td className="whitespace-nowrap">{date(e.expense_date)}</td>
              <td className="max-w-[200px]">
                <span className="line-clamp-1">{e.category_name}</span>
                {e.event_name && <span className="line-clamp-1 text-xs text-crimson">{e.event_name}</span>}
              </td>
              <td className="num font-semibold">{money(e.amount)}</td>
              <td>
                <StatusBadge status={e.status} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
