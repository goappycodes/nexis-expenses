import Link from "next/link";
import { ApproverActions, OwnerActions, ReimburseForm } from "@/components/ExpenseActions";
import { PayoutCard } from "@/components/PayoutCard";
import { Notice, StatusBadge } from "@/components/ui";
import { date, dateTime, fileSize, money, PAYOUT_LABEL, SPEND_LABEL, STATUS_LABEL, todayIST } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { Activity, Attachment, ExpenseRow, PayoutDetails, Profile, Vendor } from "@/lib/types";

const ACTION_LABEL: Record<string, string> = {
  submitted: "Submitted",
  edited: "Edited",
  resubmitted: "Edited & resubmitted",
  approved: "Approved",
  rejected: "Rejected",
  reimbursed: "Reimbursed",
  withdrawn: "Withdrawn",
};

/** Everything needed to show one expense. Returns null when it doesn't exist or RLS hides it. */
export async function loadExpense(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("expense_list").select("*").eq("id", id).maybeSingle();
  const e = data as ExpenseRow | null;
  if (!e) return null;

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

  const files = (attachments ?? []) as Attachment[];
  const signed = files.length
    ? ((await supabase.storage.from("receipts").createSignedUrls(files.map((f) => f.storage_path), 60 * 60)).data ?? [])
    : [];

  return {
    e,
    files: files.map((f) => ({ ...f, url: signed.find((s) => s.path === f.storage_path)?.signedUrl })),
    activity: (activity ?? []) as Activity[],
    payout: payout as PayoutDetails | null,
    vendorPayout,
    names: new Map((actorRows ?? []).map((p) => [p.id as string, p.full_name as string])),
  };
}

type Loaded = NonNullable<Awaited<ReturnType<typeof loadExpense>>>;

function permissions(e: ExpenseRow, profile: Profile) {
  const isOwner = e.user_id === profile.id;
  return {
    isOwner,
    canOwnerAct: isOwner && (e.status === "submitted" || e.status === "rejected"),
    canApprove: profile.role === "approver" && !isOwner && (e.status === "submitted" || e.status === "approved"),
    canReimburse: profile.role === "accounts" && e.status === "approved",
    ownApprovalBlocked: profile.role === "approver" && isOwner && e.status === "submitted",
  };
}

function detailRows(e: ExpenseRow): [string, React.ReactNode][] {
  const rows: [string, React.ReactNode][] = [
    ["Submitted by", e.member_name],
    ["Expense date", date(e.expense_date)],
    ["To be paid", e.payee === "vendor" ? "Directly to the vendor" : `Reimburse ${e.member_name}`],
  ];
  if (e.payee === "self" && e.payment_method) rows.push(["Paid using", SPEND_LABEL[e.payment_method]]);
  if (e.vendor_name) rows.push(["Vendor", e.vendor_name]);
  rows.push(["Category", e.category_name], ["Event", e.event_name ?? <span className="text-muted">Not linked to an event</span>], ["Submitted", dateTime(e.submitted_at)]);
  if (e.approved_at) rows.push(["Approved", `${dateTime(e.approved_at)} · ${e.approved_by_name ?? ""}`]);
  if (e.status === "reimbursed")
    rows.push(
      ["Paid", `${date(e.reimbursed_on)} · ${e.reimbursement_method ? PAYOUT_LABEL[e.reimbursement_method] : ""} · ${e.reimbursed_by_name ?? ""}`],
      ["Payment reference", e.reimbursement_reference || "—"],
    );
  return rows;
}

