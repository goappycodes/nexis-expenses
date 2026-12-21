import { notFound, redirect } from "next/navigation";
import { ExpenseForm } from "@/components/ExpenseForm";
import { PageHeader, Notice } from "@/components/ui";
import { requireProfile } from "@/lib/auth";
import { getFormOptions } from "@/lib/data";
import { todayIST } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { Attachment, ExpenseRow } from "@/lib/types";

export const metadata = { title: "Edit expense" };

export default async function EditExpensePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const profile = await requireProfile();
  const supabase = await createClient();
  const { data } = await supabase.from("expense_list").select("*").eq("id", id).maybeSingle();
  const e = data as ExpenseRow | null;
  if (!e) notFound();
  if (e.user_id !== profile.id || !["submitted", "rejected"].includes(e.status)) redirect(`/expenses/${id}`);

  const [{ categories, events, vendors }, { data: attachments }] = await Promise.all([
    getFormOptions(supabase, profile),
    supabase.from("expense_attachments").select("*").eq("expense_id", id).order("created_at"),
  ]);
  // Keep the current category/event selectable even if since deactivated.
  if (!categories.some((c) => c.id === e.category_id)) categories.push({ id: e.category_id, name: e.category_name, active: false, sort_order: 0 });
  if (e.vendor_id && !vendors.some((v) => v.id === e.vendor_id)) vendors.push({ id: e.vendor_id, name: e.vendor_name ?? "Vendor" });
  if (e.event_id && !events.some((ev) => ev.id === e.event_id)) events.push({ id: e.event_id, name: e.event_name ?? "Event", event_date: null, active: false });

  return (
    <>
      <PageHeader kicker={e.ref} title={<>Edit <span className="serif-em text-crimson">expense</span></>} />
      {e.status === "rejected" && (
        <div className="mb-6">
          <Notice tone="error">
            <strong>Rejected:</strong> {e.rejection_reason} — saving will resubmit it for approval.
          </Notice>
        </div>
      )}
      <ExpenseForm
        mode="update"
        userId={profile.id}
        today={todayIST()}
        categories={categories}
        events={events}
        vendors={vendors}
        existingAttachments={(attachments ?? []) as Attachment[]}
        submitLabel={e.status === "rejected" ? "Save & resubmit" : "Save changes"}
        initial={{
          id: e.id,
          title: e.title,
          description: e.description ?? "",
          expense_date: e.expense_date,
          amount: String(e.amount),
          payee: e.payee,
          payment_method: e.payment_method,
          vendor_id: e.vendor_id,
          category_id: e.category_id,
          event_id: e.event_id,
        }}
      />
    </>
  );
}
