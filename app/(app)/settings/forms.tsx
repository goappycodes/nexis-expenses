"use client";

import { useActionState, useState } from "react";
import { changePassword, savePayout, saveProfile } from "./actions";
import type { PayoutDetails, PayoutMethod, Profile } from "@/lib/types";

function Feedback({ state }: { state: { ok?: boolean; error?: string; message?: string } | null }) {
  if (!state) return null;
  return state.error ? (
    <p className="text-sm text-crimson-dark">{state.error}</p>
  ) : (
    <p className="text-sm text-emerald-700">{state.message}</p>
  );
}

export function PayoutForm({ payout }: { payout: PayoutDetails | null }) {
  const [state, action, pending] = useActionState(savePayout, null);
  const [method, setMethod] = useState<PayoutMethod>(payout?.preferred_method ?? "upi");
  return (
    <form action={action} className="space-y-5">
      <fieldset>
        <legend className="label">Preferred way to be reimbursed</legend>
        <div className="grid grid-cols-3 gap-2">
          {(["upi", "bank_transfer", "cash"] as const).map((m) => (
            <label
              key={m}
              className={`flex cursor-pointer items-center justify-center rounded-[10px] border px-3 py-2.5 text-sm transition ${
                method === m ? "border-ink bg-ink text-white" : "border-line bg-white hover:border-ink/40"
              }`}
            >
              <input type="radio" name="preferred_method" value={m} className="sr-only" checked={method === m} onChange={() => setMethod(m)} />
              {m === "upi" ? "UPI" : m === "bank_transfer" ? "Bank transfer" : "Cash"}
            </label>
          ))}
        </div>
      </fieldset>

      <div>
        <label className="label" htmlFor="upi_id">UPI ID</label>
        <input id="upi_id" name="upi_id" className="input" defaultValue={payout?.upi_id ?? ""} placeholder="yourname@okhdfcbank" autoComplete="off" />
      </div>

      <div className="rounded-xl border border-line bg-paper p-4">
        <p className="text-sm font-semibold">Bank account</p>
        <p className="mb-4 text-xs text-muted">Needed for bank transfers; optional otherwise.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="account_holder">Account holder name</label>
            <input id="account_holder" name="account_holder" className="input" defaultValue={payout?.account_holder ?? ""} />
          </div>
          <div>
            <label className="label" htmlFor="bank_name">Bank</label>
            <input id="bank_name" name="bank_name" className="input" defaultValue={payout?.bank_name ?? ""} placeholder="e.g. HDFC Bank" />
          </div>
          <div>
            <label className="label" htmlFor="account_number">Account number</label>
            <input id="account_number" name="account_number" className="input" inputMode="numeric" defaultValue={payout?.account_number ?? ""} autoComplete="off" />
          </div>
          <div>
            <label className="label" htmlFor="account_number_confirm">Confirm account number</label>
            <input id="account_number_confirm" name="account_number_confirm" className="input" inputMode="numeric" defaultValue={payout?.account_number ?? ""} autoComplete="off" />
          </div>
          <div>
            <label className="label" htmlFor="ifsc">IFSC</label>
            <input id="ifsc" name="ifsc" className="input uppercase" defaultValue={payout?.ifsc ?? ""} placeholder="HDFC0001234" />
          </div>
        </div>
      </div>
      <p className="text-xs text-muted">Only you, the approvers and accounts can see these details.</p>
      <div className="flex items-center gap-4">
        <button className="btn btn-crimson" disabled={pending}>{pending ? "Saving…" : "Save payout details"}</button>
        <Feedback state={state} />
      </div>
    </form>
  );
}

export function ProfileForm({ profile }: { profile: Profile }) {
  const [state, action, pending] = useActionState(saveProfile, null);
  return (
    <form action={action} className="space-y-4">
      <div>
        <label className="label" htmlFor="full_name">Full name</label>
        <input id="full_name" name="full_name" className="input" defaultValue={profile.full_name} required />
      </div>
      <div>
        <label className="label" htmlFor="phone">Phone</label>
        <input id="phone" name="phone" className="input" defaultValue={profile.phone ?? ""} inputMode="tel" />
      </div>
      <div>
        <label className="label">Email</label>
        <input className="input bg-paper text-muted" value={profile.email} disabled />
      </div>
      <div className="flex items-center gap-4">
        <button className="btn" disabled={pending}>{pending ? "Saving…" : "Save profile"}</button>
        <Feedback state={state} />
      </div>
    </form>
  );
}

export function PasswordForm() {
  const [state, action, pending] = useActionState(changePassword, null);
  return (
    <form action={action} className="space-y-4">
      <div>
        <label className="label" htmlFor="password">New password</label>
        <input id="password" name="password" type="password" minLength={8} className="input" autoComplete="new-password" required />
      </div>
      <div>
        <label className="label" htmlFor="confirm">Confirm</label>
        <input id="confirm" name="confirm" type="password" minLength={8} className="input" autoComplete="new-password" required />
      </div>
      <div className="flex items-center gap-4">
        <button className="btn btn-ghost" disabled={pending}>{pending ? "Saving…" : "Change password"}</button>
        <Feedback state={state} />
      </div>
    </form>
  );
}
