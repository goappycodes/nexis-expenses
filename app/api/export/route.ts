import { NextResponse, type NextRequest } from "next/server";
import { getCurrentProfile } from "@/lib/auth";
import { fetchAllExpenses, type ExpenseFilters } from "@/lib/data";
import { PAYOUT_LABEL, SPEND_LABEL, STATUS_SHORT, todayIST } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

function csvCell(value: unknown) {
  const s = value === null || value === undefined ? "" : String(value);
  // Neutralise spreadsheet formulas and quote everything.
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replaceAll('"', '""')}"`;
}

export async function GET(request: NextRequest) {
  const profile = await getCurrentProfile();
  if (!profile?.active) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const params = Object.fromEntries(request.nextUrl.searchParams) as ExpenseFilters & { mine?: string };
  const filters: ExpenseFilters = { ...params };
  // Row-level security limits heads to their categories; "mine" narrows to own expenses.
  if (params.mine) filters.member = profile.id;

  const supabase = await createClient();
  const rows = await fetchAllExpenses(supabase, filters);

  const header = [
    "Ref", "Status", "Member", "Member email", "Expense", "Details", "Expense date", "Amount (INR)", "Paid using", "Payee", "Vendor",
    "Category", "Event", "Submitted at", "Approved by", "Approved at", "Rejection reason",
    "Reimbursed on", "Reimbursed via", "Payment reference", "Reimbursed by", "Attachments",
  ];
  const lines = rows.map((e) =>
    [
      e.ref, STATUS_SHORT[e.status], e.member_name, e.member_email, e.title, e.description, e.expense_date, Number(e.amount).toFixed(2),
      e.payment_method ? SPEND_LABEL[e.payment_method] : "", e.payee === "vendor" ? "Vendor" : "Reimburse member", e.vendor_name, e.category_name, e.event_name, e.submitted_at, e.approved_by_name, e.approved_at,
      e.rejection_reason, e.reimbursed_on, e.reimbursement_method ? PAYOUT_LABEL[e.reimbursement_method] : "",
      e.reimbursement_reference, e.reimbursed_by_name, e.attachment_count,
    ].map(csvCell).join(","),
  );
  const csv = "\uFEFF" + [header.map(csvCell).join(","), ...lines].join("\r\n");
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="nexis-expenses-${todayIST()}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
