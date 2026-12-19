import { Sidebar, type NavItem } from "@/components/Sidebar";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { initials, ROLE_LABEL } from "@/lib/format";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const profile = await requireProfile();
  const supabase = await createClient();

  let pendingApprovals = 0;
  let pendingPayouts = 0;
  if (profile.role === "approver") {
    const { count } = await supabase
      .from("expenses")
      .select("id", { count: "exact", head: true })
      .eq("status", "submitted")
      .neq("user_id", profile.id);
    pendingApprovals = count ?? 0;
  }
  if (profile.role === "accounts") {
    const { count } = await supabase.from("expenses").select("id", { count: "exact", head: true }).eq("status", "approved");
    pendingPayouts = count ?? 0;
  }

  const items: NavItem[] = [
    { href: "/dashboard", label: "Overview" },
    { href: "/expenses/new", label: "New expense" },
    { href: "/expenses", label: "My expenses" },
  ];
  if (profile.role === "approver") {
    items.push(
      { href: "/approvals", label: "Approvals", badge: pendingApprovals, section: "Approve" },
      { href: "/records", label: "All expenses", section: "Approve" },
      { href: "/reports", label: "Reports", section: "Approve" },
    );
  }
  if (profile.role === "accounts") {
    items.push(
      { href: "/payouts", label: "Reimburse", badge: pendingPayouts, section: "Accounts" },
      { href: "/payouts/history", label: "Payout history", section: "Accounts" },
      { href: "/records", label: "All expenses", section: "Accounts" },
    );
  }
  if (profile.role === "approver") {
    items.push({ href: "/admin/team", label: "Team", section: "Manage" }, { href: "/admin/setup", label: "Categories & events", section: "Manage" });
  }
  items.push({ href: "/settings", label: "Payout details & profile", section: "Account" });

  return (
    <div className="min-h-screen">
      <Sidebar items={items} user={{ name: profile.full_name || profile.email, role: ROLE_LABEL[profile.role], initials: initials(profile.full_name || profile.email) }} />
      <main className="lg:pl-64">
        <div className="mx-auto max-w-6xl px-4 py-8 sm:px-8 sm:py-12">{children}</div>
      </main>
    </div>
  );
}