function Bills({ files, compact }: { files: Loaded["files"]; compact?: boolean }) {
  return (
    <section className="card p-4">
      <p className="kicker">Bills &amp; receipts ({files.length})</p>
      {files.length ? (
        <ul className={`mt-3 grid gap-3 ${files.length > 1 || !compact ? "sm:grid-cols-2" : ""}`}>
          {files.map((f) => {
            const isImage = f.mime_type?.startsWith("image/");
            const isPdf = f.mime_type === "application/pdf";
            return (
              <li key={f.id} className="overflow-hidden rounded-xl border border-line">
                {isImage && f.url ? (
                  <a href={f.url} target="_blank" rel="noreferrer" className="block bg-paper-2" title="Open full size">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={f.url} alt={f.file_name} className={`w-full object-contain ${compact && files.length === 1 ? "max-h-[420px]" : "h-56"}`} loading="lazy" />
                  </a>
                ) : isPdf && f.url && compact ? (
                  <iframe src={f.url} title={f.file_name} className="h-[420px] w-full bg-paper-2" />
                ) : (
                  <div className="grid h-24 place-items-center bg-paper-2 text-xs font-semibold uppercase tracking-[0.2em] text-muted">
                    {(f.file_name.split(".").pop() || "file").slice(0, 5)}
                  </div>
                )}
                <div className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                  <span className="min-w-0 truncate">{f.file_name}</span>
                  <span className="flex shrink-0 items-center gap-2 text-xs text-muted">
                    {fileSize(f.size_bytes)}
                    {f.url && (
                      <a href={f.url} target="_blank" rel="noreferrer" className="font-semibold text-crimson hover:underline">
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
        <p className="mt-2 text-sm font-medium text-amber-700">No bill attached.</p>
      )}
    </section>
  );
}

function History({ activity, names }: { activity: Activity[]; names: Map<string, string> }) {
  return (
    <section className="card p-4">
      <p className="kicker">History</p>
      <ol className="mt-3">
        {activity.map((a, i, arr) => (
          <li key={a.id} className="relative flex gap-3 pb-4 last:pb-0">
            {i < arr.length - 1 && <span className="absolute left-[5px] top-4 h-full w-px bg-line" />}
            <span className={`mt-1.5 h-[11px] w-[11px] shrink-0 rounded-full ring-4 ring-white ${a.action === "rejected" ? "bg-crimson" : a.action === "reimbursed" ? "bg-emerald-600" : "bg-ink"}`} />
            <div>
              <p className="text-sm">
                <span className="font-semibold">{ACTION_LABEL[a.action] ?? a.action}</span>
                {a.actor_id && <span className="text-muted"> by {names.get(a.actor_id) ?? "someone"}</span>}
                <span className="text-xs text-muted"> · {dateTime(a.created_at)}</span>
              </p>
              {a.note && <p className="mt-0.5 text-sm text-ink-2">“{a.note}”</p>}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Actions({ d, profile, doneHref }: { d: Loaded; profile: Profile; doneHref?: string }) {
  const { e, payout, vendorPayout } = d;
  const p = permissions(e, profile);
  const payTo = e.payee === "vendor" ? vendorPayout : payout;
  return (
    <>
      {p.canOwnerAct && <OwnerActions id={e.id} status={e.status} />}
      {p.canApprove && <ApproverActions id={e.id} status={e.status as "submitted" | "approved"} amount={Number(e.amount)} doneHref={doneHref} />}
      {p.canReimburse && <ReimburseForm ids={[e.id]} total={Number(e.amount)} defaultMethod={payTo?.preferred_method ?? "upi"} today={todayIST()} doneHref={doneHref} />}
    </>
  );
}

function PayTo({ d, profile }: { d: Loaded; profile: Profile }) {
  const { e, payout, vendorPayout } = d;
  const isOwner = e.user_id === profile.id;
  if (!(profile.role !== "member" || isOwner)) return null;
  return e.payee === "vendor" ? (
    <PayoutCard payout={vendorPayout} name={e.vendor_name ?? "Vendor"} reveal={profile.role !== "member"} label="Pay vendor" />
  ) : (
    <PayoutCard payout={payout} name={e.member_name} reveal={profile.role === "accounts" || isOwner} canEdit={isOwner} />
  );
}

function Notices({ d, profile, extra }: { d: Loaded; profile: Profile; extra?: React.ReactNode }) {
  const { e } = d;
  const p = permissions(e, profile);
  if (!extra && e.status !== "rejected" && !p.ownApprovalBlocked) return null;
  return (
    <div className="space-y-3">
      {extra}
      {e.status === "rejected" && (
        <Notice tone="error">
          <strong>Not approved:</strong> {e.rejection_reason}
        </Notice>
      )}
      {p.ownApprovalBlocked && <Notice>This is your own expense — the other approver needs to approve it.</Notice>}
    </div>
  );
}

/** Full-page view at /expenses/[id]. */
export function ExpensePageView({ d, profile, backHref, notices }: { d: Loaded; profile: Profile; backHref: string; notices?: React.ReactNode }) {
  const { e } = d;
  const rows = detailRows(e);
  return (
    <>
      <Link href={backHref} className="text-sm text-muted hover:text-ink">
        ← Back
      </Link>
      <header className="mt-4 mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="kicker flex items-center gap-3">
            {e.ref} <StatusBadge status={e.status} />
          </p>
          <h1 className="display mt-3 text-3xl sm:text-4xl">{e.title}</h1>
          <p className="mt-2 text-sm text-muted">{STATUS_LABEL[e.status]}</p>
        </div>
        <p className="display text-4xl tabular-nums text-crimson">{money(e.amount)}</p>
      </header>
      <div className="mb-5">
        <Notices d={d} profile={profile} extra={notices} />
      </div>
      <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
        <div className="space-y-5">
          <section className="card overflow-hidden">
            <dl className="grid sm:grid-cols-2">
              {rows.map(([label, value]) => (
                <div key={label} className="border-b border-line-soft px-4 py-3 sm:odd:border-r">
                  <dt className="kicker">{label}</dt>
                  <dd className="mt-1 text-[15px]">{value}</dd>
                </div>
              ))}
            </dl>
            {e.description && (
              <div className="px-4 py-3">
                <p className="kicker">Details</p>
                <p className="mt-1 whitespace-pre-wrap text-[15px] leading-6">{e.description}</p>
              </div>
            )}
          </section>
          <Bills files={d.files} />
          <History activity={d.activity} names={d.names} />
        </div>
        <aside className="space-y-4">
          <Actions d={d} profile={profile} />
          <PayTo d={d} profile={profile} />
        </aside>
      </div>
    </>
  );
}

/**
 * Side-panel view, shown next to a list when its URL has ?view=<id>.
 * On phones it covers the screen; on desktop it sits beside the list and scrolls on its own.
 * `doneHref` is where to go after approving / rejecting / paying (e.g. the next item in the queue).
 */
export async function ExpensePanel({ id, profile, closeHref, doneHref }: { id: string; profile: Profile; closeHref: string; doneHref?: string }) {
  const d = await loadExpense(id);
  const shell = "fixed inset-0 z-40 overflow-y-auto bg-paper lg:sticky lg:inset-auto lg:top-4 lg:z-auto lg:max-h-[calc(100vh-2rem)] lg:rounded-2xl lg:border lg:border-line lg:shadow-sm";
  if (!d) {
    return (
      <aside className={shell}>
        <div className="flex items-center justify-between border-b border-line bg-white px-4 py-3">
          <p className="text-sm text-muted">This expense isn&apos;t available.</p>
          <Link href={closeHref} scroll={false} className="btn btn-ghost btn-xs">Close</Link>
        </div>
      </aside>
    );
  }
  const { e } = d;
  const rows = detailRows(e).filter(([label]) => label !== "Submitted by");
  return (
    <aside className={shell} aria-label={`${e.ref} details`}>
      <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-line bg-white/95 px-4 py-2.5 backdrop-blur">
        <p className="kicker flex items-center gap-2">
          {e.ref} <StatusBadge status={e.status} />
        </p>
        <div className="flex items-center gap-1.5">
          <Link href={`/expenses/${e.id}`} className="btn btn-ghost btn-xs" title="Open as a full page">Full page ↗</Link>
          <Link href={closeHref} scroll={false} className="btn btn-ghost btn-xs" aria-label="Close panel">✕</Link>
        </div>
      </div>

      <div className="space-y-4 p-4">
        <header className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="display text-2xl leading-tight">{e.title}</h2>
            <p className="mt-1 text-sm text-muted">
              {e.member_name} · {date(e.expense_date)} · {e.category_name}
              {e.event_name && <span className="text-crimson"> · {e.event_name}</span>}
            </p>
          </div>
          <p className="display shrink-0 text-3xl tabular-nums text-crimson">{money(e.amount)}</p>
        </header>

        <Notices d={d} profile={profile} />
        <Actions d={d} profile={profile} doneHref={doneHref} />
        <Bills files={d.files} compact />

        <section className="card overflow-hidden">
          <dl className="grid grid-cols-2">
            {rows.map(([label, value]) => (
              <div key={label} className="border-b border-line-soft px-4 py-2.5 odd:border-r">
                <dt className="kicker">{label}</dt>
                <dd className="mt-0.5 text-sm">{value}</dd>
              </div>
            ))}
          </dl>
          {e.description && (
            <div className="px-4 py-3">
              <p className="kicker">Details</p>
              <p className="mt-1 whitespace-pre-wrap text-sm leading-6">{e.description}</p>
            </div>
          )}
        </section>

        <PayTo d={d} profile={profile} />
        <History activity={d.activity} names={d.names} />
      </div>
    </aside>
  );
}

/** List beside an open panel. */
export function SplitView({ panel, children }: { panel?: React.ReactNode; children: React.ReactNode }) {
  if (!panel) return <>{children}</>;
  return (
    <div className="lg:grid lg:grid-cols-[minmax(320px,400px)_minmax(0,1fr)] lg:items-start lg:gap-5">
      <div className="min-w-0">{children}</div>
      {panel}
    </div>
  );
}
