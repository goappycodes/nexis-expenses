import "server-only";
import { Resend } from "resend";
import { createAdminClient } from "@/lib/supabase/admin";
import { date, money, paidUsing, PAYOUT_LABEL } from "@/lib/format";
import type { ExpenseRow, Role } from "@/lib/types";

const FROM = process.env.EMAIL_FROM || "NEXIS Expenses <expenses@em.nexisschool.com>";

function appUrl() {
  const explicit = process.env.NEXT_PUBLIC_APP_URL;
  if (explicit) return explicit.replace(/\/$/, "");
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return "http://localhost:3000";
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

type Field = { label: string; value: string | null | undefined };

function render(opts: { kicker: string; heading: string; intro: string; fields: Field[]; cta: { label: string; href: string } }) {
  const rows = opts.fields
    .filter((f) => f.value)
    .map(
      (f) => `<tr>
        <td style="padding:10px 12px;border-bottom:1px solid #ece8e3;color:#6b6b73;font-size:13px;vertical-align:top;width:34%;">${escapeHtml(f.label)}</td>
        <td style="padding:10px 12px;border-bottom:1px solid #ece8e3;color:#0b0c10;font-size:14px;line-height:1.5;white-space:pre-wrap;">${escapeHtml(String(f.value))}</td>
      </tr>`,
    )
    .join("");

  return `<!doctype html>
<html><body style="margin:0;background:#f2efe9;font-family:Arial,Helvetica,sans-serif;color:#0b0c10;">
  <div style="max-width:620px;margin:0 auto;padding:32px 16px;">
    <div style="background:#0b0c10;padding:22px 26px;color:#fff;border-top:4px solid #ef3a5d;">
      <div style="font-size:12px;letter-spacing:2px;color:#ff7a93;font-weight:700;">${escapeHtml(opts.kicker)}</div>
      <h1 style="margin:8px 0 0;font-family:Georgia,serif;font-weight:400;font-size:26px;line-height:1.2;">${escapeHtml(opts.heading)}</h1>
    </div>
    <div style="background:#fbfaf7;padding:24px 26px;border:1px solid #e4dfd7;border-top:0;">
      <p style="margin:0 0 18px;font-size:15px;line-height:1.6;color:#23252c;">${escapeHtml(opts.intro)}</p>
      <table role="presentation" style="width:100%;border-collapse:collapse;background:#fff;border:1px solid #ece8e3;">${rows}</table>
      <p style="margin:24px 0 4px;">
        <a href="${opts.cta.href}" style="display:inline-block;background:#ef3a5d;color:#fff;text-decoration:none;padding:12px 22px;border-radius:999px;font-size:14px;font-weight:600;">${escapeHtml(opts.cta.label)} →</a>
      </p>
    </div>
    <p style="margin:16px 4px 0;font-size:12px;color:#6b6b73;">NEXIS Expenses · automated notification</p>
  </div>
</body></html>`;
}

function expenseFields(e: ExpenseRow): Field[] {
  return [
    { label: "Reference", value: e.ref },
    { label: "Submitted by", value: e.member_name },
    { label: "Expense", value: e.title },
    { label: "Amount", value: money(e.amount) },
    { label: "Expense date", value: date(e.expense_date) },
    { label: "To be paid", value: paidUsing(e) },
    { label: "Vendor", value: e.vendor_name },
    { label: "Category", value: e.category_name },
    { label: "Event", value: e.event_name || "Not linked to an event" },
    { label: "Details", value: e.description },
    { label: "Attachments", value: e.attachment_count ? `${e.attachment_count} file(s)` : "None" },
  ];
}

async function recipientsByRole(roles: Role[], excludeUserId?: string) {
  const admin = createAdminClient();
  const { data } = await admin.from("profiles").select("id, email").in("role", roles).eq("active", true);
  return (data ?? []).filter((p) => p.id !== excludeUserId).map((p) => p.email as string);
}

async function loadExpense(id: string) {
  const admin = createAdminClient();
  const { data } = await admin.from("expense_list").select("*").eq("id", id).maybeSingle();
  return data as ExpenseRow | null;
}

/** Rough plain-text version of an email, sent alongside the HTML for better deliverability. */
function toText(html: string) {
  return html
    .replace(/<a [^>]*href="([^"]+)"[^>]*>(.*?)<\/a>/gi, "$2: $1")
    .replace(/<(br|\/p|\/tr|\/h\d|\/div)[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n\s*/g, "\n\n")
    .trim();
}

/**
 * Sends through Elastic Email (ELASTICEMAIL_API_KEY) when set, otherwise Resend (RESEND_API_KEY).
 * Tracking is off so one-time sign-in links are never rewritten through a tracking domain.
 */
async function send(to: string[], subject: string, html: string) {
  const unique = [...new Set(to.filter(Boolean))];
  if (!unique.length) return;
  const cleanSubject = subject.replace(/[\r\n]+/g, " ").slice(0, 200);

  const elastic = process.env.ELASTICEMAIL_API_KEY;
  if (elastic) {
    const res = await fetch("https://api.elasticemail.com/v4/emails/transactional", {
      method: "POST",
      headers: { "X-ElasticEmail-ApiKey": elastic, "Content-Type": "application/json" },
      body: JSON.stringify({
        Recipients: { To: unique },
        Content: {
          From: FROM,
          Subject: cleanSubject,
          Body: [
            { ContentType: "HTML", Charset: "utf-8", Content: html },
            { ContentType: "PlainText", Charset: "utf-8", Content: toText(html) },
          ],
        },
        Options: { TrackOpens: false, TrackClicks: false },
      }),
    });
    if (!res.ok) console.error("[email] send failed:", cleanSubject, res.status, (await res.text()).slice(0, 300));
    return;
  }

  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.warn("[email] no ELASTICEMAIL_API_KEY or RESEND_API_KEY; skipped:", cleanSubject);
    return;
  }
  const resend = new Resend(key);
  const { error } = await resend.emails.send({ from: FROM, to: unique, subject: cleanSubject, html });
  if (error) console.error("[email] send failed:", cleanSubject, error);
}

