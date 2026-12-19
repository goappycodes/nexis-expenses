"use client";

import Link from "next/link";
import { useActionState } from "react";
import { signIn } from "./actions";
import { darkInput } from "@/components/AuthShell";

export function LoginForm({ next, notice }: { next?: string; notice?: string }) {
  const [state, action, pending] = useActionState(signIn, null);
  return (
    <form action={action} className="mt-8 space-y-5">
      <input type="hidden" name="next" value={next || "/dashboard"} />
      {notice && <p className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white/75">{notice}</p>}
      <label className="block text-sm font-medium text-white/75">
        Email
        <input name="email" type="email" autoComplete="email" required className={darkInput} placeholder="you@nexisschool.com" />
      </label>
      <label className="block text-sm font-medium text-white/75">
        Password
        <input name="password" type="password" autoComplete="current-password" required className={darkInput} />
      </label>
      {state?.error && <p className="text-sm text-[#ff7a93]">{state.error}</p>}
      <button disabled={pending} className="btn btn-crimson w-full py-3 text-[15px]">
        {pending ? "Signing in…" : "Sign in"} <span aria-hidden>→</span>
      </button>
      <p className="text-center text-sm text-white/45">
        <Link href="/login/forgot" className="underline-offset-4 hover:text-white hover:underline">
          Forgot your password?
        </Link>
      </p>
    </form>
  );
}
