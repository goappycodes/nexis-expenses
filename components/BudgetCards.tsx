import Link from "next/link";
import { date, money } from "@/lib/format";
import type { BudgetLine } from "@/lib/budgets";

/** Budget vs spend meter: one hue; paid is solid, not-yet-paid is lighter. */
function Meter({ line }: { line: BudgetLine }) {
  const { budget, committed, paid } = line;
  const scale = Math.max(budget ?? 0, committed, 1);
  const paidPct = (paid / scale) * 100;
  const openPct = ((committed - paid) / scale) * 100;
  return (
    <div
      className="flex h-1.5 w-full min-w-[90px] gap-[2px] overflow-hidden rounded-full bg-paper-2"
      title={`Paid ${money(paid)} · not yet paid ${money(committed - paid)}`}
    >
      {paidPct > 0 && <div className="h-1.5 rounded-l-full bg-crimson" style={{ width: `${paidPct}%` }} />}
      {openPct > 0 && <div className="h-1.5 bg-crimson/35" style={{ width: `${openPct}%` }} />}
    </div>
  );
}

/** Compact budget table: one row per category or event. */
export function BudgetGrid({ lines, empty, label = "Category" }: { lines: BudgetLine[]; empty?: string; label?: string }) {
  if (!lines.length) return empty ? <p className="text-sm text-muted">{empty}</p> : null;
  const showPeriod = lines.some((l) => l.period?.[0]);
  return (
    <div className="card overflow-x-auto">
      <table className="table min-w-[760px]">
        <thead>
          <tr>
            <th>{label}</th>
            {showPeriod && <th>Period</th>}
            <th className="num">Budget</th>
            <th className="num">Spent</th>
            <th className="w-[22%]" />
            <th className="num">Left</th>
            <th className="num">Paid</th>
            <th className="num">Awaiting approval</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l) => {
            const over = l.budget != null && l.committed > l.budget;
            return (
              <tr key={`${l.kind}-${l.id}`} className="row-link">
                <td className="font-medium">
                  <Link href={l.href} className="hover:text-crimson">{l.name}</Link>
                </td>
                {showPeriod && (
                  <td className="whitespace-nowrap text-xs text-muted">
                    {l.period?.[0] ? `${date(l.period[0])} – ${date(l.period[1])}` : "—"}
                  </td>
                )}
                <td className="num">{l.budget != null ? money(l.budget, { short: true }) : <span className="text-muted">—</span>}</td>
                <td className={`num font-semibold ${over ? "text-crimson-dark" : ""}`}>{money(l.committed, { short: true })}</td>
                <td>
                  <Meter line={l} />
                </td>
                <td className={`num ${over ? "font-semibold text-crimson-dark" : ""}`}>
                  {l.budget == null ? <span className="text-muted">—</span> : over ? `−${money(l.committed - l.budget, { short: true })}` : money(l.budget - l.committed, { short: true })}
                </td>
                <td className="num text-ink-2">{money(l.paid, { short: true })}</td>
                <td className="num text-ink-2">{l.pending > 0 ? money(l.pending, { short: true }) : <span className="text-muted">—</span>}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
