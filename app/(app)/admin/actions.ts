"use server";

import { revalidatePath } from "next/cache";
import { requireProfile } from "@/lib/auth";
import { appUrl, sendPlainEmail } from "@/lib/email";
import { ROLE_LABEL, currentFY } from "@/lib/format";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { ActionState, Role } from "@/lib/types";

const ROLES: Role[] = ["member", "approver", "accounts"];

async function sendInvite(email: string, name: string, role: Role, kind: "invite" | "recovery", invitedBy: string) {
  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.generateLink(
    kind === "invite" ? { type: "invite", email, options: { data: { full_name: name } } } : { type: "recovery", email },
  );
  if (error || !data.properties?.hashed_token) throw new Error(error?.message || "Could not create the sign-in link");
  const link = `${appUrl()}/auth/confirm?token_hash=${data.properties.hashed_token}&type=${kind === "invite" ? "invite" : "recovery"}&next=/set-password`;
  await sendPlainEmail(
    [email],
    `${invitedBy} invited you to NEXIS Expenses`,
    `Welcome to NEXIS Expenses, ${name.split(" ")[0]}`,
    `${invitedBy} added you as ${ROLE_LABEL[role].toLowerCase()}. Set your password to submit expenses and get reimbursed. This link is valid for 24 hours; ask for a new one if it expires.`,
    [
      { label: "Your login", value: email },
      { label: "Role", value: ROLE_LABEL[role] },
    ],
    { label: "Set your password", href: link },
  );
  return data.user?.id;
}