/** Notification helpers never throw: an email failure must not undo a saved expense. */
async function safely(label: string, fn: () => Promise<void>) {
  try {
    await fn();
  } catch (err) {
    console.error(`[email] ${label} failed`, err);
  }
}

export function notifySubmitted(expenseId: string, kind: "new" | "resubmitted" = "new") {
  return safely("submitted", async () => {
    const e = await loadExpense(expenseId);
    if (!e) return;
    const to = await recipientsByRole(["approver"], e.user_id);
    await send(
      to,
      `${kind === "new" ? "New expense" : "Resubmitted expense"} · ${e.ref} · ${money(e.amount)} · ${e.member_name}`,
      render({
        kicker: "NEXIS EXPENSES · APPROVAL NEEDED",
        heading: `${e.member_name} ${kind === "new" ? "submitted" : "resubmitted"} ${money(e.amount)}`,
        intro: "An expense is waiting for your approval.",
        fields: expenseFields(e),
        cta: { label: "Review expense", href: `${appUrl()}/expenses/${e.id}` },
      }),
    );
  });
}

export function notifyApproved(expenseIds: string[]) {
  return safely("approved", async () => {
    const accounts = await recipientsByRole(["accounts"]);
    for (const id of expenseIds) {
      const e = await loadExpense(id);
      if (!e || e.status !== "approved") continue;
      const fields = [...expenseFields(e), { label: "Approved by", value: e.approved_by_name }];
      await send(
        accounts.filter((a) => a !== e.member_email),
        e.payee === "vendor"
          ? `Approved to pay ${e.vendor_name ?? "vendor"} · ${e.ref} · ${money(e.amount)}`
          : `Approved for reimbursement · ${e.ref} · ${money(e.amount)} · ${e.member_name}`,
        render({
          kicker: "NEXIS EXPENSES · READY TO PAY",
          heading: e.payee === "vendor" ? `Pay ${e.vendor_name ?? "the vendor"} ${money(e.amount)}` : `Reimburse ${e.member_name} ${money(e.amount)}`,
          intro: `${e.approved_by_name ?? "An approver"} approved this expense. It is now in the payment queue.`,
          fields,
          cta: { label: "Open payouts", href: `${appUrl()}/payouts` },
        }),
      );
      await send(
        [e.member_email],
        `Your expense ${e.ref} (${money(e.amount)}) was approved`,
        render({
          kicker: "NEXIS EXPENSES · APPROVED",
          heading: `${money(e.amount)} approved`,
          intro: `Good news — ${e.approved_by_name ?? "an approver"} approved “${e.title}”. ${
            e.payee === "vendor" ? `Accounts will pay ${e.vendor_name ?? "the vendor"} shortly.` : "Accounts will reimburse you shortly."
          }`,
          fields,
          cta: { label: "View expense", href: `${appUrl()}/expenses/${e.id}` },
        }),
      );
    }
  });
}

