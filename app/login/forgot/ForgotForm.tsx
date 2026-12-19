"use client";

import Link from "next/link";
import { useActionState } from "react";
import { requestPasswordReset } from "../actions";
import { darkInput } from "@/components/AuthShell";

export function ForgotForm() {
  const [state, action, pending] = useActionState(requestPasswordReset, null);
  return (
    <form action={action} className="mt-8 space-y-5">
      <label className="block text-sm font-medium text-white/75">
        Email
        <input name="email" type="email" autoComplete="email" required className={darkInput} />
      </label>
      {state?.error && <p className="text-sm text-[#ff7a93]">{state.error}</p>}
      {state?.ok && <p className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white/80">{state.message}</p>}
      <button disabled={pending} className="btn btn-crimson w-full py-3 text-[15px]">
        {pending ? "Sending…" : "Email me a reset link"}
      </button>
      <p className="text-center text-sm text-white/45">
        <Link href="/login" className="hover:text-white">← Back to sign in</Link>
      </p>
    </form>
  );
}
