"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { approveExpenses } from "@/app/(app)/expenses/actions";
import { date, money, SPEND_LABEL } from "@/lib/format";
import type { ExpenseRow } from "@/lib/types";

export function ApprovalQueue({ rows }: { rows: ExpenseRow[] }) {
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
      <div className="sticky top-[52px] z-20 mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-white/95 px-4 py-3 backdrop-blur lg:top-0">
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
      <ul className="space-y-3">
        {rows.map((e) => (
          <li key={e.id} className={`card flex gap-4 p-4 transition sm:p-5 ${selected.has(e.id) ? "border-crimson/50 bg-crimson/[0.02]" : ""}`}>
            <input type="checkbox" checked={selected.has(e.id)} onChange={() => toggle(e.id)} className="mt-1.5 h-4 w-4 shrink-0 accent-[#ef3a5d]" aria-label={`Select ${e.ref}`} />
            <div className="min-w-0 flex-1">
              <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <p className="text-xs text-muted">
                    {e.ref} · {e.member_name} · submitted {date(e.submitted_at)}
                  </p>
                  <Link href={`/expenses/${e.id}`} className="mt-1 block text-[17px] font-semibold hover:text-crimson">
                    {e.title}
                  </Link>
                </div>
                <p className="display shrink-0 text-2xl tabular-nums">{money(e.amount)}</p>
              </div>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                <span>{date(e.expense_date)}</span>
                <span>{SPEND_LABEL[e.payment_method]}</span>
                <span>{e.category_name}</span>
                {e.event_name && <span className="text-crimson">{e.event_name}</span>}
                <span className={e.attachment_count ? "" : "font-semibold text-amber-700"}>
                  {e.attachment_count ? `${e.attachment_count} attachment${e.attachment_count > 1 ? "s" : ""}` : "No bill attached"}
                </span>
              </div>
              {e.description && <p className="mt-2 line-clamp-2 text-sm text-ink-2">{e.description}</p>}
              <Link href={`/expenses/${e.id}`} className="mt-3 inline-block text-sm font-semibold text-crimson hover:underline">
                Review, view bills, or reject →
              </Link>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
