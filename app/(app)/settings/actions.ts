"use server";

import { revalidatePath } from "next/cache";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { ActionState } from "@/lib/types";

const str = (f: FormData, k: string, max = 120) => String(f.get(k) || "").trim().slice(0, max);

export async function savePayout(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const profile = await requireProfile();
  const preferred = str(formData, "preferred_method");
  const upi = str(formData, "upi_id").toLowerCase();
  const holder = str(formData, "account_holder");
  const bank = str(formData, "bank_name");
  const account = str(formData, "account_number").replace(/\s+/g, "");
  const confirmAccount = str(formData, "account_number_confirm").replace(/\s+/g, "");
  const ifsc = str(formData, "ifsc").toUpperCase();

  if (!["upi", "bank_transfer", "cash"].includes(preferred)) return { error: "Choose how you'd like to be paid." };
  if (upi && !/^[\w.\-]{2,256}@[a-z][a-z0-9.\-]{1,64}$/i.test(upi)) return { error: "That UPI ID doesn't look right (e.g. name@okhdfcbank)." };
  if (preferred === "upi" && !upi) return { error: "Add your UPI ID, or choose another payout method." };
  const anyBank = holder || bank || account || ifsc;
  if (anyBank || preferred === "bank_transfer") {
    if (!holder || !account || !ifsc) return { error: "For bank transfer, fill in account holder, account number and IFSC." };
    if (!/^\d{6,20}$/.test(account)) return { error: "Account number should be 6–20 digits." };
    if (account !== confirmAccount) return { error: "The two account numbers don't match." };
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) return { error: "IFSC should look like HDFC0001234." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("payout_details").upsert({
    user_id: profile.id,
    preferred_method: preferred,
    upi_id: upi || null,
    account_holder: holder || null,
    bank_name: bank || null,
    account_number: account || null,
    ifsc: ifsc || null,
  });
  if (error) return { error: error.message };
  revalidatePath("/settings");
  revalidatePath("/dashboard");
  return { ok: true, message: "Payout details saved." };
}

export async function saveProfile(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const profile = await requireProfile();
  const name = str(formData, "full_name", 100);
  const phone = str(formData, "phone", 20);
  if (name.length < 2) return { error: "Enter your full name." };
  if (phone && !/^[+\d][\d\s-]{6,18}$/.test(phone)) return { error: "That phone number doesn't look right." };
  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update({ full_name: name, phone: phone || null }).eq("id", profile.id);
  if (error) return { error: error.message };
  revalidatePath("/", "layout");
  return { ok: true, message: "Profile saved." };
}

export async function changePassword(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireProfile();
  const password = String(formData.get("password") || "");
  const confirm = String(formData.get("confirm") || "");
  if (password.length < 8) return { error: "Use at least 8 characters." };
  if (password !== confirm) return { error: "The two passwords don't match." };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: error.message };
  return { ok: true, message: "Password changed." };
}
