export type Role = "member" | "approver" | "accounts";
export type ExpenseStatus = "submitted" | "approved" | "rejected" | "reimbursed" | "withdrawn";
export type SpendMethod = "cash" | "upi";
export type PayoutMethod = "cash" | "upi" | "bank_transfer";
export type Payee = "self" | "vendor";

export type Profile = {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  role: Role;
  active: boolean;
  created_at: string;
};

export type PayoutDetails = {
  user_id: string;
  preferred_method: PayoutMethod;
  upi_id: string | null;
  account_holder: string | null;
  bank_name: string | null;
  account_number: string | null;
  ifsc: string | null;
  updated_at: string;
};

export type Category = {
  id: string;
  name: string;
  active: boolean;
  sort_order: number;
  description?: string | null;
  /** Who this category is usually paid to; the expense form preselects it. */
  default_payee?: Payee | null;
  budget?: number | null;
  budget_start?: string | null;
  budget_end?: string | null;
};
export type EventItem = {
  id: string;
  name: string;
  event_date: string | null;
  active: boolean;
  category_id?: string | null;
  budget?: number | null;
};

export type Vendor = {
  id: string;
  name: string;
  contact_name: string | null;
  phone: string | null;
  email: string | null;
  gstin: string | null;
  upi_id: string | null;
  account_holder: string | null;
  bank_name: string | null;
  account_number: string | null;
  ifsc: string | null;
  notes: string | null;
  active: boolean;
  created_by: string | null;
  created_at: string;
};

export type ExpenseRow = {
  id: string;
  ref_no: number;
  ref: string;
  user_id: string;
  member_name: string;
  member_email: string;
  title: string;
  description: string | null;
  expense_date: string;
  amount: number;
  payment_method: SpendMethod | null;
  payee: Payee;
  vendor_id: string | null;
  vendor_name: string | null;
  category_id: string;
  category_name: string;
  event_id: string | null;
  event_name: string | null;
  status: ExpenseStatus;
  submitted_at: string;
  approved_by: string | null;
  approved_by_name: string | null;
  approved_at: string | null;
  rejected_at: string | null;
  rejection_reason: string | null;
  reimbursed_by: string | null;
  reimbursed_by_name: string | null;
  reimbursed_at: string | null;
  reimbursed_on: string | null;
  reimbursement_method: PayoutMethod | null;
  reimbursement_reference: string | null;
  attachment_count: number;
  created_at: string;
  updated_at: string;
};

export type Attachment = {
  id: string;
  expense_id: string;
  storage_path: string;
  file_name: string;
  mime_type: string | null;
  size_bytes: number | null;
  created_at: string;
};

export type Activity = {
  id: number;
  expense_id: string;
  actor_id: string | null;
  action: string;
  note: string | null;
  created_at: string;
};

export type ActionState = { ok?: boolean; error?: string; message?: string } | null;
