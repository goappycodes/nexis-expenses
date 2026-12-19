"use server";

import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireProfile } from "@/lib/auth";
import { notifyApproved, notifyReimbursed, notifyRejected, notifySubmitted } from "@/lib/email";
import { todayIST } from "@/lib/format";
import type { PayoutMethod, SpendMethod } from "@/lib/types";

export type AttachmentInput = { storage_path: string; file_name: string; mime_type: string; size_bytes: number };

export type ExpenseInput = {
  id: string;
  title: string;
  description: string;
  expense_date: string;
  amount: string;
  payment_method: SpendMethod;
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
  if (!["cash", "upi"].includes(input.payment_method)) return { ok: false, error: "Choose cash or UPI." };
  if (!UUID.test(input.category_id)) return { ok: false, error: "Choose a category." };
  if (input.event_id && !UUID.test(input.event_id)) return { ok: false, error: "Choose a valid event." };

  const supabase = await createClient();
  const params = {
    p_title: input.title.trim().slice(0, 200),
    p_description: input.description.trim().slice(0, 4000),
    p_expense_date: input.expense_date,
    p_amount: Math.round(amount * 100) / 100,
    p_payment_method: input.payment_method,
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
