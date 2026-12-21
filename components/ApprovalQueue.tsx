"use client";

import { PanelLink } from "@/components/PanelLink";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { approveExpenses } from "@/app/(app)/expenses/actions";
import { date, money, paidUsing } from "@/lib/format";
import type { ExpenseRow } from "@/lib/types";

export function ApprovalQueue({ rows, activeId }: { rows: ExpenseRow[]; activeId?: string }) {
  const router = useRouter();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<{ tone: "ok" | "err"; text: string } | null>(null);
  const total = useMemo(() => rows.filter((r) => selected.has(r.id)).reduce((s, r) => s + Number(r.amount), 0), [rows, selected]);
  const all = selected.size === rows.length && rows.length > 0;

  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const approve = () =>
    start(async () => {
      setMessage(null);
      const res = await approveExpenses([...selected]);
      if (!res.ok) setMessage({ tone: "err", text: res.error });
      else {
        setMessage({ tone: "ok", text: `Approved ${res.count} expense${res.count === 1 ? "" : "s"}. Accounts has been notified.` });
        setSelected(new Set());
        router.refresh();
      }
    });

  return (
    <>
      <div className="sticky top-[52px] z-20 mb-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-white/95 px-4 py-3 backdrop-blur lg:top-0">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={all} onChange={() => setSelected(all ? new Set() : new Set(rows.map((r) => r.id)))} className="h-4 w-4 accent-[#ef3a5d]" />
          {selected.size ? `${selected.size} selected · ${money(total)}` : "Select all"}
        </label>
        <button className="btn btn-crimson btn-sm" disabled={!selected.size || pending} onClick={approve}>
          {pending ? "Approving…" : `Approve selected`}
        </button>
      </div>
      {message && (
        <p className={`mb-4 rounded-xl border px-4 py-3 text-sm ${message.tone === "ok" ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-crimson/30 bg-crimson/5 text-crimson-dark"}`}>
          {message.text}
        </p>
      )}
      <ul className="card divide-y divide-line-soft overflow-hidden">
        {rows.map((e) => {
          const active = e.id === activeId;
          return (
            <li key={e.id} className={`flex items-start gap-3 border-l-[3px] pl-3 transition ${active ? "border-crimson bg-crimson/[0.05]" : selected.has(e.id) ? "border-transparent bg-crimson/[0.02]" : "border-transparent hover:bg-paper"}`}>
              <input type="checkbox" checked={selected.has(e.id)} onChange={() => toggle(e.id)} className="mt-3.5 h-4 w-4 shrink-0 accent-[#ef3a5d]" aria-label={`Select ${e.ref}`} />
              <PanelLink href={`/approvals?view=${e.id}`} active={active} className="block min-w-0 flex-1 py-2.5 pr-4">
                <span className="flex items-baseline justify-between gap-3 text-xs text-muted">
                  <span className="truncate">
                    {e.ref} · {e.member_name} · {date(e.submitted_at)}
                  </span>
                  <span className="shrink-0 text-[15px] font-semibold tabular-nums text-ink">{money(e.amount)}</span>
                </span>
                <span className={`mt-0.5 block truncate text-[15px] ${active ? "font-semibold" : "font-medium"}`}>{e.title}</span>
                <span className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-muted">
                  <span>{date(e.expense_date)}</span>
                  <span>{paidUsing(e)}</span>
                  <span>{e.category_name}</span>
                  {e.event_name && <span className="text-crimson">{e.event_name}</span>}
                  <span className={e.attachment_count ? "" : "font-semibold text-amber-700"}>
                    {e.attachment_count ? `${e.attachment_count} bill${e.attachment_count > 1 ? "s" : ""}` : "No bill"}
                  </span>
                </span>
              </PanelLink>
            </li>
          );
        })}
      </ul>
    </>
  );
}
