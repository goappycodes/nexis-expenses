"use client";

import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { addMember, resendInvite, updateMember } from "../actions";
import { ROLE_LABEL } from "@/lib/format";
import type { Role } from "@/lib/types";

export function AddMemberForm() {
  const [state, action, pending] = useActionState(addMember, null);
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-[1fr_1fr_160px_auto] sm:items-end">
      <div>
        <label className="label" htmlFor="full_name">Full name</label>
        <input id="full_name" name="full_name" className="input" required />
      </div>
      <div>
        <label className="label" htmlFor="email">Email</label>
        <input id="email" name="email" type="email" className="input" required />
      </div>
      <div>
        <label className="label" htmlFor="role">Role</label>
        <select id="role" name="role" className="input" defaultValue="member">
          {(Object.keys(ROLE_LABEL) as Role[]).map((r) => (
            <option key={r} value={r}>{ROLE_LABEL[r]}</option>
          ))}
        </select>
      </div>
      <button className="btn btn-crimson" disabled={pending}>{pending ? "Inviting…" : "Send invite"}</button>
      {state && <p className={`text-sm sm:col-span-4 ${state.error ? "text-crimson-dark" : "text-emerald-700"}`}>{state.error ?? state.message}</p>}
    </form>
  );
}

export function MemberControls({ id, role, active, isSelf, neverSignedIn }: { id: string; role: Role; active: boolean; isSelf: boolean; neverSignedIn: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, okMsg?: string) =>
    start(async () => {
      const res = await fn();
      setMsg(res.ok ? okMsg ?? null : res.error ?? "Failed");
      router.refresh();
    });

  if (isSelf) return <span className="text-xs text-muted">You</span>;
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <select
        className="input !min-h-8 !w-auto !py-1 text-xs"
        value={role}
        disabled={pending}
        onChange={(e) => run(() => updateMember(id, { role: e.target.value as Role }), "Role updated")}
        aria-label="Role"
      >
        {(Object.keys(ROLE_LABEL) as Role[]).map((r) => (
          <option key={r} value={r}>{ROLE_LABEL[r]}</option>
        ))}
      </select>
      <button className="btn btn-ghost btn-sm" disabled={pending} onClick={() => run(() => resendInvite(id), "Link sent")}>
        {neverSignedIn ? "Resend invite" : "Send reset link"}
      </button>
      <button
        className="btn btn-ghost btn-sm"
        disabled={pending}
        onClick={() => (active ? confirm("Deactivate this account? They won't be able to sign in. Their expenses are kept.") : true) && run(() => updateMember(id, { active: !active }))}
      >
        {active ? "Deactivate" : "Reactivate"}
      </button>
      {msg && <span className="w-full text-right text-xs text-muted">{msg}</span>}
    </div>
  );
}
