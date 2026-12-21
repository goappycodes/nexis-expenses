import Link from "next/link";
import { notFound } from "next/navigation";
import { ApproverActions, OwnerActions, ReimburseForm } from "@/components/ExpenseActions";
import { PayoutCard } from "@/components/PayoutCard";
import { Notice, StatusBadge } from "@/components/ui";
import { requireProfile } from "@/lib/auth";
import { date, dateTime, fileSize, money, PAYOUT_LABEL, SPEND_LABEL, STATUS_LABEL, todayIST } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { Activity, Attachment, ExpenseRow, PayoutDetails, Vendor } from "@/lib/types";

export const metadata = { title: "Expense" };

const ACTION_LABEL: Record<string, string> = {
  submitted: "Submitted",
  edited: "Edited",
  resubmitted: "Edited & resubmitted",
  approved: "Approved",
  rejected: "Rejected",
  reimbursed: "Reimbursed",
  withdrawn: "Withdrawn",
};

export default async function ExpensePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ created?: string; saved?: string }>;
}) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const profile = await requireProfile();
  const supabase = await createClient();

  const { data } = await supabase.from("expense_list").select("*").eq("id", id).maybeSingle();
  const e = data as ExpenseRow | null;
  if (!e) notFound();

  const [{ data: attachments }, { data: activity }, { data: payout }, { data: actorRows }, { data: vendor }] = await Promise.all([
    supabase.from("expense_attachments").select("*").eq("expense_id", id).order("created_at"),
    supabase.from("expense_activity").select("*").eq("expense_id", id).order("created_at"),
    supabase.from("payout_details").select("*").eq("user_id", e.user_id).maybeSingle(),
    supabase.from("profiles").select("id, full_name"),
    e.vendor_id ? supabase.from("vendors").select("*").eq("id", e.vendor_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const v = vendor as Vendor | null;
  const vendorPayout: PayoutDetails | null = v
    ? {
        user_id: v.id,
        preferred_method: v.upi_id ? "upi" : v.account_number ? "bank_transfer" : "cash",
        upi_id: v.upi_id,
        account_holder: v.account_holder,
        bank_name: v.bank_name,
        account_number: v.account_number,
        ifsc: v.ifsc,
        updated_at: "",
      }
    : null;
  const payTo = e.payee === "vendor" ? vendorPayout : (payout as PayoutDetails | null);
  const names = new Map((actorRows ?? []).map((p) => [p.id as string, p.full_name as string]));

  const files = (attachments ?? []) as Attachment[];
  const signed = files.length
    ? (await supabase.storage.from("receipts").createSignedUrls(files.map((f) => f.storage_path), 60 * 60)).data ?? []
    : [];
  const urlFor = (path: string) => signed.find((s) => s.path === path)?.signedUrl;

  const isOwner = e.user_id === profile.id;
  const canOwnerAct = isOwner && (e.status === "submitted" || e.status === "rejected");
  const canApprove = profile.role === "approver" && !isOwner && (e.status === "submitted" || e.status === "approved");
  const canReimburse = profile.role === "accounts" && e.status === "approved";
  const ownApprovalBlocked = profile.role === "approver" && isOwner && e.status === "submitted";

  const details: [string, React.ReactNode][] = [
    ["Submitted by", e.member_name],
    ["Expense date", date(e.expense_date)],
    ["To be paid", e.payee === "vendor" ? "Directly to the vendor" : `Reimburse ${e.member_name}`],
    ...(e.payee === "self" && e.payment_method ? ([["Paid using", SPEND_LABEL[e.payment_method]]] as [string, React.ReactNode][]) : []),
    ...(e.vendor_name ? ([["Vendor", e.vendor_name]] as [string, React.ReactNode][]) : []),
    ["Category", e.category_name],
    ["Event", e.event_name ?? <span className="text-muted">Not linked to an event</span>],
    ["Submitted", dateTime(e.submitted_at)],
  ];
  if (e.approved_at) details.push(["Approved", `${dateTime(e.approved_at)} · ${e.approved_by_name ?? ""}`]);
  if (e.status === "reimbursed")
    details.push(
      ["Reimbursed", `${date(e.reimbursed_on)} · ${e.reimbursement_method ? PAYOUT_LABEL[e.reimbursement_method] : ""} · ${e.reimbursed_by_name ?? ""}`],
      ["Payment reference", e.reimbursement_reference || "—"],
    );

  return (
    <>
      <Link href={isOwner ? "/expenses" : profile.role === "member" ? "/expenses" : "/records"} className="text-sm text-muted hover:text-ink">
        ← Back
      </Link>

      <header className="mt-4 mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="kicker flex items-center gap-3">
            {e.ref} <StatusBadge status={e.status} />
          </p>
          <h1 className="display mt-3 text-4xl sm:text-5xl">{e.title}</h1>
          <p className="mt-2 text-sm text-muted">{STATUS_LABEL[e.status]}</p>
        </div>
        <p className="display text-5xl tabular-nums text-crimson">{money(e.amount)}</p>
      </header>

      <div className="mb-6 space-y-3">
        {sp.created && <Notice tone="success">Submitted. The approvers have been notified by email.</Notice>}
        {sp.saved && <Notice tone="success">Changes saved.</Notice>}
        {e.status === "rejected" && (
          <Notice tone="error">
            <strong>Not approved:</strong> {e.rejection_reason}
          </Notice>
        )}
        {ownApprovalBlocked && <Notice>This is your own expense — the other approver needs to approve it.</Notice>}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <section className="card overflow-hidden">
            <dl className="grid sm:grid-cols-2">
              {details.map(([label, value]) => (
                <div key={label} className="border-b border-line-soft px-5 py-4 sm:odd:border-r">
                  <dt className="kicker">{label}</dt>
                  <dd className="mt-1.5 text-[15px]">{value}</dd>
                </div>
              ))}
            </dl>
            {e.description && (
              <div className="px-5 py-4">
                <p className="kicker">Details</p>
                <p className="mt-1.5 whitespace-pre-wrap text-[15px] leading-6">{e.description}</p>
              </div>
            )}
          </section>

          <section className="card p-5">
            <p className="kicker">Bills &amp; receipts ({files.length})</p>
            {files.length ? (
              <ul className="mt-4 grid gap-3 sm:grid-cols-2">
                {files.map((f) => {
                  const url = urlFor(f.storage_path);
                  const isImage = f.mime_type?.startsWith("image/");
                  return (
                    <li key={f.id} className="overflow-hidden rounded-xl border border-line">
                      {isImage && url ? (
                        <a href={url} target="_blank" rel="noreferrer" className="block bg-paper-2">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={url} alt={f.file_name} className="h-48 w-full object-contain" loading="lazy" />
                        </a>
                      ) : (
                        <div className="grid h-24 place-items-center bg-paper-2 text-xs font-semibold uppercase tracking-[0.2em] text-muted">
                          {(f.file_name.split(".").pop() || "file").slice(0, 5)}
                        </div>
                      )}
                      <div className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                        <span className="min-w-0 truncate">{f.file_name}</span>
                        <span className="flex shrink-0 items-center gap-2 text-xs text-muted">
                          {fileSize(f.size_bytes)}
                          {url && (
                            <a href={url} target="_blank" rel="noreferrer" className="font-semibold text-crimson hover:underline">
                              Open
                            </a>
                          )}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="mt-3 text-sm text-muted">No attachments.</p>
            )}
          </section>

          <section className="card p-5">
            <p className="kicker">History</p>
            <ol className="mt-4 space-y-0">
              {((activity ?? []) as Activity[]).map((a, i, arr) => (
                <li key={a.id} className="relative flex gap-4 pb-5 last:pb-0">
                  {i < arr.length - 1 && <span className="absolute left-[5px] top-4 h-full w-px bg-line" />}
                  <span className={`mt-1.5 h-[11px] w-[11px] shrink-0 rounded-full ring-4 ring-white ${a.action === "rejected" ? "bg-crimson" : a.action === "reimbursed" ? "bg-emerald-600" : "bg-ink"}`} />
                  <div>
                    <p className="text-sm">
                      <span className="font-semibold">{ACTION_LABEL[a.action] ?? a.action}</span>
                      {a.actor_id && <span className="text-muted"> by {names.get(a.actor_id) ?? "someone"}</span>}
                    </p>
                    <p className="text-xs text-muted">{dateTime(a.created_at)}</p>
                    {a.note && <p className="mt-1 text-sm text-ink-2">“{a.note}”</p>}
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <aside className="space-y-4">
          {canOwnerAct && <OwnerActions id={e.id} status={e.status} />}
          {canApprove && <ApproverActions id={e.id} status={e.status as "submitted" | "approved"} amount={Number(e.amount)} />}
          {canReimburse && (
            <ReimburseForm ids={[e.id]} total={Number(e.amount)} defaultMethod={payTo?.preferred_method ?? "upi"} today={todayIST()} />
          )}
          {(profile.role !== "member" || isOwner) && (
            e.payee === "vendor" ? (
              <PayoutCard payout={vendorPayout} name={e.vendor_name ?? "Vendor"} reveal={profile.role !== "member"} label="Pay vendor" />
            ) : (
              <PayoutCard payout={payout as PayoutDetails | null} name={e.member_name} reveal={profile.role === "accounts" || isOwner} canEdit={isOwner} />
            )
          )}
        </aside>
      </div>
    </>
  );
}
