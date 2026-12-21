import { PageHeader } from "@/components/ui";
import { requireProfile } from "@/lib/auth";
import { date, initials, ROLE_LABEL } from "@/lib/format";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Profile } from "@/lib/types";
import { AddMemberForm, HeadsEditor, MemberControls } from "./TeamClient";

export const metadata = { title: "Team" };

export default async function TeamPage() {
  const me = await requireProfile(["approver"]);
  const admin = createAdminClient();
  const [{ data: profiles }, { data: payouts }, { data: users }, { data: categories }, { data: heads }] = await Promise.all([
    admin.from("profiles").select("*").order("active", { ascending: false }).order("full_name"),
    admin.from("payout_details").select("user_id, preferred_method"),
    admin.auth.admin.listUsers({ perPage: 1000 }),
    admin.from("categories").select("id, name").eq("active", true).order("sort_order"),
    admin.from("category_heads").select("user_id, category_id"),
  ]);
  const cats = (categories ?? []) as { id: string; name: string }[];
  const headsOf = (uid: string) => (heads ?? []).filter((h) => h.user_id === uid).map((h) => h.category_id as string);
  const hasPayout = new Set((payouts ?? []).map((p) => p.user_id));
  const lastSignIn = new Map((users?.users ?? []).map((u) => [u.id, u.last_sign_in_at]));
  const list = (profiles ?? []) as Profile[];

  return (
    <>
      <PageHeader
        kicker="Manage"
        title={<>The <span className="serif-em text-crimson">team</span></>}
        description="Invite people by email. Category heads add expenses and see only their categories; approvers (founders) and accounts see everything."
      />
      <section className="card mb-6 p-5 sm:p-6">
        <p className="kicker mb-4">Invite someone</p>
        <AddMemberForm categories={cats} />
      </section>
      <div className="card overflow-x-auto">
        <table className="table min-w-[980px]">
          <thead>
            <tr>
              <th>Person</th>
              <th>Role</th>
              <th>Head of</th>
              <th>Payout details</th>
              <th>Last sign-in</th>
              <th className="text-right">Manage</th>
            </tr>
          </thead>
          <tbody>
            {list.map((p) => {
              const signedIn = lastSignIn.get(p.id);
              return (
                <tr key={p.id} className={p.active ? "" : "opacity-50"}>
                  <td>
                    <div className="flex items-center gap-3">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-ink text-xs font-semibold text-white">{initials(p.full_name || p.email)}</span>
                      <div>
                        <p className="font-medium">{p.full_name} {!p.active && <span className="text-xs text-crimson">(deactivated)</span>}</p>
                        <p className="text-xs text-muted">{p.email}</p>
                      </div>
                    </div>
                  </td>
                  <td>{ROLE_LABEL[p.role]}</td>
                  <td className="min-w-[220px]">
                    <HeadsEditor userId={p.id} categories={cats} selected={headsOf(p.id)} />
                  </td>
                  <td>{hasPayout.has(p.id) ? "✓ Added" : <span className="text-amber-700">Missing</span>}</td>
                  <td className="whitespace-nowrap text-muted">{signedIn ? date(signedIn) : "Invite pending"}</td>
                  <td>
                    <MemberControls id={p.id} role={p.role} active={p.active} isSelf={p.id === me.id} neverSignedIn={!signedIn} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
