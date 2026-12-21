"use server";

import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth";
import { notifyApproved, notifyReimbursed, notifyRejected, notifySubmitted } from "@/lib/email";
import { todayIST } from "@/lib/format";
import type { Payee, PayoutMethod, SpendMethod } from "@/lib/types";

export type AttachmentInput = { storage_path: string; file_name: string; mime_type: string; size_bytes: number };

export type ExpenseInput = {
  id: string;
  title: string;
  description: string;
  expense_date: string;
  amount: string;
  payee: Payee;
  payment_method: SpendMethod | null;
  vendor_id: string | null;
  category_id: string;
  event_id: string | null;
  attachments: AttachmentInput[];
};

type Result = { ok: true; id?: string; count?: number } | { ok: false; error: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function cleanError(message: string | undefined) {
  if (!message) return "Something went wrong. Please try again.";
  return message.replace(/^.*?ERROR:\s*/i, "");
}

function refresh() {
  for (const p of ["/dashboard", "/expenses", "/approvals", "/payouts", "/payouts/history", "/records", "/reports"]) revalidatePath(p);
}

export async function saveExpense(input: ExpenseInput, mode: "create" | "update"): Promise<Result> {
  await requireProfile();
  const amount = Number(String(input.amount).replace(/[,₹\s]/g, ""));
  if (!UUID.test(input.id)) return { ok: false, error: "Invalid expense id." };
  if (!input.title.trim() || input.title.trim().length < 2) return { ok: false, error: "Describe what the expense was for." };
  if (!Number.isFinite(amount) || amount <= 0) return { ok: false, error: "Enter an amount greater than zero." };
  if (amount > 10_000_000) return { ok: false, error: "That amount looks too large." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.expense_date)) return { ok: false, error: "Pick the expense date." };
  if (input.expense_date > todayIST()) return { ok: false, error: "The expense date can't be in the future." };
  if (!["self", "vendor"].includes(input.payee)) return { ok: false, error: "Choose who should be paid." };
  if (input.payee === "self" && !["cash", "upi"].includes(input.payment_method ?? "")) return { ok: false, error: "Choose whether you paid by cash or UPI." };
  if (input.payee === "vendor" && !(input.vendor_id && UUID.test(input.vendor_id))) return { ok: false, error: "Choose the vendor to be paid." };
  if (input.vendor_id && !UUID.test(input.vendor_id)) return { ok: false, error: "Choose a valid vendor." };
  if (!UUID.test(input.category_id)) return { ok: false, error: "Choose a category." };
  if (input.event_id && !UUID.test(input.event_id)) return { ok: false, error: "Choose a valid event." };

  const supabase = await createClient();
  const params = {
    p_title: input.title.trim().slice(0, 200),
    p_description: input.description.trim().slice(0, 4000),
    p_expense_date: input.expense_date,
    p_amount: Math.round(amount * 100) / 100,
    p_payee: input.payee,
    p_payment_method: input.payee === "self" ? input.payment_method : null,
    p_vendor_id: input.vendor_id || null,
    p_category_id: input.category_id,
    p_event_id: input.event_id || null,
    p_attachments: input.attachments.slice(0, 20),
  };

  if (mode === "create") {
    const { error } = await supabase.rpc("create_expense", { p_id: input.id, ...params });
    if (error) return { ok: false, error: cleanError(error.message) };
    after(() => notifySubmitted(input.id, "new"));
  } else {
    const { data: before } = await supabase.from("expenses").select("status").eq("id", input.id).maybeSingle();
    const { error } = await supabase.rpc("update_expense", { p_id: input.id, ...params });
    if (error) return { ok: false, error: cleanError(error.message) };
    if (before?.status === "rejected") after(() => notifySubmitted(input.id, "resubmitted"));
  }

  refresh();
  revalidatePath(`/expenses/${input.id}`);
  return { ok: true, id: input.id };
}

export async function withdrawExpense(id: string): Promise<Result> {
  await requireProfile();
  const supabase = await createClient();
  const { error } = await supabase.rpc("withdraw_expense", { p_id: id });
  if (error) return { ok: false, error: cleanError(error.message) };
  refresh();
  revalidatePath(`/expenses/${id}`);
  return { ok: true };
}

export async function removeAttachment(attachmentId: string, expenseId: string): Promise<Result> {
  await requireProfile();
  const supabase = await createClient();
  const { data: path, error } = await supabase.rpc("delete_attachment", { p_attachment_id: attachmentId });
  if (error) return { ok: false, error: cleanError(error.message) };
  if (typeof path === "string") await supabase.storage.from("receipts").remove([path]);
  revalidatePath(`/expenses/${expenseId}`);
  revalidatePath(`/expenses/${expenseId}/edit`);
  return { ok: true };
}

