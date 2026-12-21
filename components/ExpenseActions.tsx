"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { approveExpenses, rejectExpense, reimburseExpenses, withdrawExpense } from "@/app/(app)/expenses/actions";
import { money } from "@/lib/format";
import type { PayoutMethod } from "@/lib/types";

/** Runs a server action; on success goes to `doneHref` (e.g. the next expense in a queue) or refreshes in place. */
function useAction(doneHref?: string) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, onOk?: () => void) => {
    setError(null);
    start(async () => {
      const res = await fn();
      if (!res.ok) setError(res.error ?? "Something went wrong.");
      else {
        onOk?.();
        if (doneHref) router.replace(doneHref, { scroll: false });
        else router.refresh();
      }
    });
  };
  return { pending, error, run };
}

function ErrorText({ error }: { error: string | null }) {
  return error ? <p className="mt-3 text-sm text-crimson-dark">{error}</p> : null;
}

export function OwnerActions({ id, status }: { id: string; status: string }) {
  const { pending, error, run } = useAction();
  return (
    <div className="card p-5">
      <p className="kicker">Your expense</p>
      <p className="mt-2 text-sm text-muted">
        {status === "rejected" ? "Fix what was flagged and resubmit." : "You can still edit or withdraw it until it's approved."}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Link href={`/expenses/${id}/edit`} className="btn btn-crimson btn-sm">
          {status === "rejected" ? "Edit & resubmit" : "Edit"}
        </Link>
        <button
          className="btn btn-ghost btn-sm"
          disabled={pending}
          onClick={() => confirm("Withdraw this expense? It won't be reimbursed.") && run(() => withdrawExpense(id))}
        >
          Withdraw
        </button>
      </div>
      <ErrorText error={error} />
    </div>
  );
}

export function ApproverActions({ id, status, amount, doneHref }: { id: string; status: "submitted" | "approved"; amount: number; doneHref?: string }) {
  const { pending, error, run } = useAction(doneHref);
  const [mode, setMode] = useState<"idle" | "reject">("idle");
  const [note, setNote] = useState("");
  const [reason, setReason] = useState("");

  return (
    <div className="card p-5">
      <p className="kicker">Approval</p>
      {status === "submitted" ? (
        mode === "idle" ? (
          <>
            <label className="label mt-3" htmlFor="approve-note">Note <span className="font-normal text-muted">(optional)</span></label>
            <input id="approve-note" className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Visible to the submitter" />
            <div className="mt-4 flex flex-wrap gap-2">
              <button className="btn btn-crimson btn-sm" disabled={pending} onClick={() => run(() => approveExpenses([id], note))}>
                {pending ? "Approving…" : `Approve ${money(amount)}`}
              </button>
              <button className="btn btn-ghost btn-sm" disabled={pending} onClick={() => setMode("reject")}>Reject</button>
            </div>
          </>
        ) : null
      ) : (
        <>
          <p className="mt-2 text-sm text-muted">Approved and waiting for accounts. You can still pull it back.</p>
          {mode === "idle" && (
            <button className="btn btn-ghost btn-sm mt-4" onClick={() => setMode("reject")}>Revoke approval</button>
          )}
        </>
      )}
      {mode === "reject" && (
        <div className="mt-3">
          <label className="label" htmlFor="reject-reason">Reason</label>
          <textarea
            id="reject-reason"
            className="input"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="What should they fix? e.g. Bill missing, wrong amount"
          />
          <div className="mt-3 flex gap-2">
            <button className="btn btn-sm" disabled={pending || !reason.trim()} onClick={() => run(() => rejectExpense(id, reason), () => setMode("idle"))}>
              {pending ? "Rejecting…" : "Reject expense"}
            </button>
            <button className="btn btn-ghost btn-sm" onClick={() => setMode("idle")}>Cancel</button>
          </div>
        </div>
      )}
      <ErrorText error={error} />
    </div>
  );
}

export function ReimburseForm({
  ids,
  total,
  defaultMethod,
  today,
  compact = false,
  onDone,
  doneHref,
}: {
  ids: string[];
  total: number;
  defaultMethod: PayoutMethod;
  today: string;
  compact?: boolean;
  onDone?: () => void;
  doneHref?: string;
}) {
  const { pending, error, run } = useAction(doneHref);
  const [method, setMethod] = useState<PayoutMethod>(defaultMethod);
  const [paidOn, setPaidOn] = useState(today);
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");

  return (
    <div className={compact ? "" : "card p-5"}>
      {!compact && <p className="kicker">Record reimbursement</p>}
      <fieldset className="mt-3">
        <legend className="label">Paid via</legend>
        <div className="grid grid-cols-3 gap-2">
          {(["upi", "bank_transfer", "cash"] as const).map((m) => (
            <label
              key={m}
              className={`flex cursor-pointer items-center justify-center rounded-[10px] border px-2 py-2 text-[13px] transition ${
                method === m ? "border-ink bg-ink text-white" : "border-line bg-white hover:border-ink/40"
              }`}
            >
              <input type="radio" className="sr-only" checked={method === m} onChange={() => setMethod(m)} />
              {m === "upi" ? "UPI" : m === "cash" ? "Cash" : "Bank"}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label">Paid on</label>
          <input type="date" className="input" max={today} value={paidOn} onChange={(e) => setPaidOn(e.target.value)} />
        </div>
        <div>
          <label className="label">{method === "cash" ? "Receipt / voucher no." : "UTR / reference"}</label>
          <input className="input" value={reference} onChange={(e) => setReference(e.target.value)} placeholder="Optional" />
        </div>
      </div>
      <div className="mt-3">
        <label className="label">Note</label>
        <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional" />
      </div>
      <button
        className="btn btn-crimson mt-4 w-full"
        disabled={pending || !ids.length}
        onClick={() => run(() => reimburseExpenses({ ids, method, paidOn, reference, note }), onDone)}
      >
        {pending ? "Saving…" : `Mark ${money(total)} as paid`}
      </button>
      <ErrorText error={error} />
    </div>
  );
}
