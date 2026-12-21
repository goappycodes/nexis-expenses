import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Profile, Role } from "@/lib/types";

/** The signed-in user's profile, or null. Cached per request. */
export const getCurrentProfile = cache(async (): Promise<Profile | null> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) return null;
  const { data: profile } = await supabase.from("profiles").select("*").eq("id", userId).maybeSingle();
  return (profile as Profile | null) ?? null;
});

export async function requireProfile(roles?: Role[]): Promise<Profile> {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/login?error=account");
  if (!profile.active) redirect("/login?error=inactive");
  if (roles && !roles.includes(profile.role)) redirect("/dashboard");
  return profile;
}

/** Categories the user heads, with names. Cached per request. */
export const getHeadedCategories = cache(async (userId: string) => {
  const supabase = await createClient();
  const { data } = await supabase
    .from("category_heads")
    .select("category_id, categories(id, name, active)")
    .eq("user_id", userId);
  return (data ?? [])
    .map((r) => r.categories as unknown as { id: string; name: string; active: boolean } | null)
    .filter((c): c is { id: string; name: string; active: boolean } => Boolean(c));
});

export const isStaff = (p: Pick<Profile, "role">) => p.role === "approver" || p.role === "accounts";

/** Who can file expenses: approvers anywhere, everyone else only as a category head. */
export async function canSubmit(p: Profile) {
  if (p.role === "approver" || p.role === "accounts") return true;
  return (await getHeadedCategories(p.id)).some((c) => c.active);
}