export async function approveExpenses(ids: string[], note?: string): Promise<Result> {
  await requireProfile(["approver"]);
  const clean = ids.filter((id) => UUID.test(id));
  if (!clean.length) return { ok: false, error: "Nothing selected." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("approve_expenses", { p_ids: clean, p_note: note?.trim() || null });
  if (error) return { ok: false, error: cleanError(error.message) };
  after(() => notifyApproved(clean));
  refresh();
  clean.forEach((id) => revalidatePath(`/expenses/${id}`));
  return { ok: true, count: Number(data ?? 0) };
}

export async function rejectExpense(id: string, reason: string): Promise<Result> {
  await requireProfile(["approver"]);
  if (!reason.trim()) return { ok: false, error: "Please give a reason so the submitter can fix it." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("reject_expense", { p_id: id, p_reason: reason.trim().slice(0, 1000) });
  if (error) return { ok: false, error: cleanError(error.message) };
  after(() => notifyRejected(id));
  refresh();
  revalidatePath(`/expenses/${id}`);
  return { ok: true };
}

export async function reimburseExpenses(input: {
  ids: string[];
  method: PayoutMethod;
  paidOn: string;
  reference?: string;
  note?: string;
}): Promise<Result> {
  await requireProfile(["accounts"]);
  const clean = input.ids.filter((id) => UUID.test(id));
  if (!clean.length) return { ok: false, error: "Nothing selected." };
  if (!["cash", "upi", "bank_transfer"].includes(input.method)) return { ok: false, error: "Choose how it was paid." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.paidOn)) return { ok: false, error: "Pick the payment date." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("reimburse_expenses", {
    p_ids: clean,
    p_method: input.method,
    p_paid_on: input.paidOn,
    p_reference: input.reference?.trim().slice(0, 200) || null,
    p_note: input.note?.trim().slice(0, 1000) || null,
  });
  if (error) return { ok: false, error: cleanError(error.message) };
  after(() => notifyReimbursed(clean));
  refresh();
  clean.forEach((id) => revalidatePath(`/expenses/${id}`));
  return { ok: true, count: Number(data ?? 0) };
}

// ---------- Vendors ----------

export type VendorInput = {
  name: string;
  contact_name?: string;
  phone?: string;
  email?: string;
  gstin?: string;
  upi_id?: string;
  account_holder?: string;
  bank_name?: string;
  account_number?: string;
  ifsc?: string;
  notes?: string;
};

function cleanVendor(v: VendorInput): { ok: true; row: Record<string, string | null> } | { ok: false; error: string } {
  const t = (s: string | undefined, max = 160) => (s ?? "").trim().slice(0, max) || null;
  const row = {
    name: t(v.name),
    contact_name: t(v.contact_name),
    phone: t(v.phone, 20),
    email: t(v.email)?.toLowerCase() ?? null,
    gstin: t(v.gstin, 15)?.toUpperCase() ?? null,
    upi_id: t(v.upi_id)?.toLowerCase() ?? null,
    account_holder: t(v.account_holder),
    bank_name: t(v.bank_name),
    account_number: t(v.account_number, 20)?.replace(/\s+/g, "") ?? null,
    ifsc: t(v.ifsc, 11)?.toUpperCase() ?? null,
    notes: t(v.notes, 1000),
  };
  if (!row.name || row.name.length < 2) return { ok: false, error: "Enter the vendor's name." };
  if (row.upi_id && !/^[\w.\-]{2,256}@[a-z][a-z0-9.\-]{1,64}$/i.test(row.upi_id)) return { ok: false, error: "That UPI ID doesn't look right." };
  if (row.account_number && !/^\d{6,20}$/.test(row.account_number)) return { ok: false, error: "Account number should be 6–20 digits." };
  if (row.ifsc && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(row.ifsc)) return { ok: false, error: "IFSC should look like HDFC0001234." };
  if (row.gstin && !/^[0-9A-Z]{15}$/.test(row.gstin)) return { ok: false, error: "GSTIN should be 15 characters." };
  if (row.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email)) return { ok: false, error: "That email doesn't look right." };
  return { ok: true, row };
}

export async function createVendor(input: VendorInput): Promise<{ ok: true; vendor: { id: string; name: string } } | { ok: false; error: string }> {
  const me = await requireProfile();
  const res = cleanVendor(input);
  if (!res.ok) return res;
  const supabase = await createClient();
  const { data, error } = await supabase.from("vendors").insert({ ...res.row, created_by: me.id }).select("id, name").single();
  if (error) return { ok: false, error: error.code === "23505" ? "A vendor with that name already exists — pick it from the list." : error.message };
  revalidatePath("/vendors");
  return { ok: true, vendor: data };
}

export async function updateVendor(id: string, input: VendorInput & { active?: boolean }): Promise<Result> {
  await requireProfile();
  if (!UUID.test(id)) return { ok: false, error: "Invalid vendor." };
  const res = cleanVendor(input);
  if (!res.ok) return res;
  const supabase = await createClient();
  const patch: Record<string, unknown> = { ...res.row };
  if (typeof input.active === "boolean") patch.active = input.active;
  const { data, error } = await supabase.from("vendors").update(patch).eq("id", id).select("id");
  if (error) return { ok: false, error: error.code === "23505" ? "Another vendor already has that name." : error.message };
  if (!data?.length) return { ok: false, error: "Only the person who added this vendor, approvers or accounts can edit it." };
  revalidatePath("/vendors");
  return { ok: true };
}
