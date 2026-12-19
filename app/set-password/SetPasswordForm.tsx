"use client";

import { useActionState } from "react";
import { setPassword } from "./actions";
import { darkInput } from "@/components/AuthShell";

export function SetPasswordForm() {
  const [state, action, pending] = useActionState(setPassword, null);
  return (
    <form action={action} className="mt-8 space-y-5">
      <label className="block text-sm font-medium text-white/75">
        New password
        <input name="password" type="password" minLength={8} autoComplete="new-password" required className={darkInput} />
      </label>
      <label className="block text-sm font-medium text-white/75">
        Confirm password
        <input name="confirm" type="password" minLength={8} autoComplete="new-password" required className={darkInput} />
      </label>
      {state?.error && <p className="text-sm text-[#ff7a93]">{state.error}</p>}
      <button disabled={pending} className="btn btn-crimson w-full py-3 text-[15px]">
        {pending ? "Saving…" : "Save password & continue"} <span aria-hidden>→</span>
      </button>
    </form>
  );
}