export async function addMember(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const me = await requireProfile(["approver"]);
  const name = String(formData.get("full_name") || "").trim().slice(0, 100);
  const email = String(formData.get("email") || "").trim().toLowerCase();
  const role = String(formData.get("role") || "member") as Role;
  const categoryIds = formData.getAll("categories").map(String).filter((id) => /^[0-9a-f-]{36}$/i.test(id));
  if (name.length < 2) return { error: "Enter their full name." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Enter a valid email." };
  if (!ROLES.includes(role)) return { error: "Choose a role." };

  const admin = createAdminClient();
  const { data: existing } = await admin.from("profiles").select("id").eq("email", email).maybeSingle();
  if (existing) return { error: "Someone with that email is already on the team." };

  try {
    const userId = await sendInvite(email, name, role, "invite", me.full_name || "An approver");
    if (userId) {
      await admin.from("profiles").update({ full_name: name, role }).eq("id", userId);
      if (categoryIds.length) await admin.from("category_heads").insert(categoryIds.map((category_id) => ({ category_id, user_id: userId })));
    }
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not invite them." };
  }
  revalidatePath("/admin/team");
  return { ok: true, message: `Invite emailed to ${email}.` };
}

export async function resendInvite(userId: string): Promise<{ ok: boolean; error?: string }> {
  const me = await requireProfile(["approver"]);
  const admin = createAdminClient();
  const { data: p } = await admin.from("profiles").select("email, full_name, role").eq("id", userId).maybeSingle();
  if (!p) return { ok: false, error: "User not found." };
  try {
    await sendInvite(p.email, p.full_name, p.role as Role, "recovery", me.full_name || "An approver");
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Could not send." };
  }
  return { ok: true };
}

export async function updateMember(userId: string, patch: { role?: Role; active?: boolean }): Promise<{ ok: boolean; error?: string }> {
  const me = await requireProfile(["approver"]);
  if (userId === me.id) return { ok: false, error: "You can't change your own role or access." };
  if (patch.role && !ROLES.includes(patch.role)) return { ok: false, error: "Invalid role." };
  const admin = createAdminClient();
  const update: Record<string, unknown> = {};
  if (patch.role) update.role = patch.role;
  if (typeof patch.active === "boolean") update.active = patch.active;
  const { error } = await admin.from("profiles").update(update).eq("id", userId);
  if (error) return { ok: false, error: error.message };
  if (typeof patch.active === "boolean") {
    // Block sign-in for deactivated users; history and expenses are kept.
    await admin.auth.admin.updateUserById(userId, { ban_duration: patch.active ? "none" : "876000h" });
  }
  revalidatePath("/admin/team");
  return { ok: true };
}

// ---------- Categories & events (RLS lets approvers and accounts write these directly) ----------

export async function addCategory(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireProfile(["approver", "accounts"]);
  const name = String(formData.get("name") || "").trim().slice(0, 80);
  if (name.length < 2) return { error: "Enter a category name." };
  const supabase = await createClient();
  const [budget_start, budget_end] = currentFY();
  const { error } = await supabase.from("categories").insert({ name, budget_start, budget_end });
  if (error) return { error: error.code === "23505" ? "That category already exists." : error.message };
  revalidatePath("/admin/setup");
  return { ok: true, message: `Added “${name}”.` };
}

export async function addEvent(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireProfile(["approver", "accounts"]);
  const name = String(formData.get("name") || "").trim().slice(0, 120);
  const eventDate = String(formData.get("event_date") || "") || null;
  const categoryId = String(formData.get("category_id") || "") || null;
  const budget = parseBudget(formData.get("budget"));
  if (name.length < 2) return { error: "Enter an event name." };
  if (budget === false) return { error: "Budget must be a positive number." };
  const supabase = await createClient();
  const { error } = await supabase.from("events").insert({ name, event_date: eventDate, category_id: categoryId, budget });
  if (error) return { error: error.message };
  revalidatePath("/admin/setup");
  return { ok: true, message: `Added “${name}”.` };
}

/** "" -> null (no budget), invalid -> false. */
function parseBudget(raw: FormDataEntryValue | string | number | null | undefined): number | null | false {
  const s = String(raw ?? "").replace(/[,₹\s]/g, "");
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 && n < 1e12 ? Math.round(n * 100) / 100 : false;
}

type LookupPatch = {
  name?: string;
  description?: string | null;
  default_payee?: "self" | "vendor" | null;
  active?: boolean;
  event_date?: string | null;
  category_id?: string | null;
  budget?: string | number | null;
  budget_start?: string | null;
  budget_end?: string | null;
};

export async function updateLookup(table: "categories" | "events", id: string, patch: LookupPatch) {
  await requireProfile(["approver", "accounts"]);
  if (!["categories", "events"].includes(table)) return { ok: false, error: "Invalid" };
  const clean: Record<string, unknown> = {};
  if (patch.name !== undefined) {
    const n = patch.name.trim().slice(0, 120);
    if (n.length < 2) return { ok: false, error: "Name is too short." };
    clean.name = n;
  }
  if (typeof patch.active === "boolean") clean.active = patch.active;
  if (patch.budget !== undefined) {
    const b = parseBudget(patch.budget);
    if (b === false) return { ok: false, error: "Budget must be a positive number." };
    clean.budget = b;
  }
  const day = (v: string | null | undefined) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  if (table === "events") {
    if (patch.event_date !== undefined) clean.event_date = day(patch.event_date);
    if (patch.category_id !== undefined) clean.category_id = patch.category_id || null;
  } else {
    if (patch.description !== undefined) clean.description = patch.description?.trim().slice(0, 400) || null;
    if (patch.default_payee !== undefined) clean.default_payee = patch.default_payee === "self" || patch.default_payee === "vendor" ? patch.default_payee : null;
    if (patch.budget_start !== undefined) clean.budget_start = day(patch.budget_start);
    if (patch.budget_end !== undefined) clean.budget_end = day(patch.budget_end);
    if (clean.budget_start && clean.budget_end && String(clean.budget_start) > String(clean.budget_end))
      return { ok: false, error: "Budget period ends before it starts." };
  }
  const supabase = await createClient();
  const { error } = await supabase.from(table).update(clean).eq("id", id);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/admin/setup");
  revalidatePath("/dashboard");
  return { ok: true };
}

export async function setHeads(userId: string, categoryIds: string[]): Promise<{ ok: boolean; error?: string }> {
  await requireProfile(["approver"]);
  const ids = categoryIds.filter((id) => /^[0-9a-f-]{36}$/i.test(id));
  const supabase = await createClient();
  const { error: delErr } = await supabase.from("category_heads").delete().eq("user_id", userId);
  if (delErr) return { ok: false, error: delErr.message };
  if (ids.length) {
    const { error } = await supabase.from("category_heads").insert(ids.map((category_id) => ({ category_id, user_id: userId })));
    if (error) return { ok: false, error: error.message };
  }
  revalidatePath("/admin/team");
  return { ok: true };
}