export function notifyRejected(expenseId: string) {
  return safely("rejected", async () => {
    const e = await loadExpense(expenseId);
    if (!e) return;
    await send(
      [e.member_email],
      `Your expense ${e.ref} (${money(e.amount)}) needs changes`,
      render({
        kicker: "NEXIS EXPENSES · NOT APPROVED",
        heading: `“${e.title}” was not approved`,
        intro: "You can edit and resubmit it from the app.",
        fields: [{ label: "Reason", value: e.rejection_reason }, ...expenseFields(e)],
        cta: { label: "Edit & resubmit", href: `${appUrl()}/expenses/${e.id}` },
      }),
    );
  });
}

export function notifyReimbursed(expenseIds: string[]) {
  return safely("reimbursed", async () => {
    const rows = (await Promise.all(expenseIds.map(loadExpense))).filter((e): e is ExpenseRow => Boolean(e));
    const byMember = new Map<string, ExpenseRow[]>();
    rows.forEach((e) => byMember.set(e.member_email, [...(byMember.get(e.member_email) ?? []), e]));
    for (const [email, list] of byMember) {
      const total = list.reduce((s, e) => s + Number(e.amount), 0);
      const first = list[0]!;
      const toVendor = list.every((e) => e.payee === "vendor");
      await send(
        [email],
        `${toVendor ? "Vendor paid" : "Reimbursed"} ${money(total)} · ${list.map((e) => e.ref).join(", ")}`,
        render({
          kicker: "NEXIS EXPENSES · REIMBURSED",
          heading: toVendor ? `${money(total)} paid to ${first.vendor_name ?? "the vendor"}` : `${money(total)} has been paid`,
          intro: toVendor
            ? `${first.reimbursed_by_name ?? "Accounts"} paid the vendor for your expense.`
            : `${first.reimbursed_by_name ?? "Accounts"} recorded your reimbursement.`,
          fields: [
            { label: "Paid via", value: first.reimbursement_method ? PAYOUT_LABEL[first.reimbursement_method] : null },
            { label: "Paid on", value: date(first.reimbursed_on) },
            { label: "Reference", value: first.reimbursement_reference },
            ...list.map((e) => ({ label: e.ref, value: `${e.title} — ${money(e.amount)}` })),
          ],
          cta: { label: "View my expenses", href: `${appUrl()}/expenses` },
        }),
      );
    }
  });
}

export function sendPlainEmail(to: string[], subject: string, heading: string, intro: string, fields: Field[], cta: { label: string; href: string }) {
  return safely("plain", () => send(to, subject, render({ kicker: "NEXIS EXPENSES", heading, intro, fields, cta })));
}

export { appUrl };
