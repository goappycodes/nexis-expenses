"use client";

import { PanelLink } from "@/components/PanelLink";
import { useMemo, useState } from "react";
import { ReimburseForm } from "@/components/ExpenseActions";
import { date, maskAccount, money, PAYOUT_LABEL } from "@/lib/format";
import type { ExpenseRow, PayoutMethod } from "@/lib/types";

export type PayTo = {
  preferred_method: PayoutMethod | null;
  upi_id: string | null;
  account_holder: string | null;
  bank_name: string | null;
  account_number: string | null;
  ifsc: string | null;
};

export function PayoutGroup({
  name,
  email,
  kind,
  rows,
  payout,
  today,
  activeId,
  stacked = false,
}: {
  name: string;
  email: string;
  kind: "self" | "vendor";
  rows: ExpenseRow[];
  payout: PayTo | null;
  today: string;
  activeId?: string;
  /** Narrow layout, used while the expense panel is open beside the list. */
  stacked?: boolean;
}) {
  const [selected, setSelected] = useState<Set<string>>(new Set(rows.map((r) => r.id)));
  const total = useMemo(() => rows.filter((r) => selected.has(r.id)).reduce((s, r) => s + Number(r.amount), 0), [rows, selected]);

  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  return (
    <section className="card overflow-hidden">
      <header className="flex flex-col gap-3 border-b border-line bg-paper px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="kicker mb-1">{kind === "vendor" ? "Vendor" : "Reimburse team member"}</p>
          <p className="display text-2xl">{name}</p>
          <p className="text-xs text-muted">{email}</p>
        </div>
        <p className="display text-3xl tabular-nums text-crimson">{money(rows.reduce((s, r) => s + Number(r.amount), 0))}</p>
      </header>
      <div className={`grid gap-0 ${stacked ? "" : "lg:grid-cols-[1fr_340px]"}`}>
        <div className="px-5 py-3">
          <ul className="divide-y divide-line-soft">
            {rows.map((e) => (
              <li key={e.id} className={`-mx-2 flex items-center gap-3 rounded-lg px-2 py-2 ${e.id === activeId ? "bg-crimson/[0.06]" : ""}`}>
                <input type="checkbox" checked={selected.has(e.id)} onChange={() => toggle(e.id)} className="h-4 w-4 accent-[#ef3a5d]" aria-label={`Include ${e.ref}`} />
                <PanelLink href={`/payouts?view=${e.id}`} active={e.id === activeId} className="block min-w-0 flex-1 hover:text-crimson">
                  <span className="block truncate text-sm font-medium">{e.title}</span>
                  <span className="text-xs text-muted">
                    {e.ref} · {date(e.expense_date)} · {e.category_name}
                    {kind === "vendor" ? ` · raised by ${e.member_name}` : ""}
                    {e.approved_by_name ? ` · approved by ${e.approved_by_name}` : ""}
                  </span>
                </PanelLink>
                <span className="shrink-0 text-sm font-semibold tabular-nums">{money(e.amount)}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className={`border-t border-line p-5 ${stacked ? "" : "lg:border-t-0 lg:border-l"}`}>
          <p className="kicker">Pay to</p>
          {payout ? (
            <dl className="mt-2 space-y-1.5 text-sm">
              {payout.preferred_method && <div className="flex justify-between gap-3"><dt className="text-muted">Prefers</dt><dd className="font-medium">{PAYOUT_LABEL[payout.preferred_method]}</dd></div>}
              {payout.upi_id && <div className="flex justify-between gap-3"><dt className="text-muted">UPI</dt><dd className="select-all font-medium break-all">{payout.upi_id}</dd></div>}
              {payout.account_number && (
                <>
                  <div className="flex justify-between gap-3"><dt className="text-muted">A/c</dt><dd className="select-all font-medium" title={maskAccount(payout.account_number)}>{payout.account_number}</dd></div>
                  <div className="flex justify-between gap-3"><dt className="text-muted">IFSC</dt><dd className="select-all font-medium">{payout.ifsc}</dd></div>
                  <div className="flex justify-between gap-3"><dt className="text-muted">Name</dt><dd className="font-medium">{payout.account_holder}</dd></div>
                  {payout.bank_name && <div className="flex justify-between gap-3"><dt className="text-muted">Bank</dt><dd className="font-medium">{payout.bank_name}</dd></div>}
                </>
              )}
            </dl>
          ) : (
            <p className="mt-2 text-sm font-medium text-amber-700">
              No UPI/bank details on file — {kind === "vendor" ? "add them under Vendors, or pay in cash." : "pay in cash or ask them to add details."}
            </p>
          )}
          <ReimburseForm compact ids={[...selected]} total={total} defaultMethod={payout?.preferred_method ?? (payout?.upi_id ? "upi" : payout?.account_number ? "bank_transfer" : "cash")} today={today} />
        </div>
      </div>
    </section>
  );
}
