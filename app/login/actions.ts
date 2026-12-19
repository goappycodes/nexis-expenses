"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { appUrl, sendPlainEmail } from "@/lib/email";
import type { ActionState } from "@/lib/types";

export async function signIn(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const email = String(formData.get("email") || "").trim().toLowerCase();
  const password = String(formData.get("password") || "");
  const next = String(formData.get("next") || "/dashboard");
  if (!email || !password) return { error: "Enter your email and password." };

  const supabase = await createClient();
  const { data: auth, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !auth.user) return { error: "That email and password don't match an active account." };

  const { data: profile } = await supabase.from("profiles").select("active").eq("id", auth.user.id).maybeSingle();
  if (profile && !profile.active) {
    await supabase.auth.signOut();
    return { error: "Your account has been deactivated. Contact an approver." };
  }

  redirect(next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard");
}

export async function requestPasswordReset(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const email = String(formData.get("email") || "").trim().toLowerCase();
  if (!email) return { error: "Enter your email." };

  const admin = createAdminClient();
  const { data: profile } = await admin.from("profiles").select("id, active, full_name").eq("email", email).maybeSingle();

  // Same answer whether or not the account exists.
  const done = { ok: true, message: "If that email has an account, a reset link is on its way." };
  if (!profile?.active) return done;

  const { data, error } = await admin.auth.admin.generateLink({ type: "recovery", email });
  if (error || !data.properties?.hashed_token) {
    console.error("[reset] generateLink failed", error);
    return done;
  }
  const link = `${appUrl()}/auth/confirm?token_hash=${data.properties.hashed_token}&type=recovery&next=/set-password`;
  await sendPlainEmail(
    [email],
    "Reset your NEXIS Expenses password",
    "Reset your password",
    `Hi ${profile.full_name || "there"}, use the button below to choose a new password. The link expires in 1 hour.`,
    [],
    { label: "Choose a new password", href: link },
  );
  return done;
}
