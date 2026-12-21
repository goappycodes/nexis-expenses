import { Sidebar, type NavItem } from "@/components/Sidebar";
import { getHeadedCategories, requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { initials, ROLE_LABEL } from "@/lib/format";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const profile = await requireProfile();
  const supabase = await createClient();
  const headed = (await getHeadedCategories(profile.id)).filter((c) => c.active);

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

  const items: NavItem[] = [{ href: "/dashboard", label: "Overview" }];
  // Category heads file expenses; founders and accounts normally don't.
  if (headed.length || profile.role !== "member") {
    items.push(
      { href: "/expenses/new", label: "New expense", section: "My expenses" },
      { href: "/expenses", label: "Submitted by me", section: "My expenses" },
    );
  }
  if (profile.role === "approver") {
    items.push(
      { href: "/approvals", label: "Approvals", badge: pendingApprovals, section: "Approve" },
      { href: "/records", label: "All expenses", section: "Approve" },
      { href: "/reports", label: "Reports & budgets", section: "Approve" },
    );
  } else if (profile.role === "accounts") {
    items.push(
      { href: "/payouts", label: "Pay", badge: pendingPayouts, section: "Accounts" },
      { href: "/payouts/history", label: "Payment history", section: "Accounts" },
      { href: "/records", label: "All expenses", section: "Accounts" },
      { href: "/reports", label: "Reports & budgets", section: "Accounts" },
    );
  } else if (headed.length) {
    const label = headed.length === 1 ? `${headed[0]!.name} expenses` : "Category expenses";
    items.push({ href: "/records", label, section: "My categories" }, { href: "/reports", label: "Reports & budgets", section: "My categories" });
  }
  items.push({ href: "/vendors", label: "Vendors", section: "Directory" });
  if (profile.role === "approver") {
    items.push({ href: "/admin/team", label: "Team & heads", section: "Manage" }, { href: "/admin/setup", label: "Categories & budgets", section: "Manage" });
  }
  items.push({ href: "/settings", label: "Payout details & profile", section: "Account" });

  const roleLabel =
    profile.role === "member" ? (headed.length ? `Head · ${headed.map((c) => c.name).join(", ")}` : "No category yet") : ROLE_LABEL[profile.role];

  return (
    <div className="min-h-screen">
      <Sidebar items={items} user={{ name: profile.full_name || profile.email, role: roleLabel, initials: initials(profile.full_name || profile.email) }} />
      <main className="lg:pl-64">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-8 sm:py-8">{children}</div>
      </main>
    </div>
  );
}
