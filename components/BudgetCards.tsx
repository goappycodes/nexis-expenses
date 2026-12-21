import Link from "next/link";
import { date, money } from "@/lib/format";
import type { BudgetLine } from "@/lib/budgets";

/** Budget vs spend meter: one hue; paid is solid, not-yet-paid is lighter. */
export function BudgetCard({ line }: { line: BudgetLine }) {
  const { budget, committed, paid, pending } = line;
  const over = budget != null && committed > budget;
  const scale = Math.max(budget ?? 0, committed, 1);
  const paidPct = (paid / scale) * 100;
  const openPct = ((committed - paid) / scale) * 100;
  return (
    <Link href={line.href} className="card block p-5 transition hover:-translate-y-0.5 hover:border-ink/30">
      <div className="flex items-baseline justify-between gap-3">
        <p className="kicker">{line.kind === "event" ? "Event" : "Category"}</p>
        {line.period?.[0] && <p className="text-[11px] text-muted">{date(line.period[0])} – {date(line.period[1])}</p>}
      </div>
      <p className="display mt-2 text-2xl">{line.name}</p>
      <p className="mt-3 text-sm tabular-nums">
        <strong className={`text-lg ${over ? "text-crimson-dark" : ""}`}>{money(committed, { short: true })}</strong>
        <span className="text-muted">{budget != null ? ` of ${money(budget, { short: true })}` : " spent · no budget set"}</span>
      </p>
      <div className="mt-2 flex h-2 w-full gap-[2px] overflow-hidden rounded-full bg-paper-2" title={`Paid ${money(paid)} · not yet paid ${money(committed - paid)}`}>
        {paidPct > 0 && <div className="h-2 rounded-l-full bg-crimson" style={{ width: `${paidPct}%` }} />}
        {openPct > 0 && <div className="h-2 bg-crimson/35" style={{ width: `${openPct}%` }} />}
        {budget != null && over && <span className="sr-only">Over budget</span>}
      </div>
      <p className="mt-2 text-xs text-muted">
        {budget != null ? (
          over ? (
            <span className="font-semibold text-crimson-dark">Over budget by {money(committed - budget, { short: true })}</span>
          ) : (
            <>{money(budget - committed, { short: true })} left</>
          )
        ) : (
          <>{line.count} expense{line.count === 1 ? "" : "s"}</>
        )}
        {" · "}paid {money(paid, { short: true })}
        {pending > 0 && <> · {money(pending, { short: true })} awaiting approval</>}
      </p>
    </Link>
  );
}

export function BudgetGrid({ lines, empty }: { lines: BudgetLine[]; empty?: string }) {
  if (!lines.length) return empty ? <p className="text-sm text-muted">{empty}</p> : null;
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {lines.map((l) => <BudgetCard key={`${l.kind}-${l.id}`} line={l} />)}
    </div>
  );
}
