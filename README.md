# NEXIS Expenses

Expense submission, approval and reimbursement for the NEXIS team. Next.js 16 (App Router) + Supabase (Postgres, Auth, Storage) + Resend, styled with the nexisschool.com design system.

## How it works

| Role | Who | Can |
|---|---|---|
| **Member** | every team member | submit expenses with bills, edit/withdraw until approved, set UPI/bank details, see own history |
| **Approver** | Ritesh, Aman | everything a member can, plus approve/reject (never their own expense), see all expenses, reports, CSV export, manage team, categories and events |
| **Accounts** | Sumit | everything a member can, plus the reimbursement queue (grouped per person with their payout details), record payments as cash / UPI / bank transfer with UTR, payout history |

Workflow: `submitted → approved → reimbursed`, or `submitted → rejected → (edit) → submitted`, or `withdrawn` by the submitter.
Every step is logged in an activity trail on the expense.

**Emails (Resend)** — new or resubmitted expense → approvers; approved → accounts + submitter; rejected → submitter; reimbursed → submitter.

**Attachments** — photos are resized (max 1600px) and re-encoded as WebP in the browser before upload (a 4 MB phone photo becomes ~60–300 KB); PDFs/docs up to 5 MB. Files live in the private Supabase Storage bucket `receipts` and are served with short-lived signed URLs.

**Security** — Row-level security on every table. Members only see their own expenses; staff see all. All status changes go through `SECURITY DEFINER` Postgres functions that check the caller's role, so the browser can never set workflow fields directly. Public sign-up is disabled; approvers invite people from **Team**.

## Setup

1. Apply `supabase/migrations/*.sql` to the Supabase project (SQL editor or `supabase db push`).
2. Copy `.env.example` to `.env.local` and fill it in.
3. `npm install && npm run dev`
4. Bootstrap the first approver, then invite everyone else from **Team**:
   ```
   node --env-file=.env.local scripts/create-user.mjs you@nexisschool.com "Your Name" approver
   ```

## Environment

| Variable | |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | publishable (anon) key |
| `SUPABASE_SECRET_KEY` | secret / service-role key — server only |
| `RESEND_API_KEY` | Resend key (domain `resend.nexisschool.com` is verified) |
| `EMAIL_FROM` | e.g. `NEXIS Expenses <expenses@resend.nexisschool.com>` |
| `NEXT_PUBLIC_APP_URL` | public URL, used in email links |
