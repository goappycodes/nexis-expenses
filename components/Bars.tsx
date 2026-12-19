import Link from "next/link";
import { money } from "@/lib/format";

export type BarDatum = { key: string; label: string; value: number; count: number; href?: string };

/** Ranked horizontal bars: one series, one hue, value labelled at the end. */
export function BarList({ data, empty = "No data" }: { data: BarDatum[]; empty?: string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const total = data.reduce((s, d) => s + d.value, 0) || 1;
  if (!data.length) return <p className="py-6 text-sm text-muted">{empty}</p>;
  return (
    <ul className="space-y-3">
      {data.map((d) => {
        const inner = (
          <>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0 truncate">{d.label}</span>
              <span className="shrink-0 tabular-nums">
                <strong className="font-semibold">{money(d.value, { short: true })}</strong>
                <span className="ml-2 text-xs text-muted">{Math.round((d.value / total) * 100)}% · {d.count}</span>
              </span>
            </div>
            <div className="mt-1.5 h-2 w-full rounded-full bg-paper-2">
              <div className="h-2 rounded-full bg-crimson transition-[width] duration-700" style={{ width: `${Math.max(1.5, (d.value / max) * 100)}%` }} />
            </div>
          </>
        );
        const title = `${d.label}: ${money(d.value)} across ${d.count} expense${d.count === 1 ? "" : "s"}`;
        return (
          <li key={d.key} title={title}>
            {d.href ? (
              <Link href={d.href} className="block rounded-md hover:opacity-80">
                {inner}
              </Link>
            ) : (
              inner
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Monthly columns: one hue; hover shows the exact value. */
export function MonthColumns({ data }: { data: { key: string; label: string; value: number; count: number }[] }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  if (!data.length) return <p className="py-6 text-sm text-muted">No data</p>;
  return (
    <div>
      <div className="flex h-52 items-end gap-[2px] border-b border-line">
        {data.map((d) => (
          <div key={d.key} className="group relative flex h-full flex-1 flex-col justify-end" title={`${d.label}: ${money(d.value)} · ${d.count} expenses`}>
            <span className="pointer-events-none absolute -top-1 left-1/2 z-10 hidden -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-md bg-ink px-2 py-1 text-[11px] text-white group-hover:block">
              {d.label} · {money(d.value, { short: true })}
            </span>
            <div
              className="mx-auto w-full max-w-10 rounded-t-[4px] bg-crimson/85 transition group-hover:bg-crimson"
              style={{ height: `${d.value ? Math.max(2, (d.value / max) * 100) : 0}%` }}
            />
          </div>
        ))}
      </div>
      <div className="mt-2 flex gap-[2px]">
        {data.map((d, i) => (
          <span key={d.key} className="flex-1 text-center text-[10px] text-muted">
            {data.length <= 12 || i % 2 === 0 ? d.label.split(" ")[0] : ""}
          </span>
        ))}
      </div>
    </div>
  );
}
