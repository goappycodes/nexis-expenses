import { notFound } from "next/navigation";
import { ExpensePageView, loadExpense } from "@/components/ExpenseDetail";
import { Notice } from "@/components/ui";
import { requireProfile } from "@/lib/auth";

export const metadata = { title: "Expense" };

export default async function ExpensePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ created?: string; saved?: string }>;
}) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const profile = await requireProfile();
  const d = await loadExpense(id);
  if (!d) notFound();

  const isOwner = d.e.user_id === profile.id;
  const backHref = isOwner || profile.role === "member" ? "/expenses" : "/records";
  return (
    <ExpensePageView
      d={d}
      profile={profile}
      backHref={backHref}
      notices={
        sp.created ? <Notice tone="success">Submitted. The approvers have been notified by email.</Notice> : sp.saved ? <Notice tone="success">Changes saved.</Notice> : undefined
      }
    />
  );
}
