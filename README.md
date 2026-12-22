# NEXIS Expenses

Petty-expense submission, approval and payment for the NEXIS team (day-to-day spends; salaries, rent, security and large purchases stay outside it). Next.js 16 (App Router) + Supabase (Postgres, Auth, Storage) + Resend, styled with the nexisschool.com design system.

## How it works

| Role | Who | Can |
|---|---|---|
| **Category head** (role `member` + one or more categories) | the person running Events, Campus Life, VON or Academics | add expenses only in their categories; see **only the expenses they submitted**, plus each of their categories' budget and total spent (totals only, via `my_budget_totals()`); add vendors |
| **Approver** | Ritesh, Aman (founders) | approve/reject (never their own), see everything, reports, CSV, manage team, category heads, categories, events and budgets. Can also be a head to file expenses |
| **Accounts** | Summit | see everything; the payment queue (grouped per person or vendor, with their UPI/bank details); record payment as cash / UPI / bank transfer with UTR; edit vendor details; manage categories, events and budgets (each category can default to "pay the vendor") |

Approvers and accounts can also add expenses in any category (a founder's own expense is approved by the other founder). A member with no category assigned can sign in but cannot add expenses.

Each expense says who gets paid: **Reimburse me** (the head paid by cash/UPI) or **Pay the vendor** (accounts pays the vendor directly). Vendors are a shared directory with contact, GSTIN, UPI and bank details; heads can add them inline while submitting.

**Budgets** — each category has a budget for a period (defaults to the financial year, 1 Apr–31 Mar) and each event can have its own budget. Spend counts everything submitted, approved or paid (rejected/withdrawn don't count). Budget cards on the overview and reports show spent, paid, awaiting approval and what's left.

Workflow: `submitted → approved → paid`, or `submitted → rejected → (edit) → submitted`, or `withdrawn` by the submitter.
Every step is logged in an activity trail on the expense.

**Emails (Resend)** — new or resubmitted expense → approvers; approved → accounts + submitter; rejected → submitter; paid → submitter.

**Attachments** — photos are resized (max 1600px) and re-encoded as WebP in the browser before upload (a 4 MB phone photo becomes ~60–300 KB); PDFs/docs up to 5 MB. Files live in the private Supabase Storage bucket `receipts` and are served with short-lived signed URLs.

**Security** — Row-level security on every table. Heads only see their categories' expenses (and their own); approvers and accounts see all. All status changes go through `SECURITY DEFINER` Postgres functions that check the caller's role, so the browser can never set workflow fields directly. Public sign-up is disabled; approvers invite people from **Team**.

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
| `ELASTICEMAIL_API_KEY` | Elastic Email API key; used for all email when set (domain `em.nexisschool.com` is verified). Open/click tracking is turned off |
| `RESEND_API_KEY` | Fallback only, used when `ELASTICEMAIL_API_KEY` is empty |
| `EMAIL_FROM` | `NEXIS Expenses <expenses@em.nexisschool.com>` |
| `NEXT_PUBLIC_APP_URL` | public URL, used in email links |
