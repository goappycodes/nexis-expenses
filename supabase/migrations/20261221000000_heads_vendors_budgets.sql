-- =====================================================================
-- Category heads, vendors and budgets
--
-- * Categories (Events, Campus Life, VON, Academics) each have one or more
--   heads. A head submits expenses only in their categories and sees only
--   those categories' expenses, budgets and reports. Approvers (founders) and
--   accounts see everything.
-- * Vendors: an expense can be paid back to the person who spent it
--   (payee = self) or paid by accounts straight to a vendor (payee = vendor).
-- * Budgets: per category for a date range, and per event.
-- =====================================================================

-- ---------- Categories: the four NEXIS categories + budgets ----------
alter table public.categories
  add column if not exists budget numeric(14, 2) check (budget is null or budget >= 0),
  add column if not exists budget_start date,
  add column if not exists budget_end date;

-- Replace the generic starter categories (only those never used).
delete from public.categories c
where c.name in ('Travel', 'Food & Refreshments', 'Printing & Stationery', 'Venue & Logistics',
                 'Marketing & Promotions', 'Software & Subscriptions', 'Office Supplies',
                 'Guest & Speaker', 'Miscellaneous')
  and not exists (select 1 from public.expenses e where e.category_id = c.id);

-- Budget period defaults to the current Indian financial year (Apr–Mar).
insert into public.categories (name, sort_order, budget_start, budget_end)
select v.name, v.sort_order,
  make_date(extract(year from current_date - interval '3 months')::int, 4, 1),
  make_date(extract(year from current_date - interval '3 months')::int + 1, 3, 31)
from (values ('Events', 10), ('Campus Life', 20), ('VON', 30), ('Academics', 40)) as v(name, sort_order)
on conflict (name) do nothing;

-- ---------- Events: belong to a category, optional budget ----------
alter table public.events
  add column if not exists category_id uuid references public.categories (id),
  add column if not exists budget numeric(14, 2) check (budget is null or budget >= 0);

-- ---------- Category heads ----------
create table if not exists public.category_heads (
  category_id uuid not null references public.categories (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (category_id, user_id)
);
create index if not exists category_heads_user_idx on public.category_heads (user_id);

create or replace function public.my_category_ids()
returns uuid[]
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(array_agg(h.category_id), '{}')
  from public.category_heads h
  join public.profiles p on p.id = h.user_id and p.active
  where h.user_id = auth.uid()
$$;

-- ---------- Vendors ----------
create table if not exists public.vendors (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 160),
  contact_name text,
  phone text,
  email text,
  gstin text,
  upi_id text,
  account_holder text,
  bank_name text,
  account_number text,
  ifsc text,
  notes text,
  active boolean not null default true,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists vendors_name_unique on public.vendors (lower(name));

drop trigger if exists vendors_touch on public.vendors;
create trigger vendors_touch before update on public.vendors
  for each row execute function public.touch_updated_at();

-- ---------- Expenses: payee + vendor ----------
do $$ begin
  create type public.payee_type as enum ('self', 'vendor');
exception when duplicate_object then null; end $$;

alter table public.expenses
  add column if not exists payee public.payee_type not null default 'self',
  add column if not exists vendor_id uuid references public.vendors (id);
alter table public.expenses alter column payment_method drop not null;
alter table public.expenses drop constraint if exists expenses_payee_check;
alter table public.expenses add constraint expenses_payee_check check (
  (payee = 'self' and payment_method is not null) or (payee = 'vendor' and vendor_id is not null)
);
create index if not exists expenses_vendor_idx on public.expenses (vendor_id);

-- Who may see an expense: its submitter, a head of its category, or staff.
create or replace function public.can_view_expense(p_expense_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_staff() or exists (
    select 1 from public.expenses e
    where e.id = p_expense_id
      and (e.user_id = auth.uid() or e.category_id = any (public.my_category_ids()))
  )
$$;

-- View: append the new columns (existing column order must be kept).
create or replace view public.expense_list
with (security_invoker = true)
as
select
  e.id,
  e.ref_no,
  'EXP-' || lpad(e.ref_no::text, 4, '0') as ref,
  e.user_id,
  p.full_name as member_name,
  p.email as member_email,
  e.title,
  e.description,
  e.expense_date,
  e.amount,
  e.payment_method,
  e.category_id,
  c.name as category_name,
  e.event_id,
  ev.name as event_name,
  e.status,
  e.submitted_at,
  e.approved_by,
  ap.full_name as approved_by_name,
  e.approved_at,
  e.rejected_at,
  e.rejection_reason,
  e.reimbursed_by,
  rp.full_name as reimbursed_by_name,
  e.reimbursed_at,
  e.reimbursed_on,
  e.reimbursement_method,
  e.reimbursement_reference,
  (select count(*) from public.expense_attachments a where a.expense_id = e.id)::int as attachment_count,
  e.created_at,
  e.updated_at,
  e.payee,
  e.vendor_id,
  v.name as vendor_name
from public.expenses e
join public.profiles p on p.id = e.user_id
join public.categories c on c.id = e.category_id
left join public.events ev on ev.id = e.event_id
left join public.profiles ap on ap.id = e.approved_by
left join public.profiles rp on rp.id = e.reimbursed_by
left join public.vendors v on v.id = e.vendor_id;

-- =====================================================================
-- Row-level security
-- =====================================================================
alter table public.category_heads enable row level security;
alter table public.vendors enable row level security;

drop policy if exists heads_read on public.category_heads;
create policy heads_read on public.category_heads
  for select to authenticated using (true);
drop policy if exists heads_write on public.category_heads;
create policy heads_write on public.category_heads
  for all to authenticated
  using (public.my_role() = 'approver') with check (public.my_role() = 'approver');

-- Vendors: everyone signed in can see and add vendors (needed when submitting);
-- the creator and staff can edit.
drop policy if exists vendors_read on public.vendors;
create policy vendors_read on public.vendors
  for select to authenticated using (public.my_role() is not null);
drop policy if exists vendors_insert on public.vendors;
create policy vendors_insert on public.vendors
  for insert to authenticated with check (public.my_role() is not null and created_by = auth.uid());
drop policy if exists vendors_update on public.vendors;
create policy vendors_update on public.vendors
  for update to authenticated
  using (public.is_staff() or created_by = auth.uid())
  with check (public.is_staff() or created_by = auth.uid());

-- Heads see their categories' expenses.
drop policy if exists expenses_read on public.expenses;
create policy expenses_read on public.expenses
  for select to authenticated using (
    user_id = auth.uid() or public.is_staff() or category_id = any (public.my_category_ids())
  );

drop policy if exists attachments_read on public.expense_attachments;
create policy attachments_read on public.expense_attachments
  for select to authenticated using (public.can_view_expense(expense_id));

drop policy if exists activity_read on public.expense_activity;
create policy activity_read on public.expense_activity
  for select to authenticated using (public.can_view_expense(expense_id));

drop policy if exists receipts_read on storage.objects;
create policy receipts_read on storage.objects
  for select to authenticated
  using (
    bucket_id = 'receipts'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.is_staff()
      or exists (
        select 1 from public.expense_attachments a
        where a.storage_path = name and public.can_view_expense(a.expense_id)
      )
    )
  );

-- =====================================================================
-- Workflow functions (new signatures with payee + vendor)
-- =====================================================================
drop function if exists public.create_expense(uuid, text, text, date, numeric, public.spend_method, uuid, uuid, jsonb);
drop function if exists public.update_expense(uuid, text, text, date, numeric, public.spend_method, uuid, uuid, jsonb);

-- Approvers may file in any category; everyone else only where they are head.
create or replace function public._check_can_file(p_category_id uuid, p_event_id uuid)
returns void
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_event_category uuid;
begin
  if public.my_role() is null then
    raise exception 'Your account is not active';
  end if;
  if not exists (select 1 from public.categories where id = p_category_id and active) then
    raise exception 'Choose an active category';
  end if;
  if public.my_role() <> 'approver' and not (p_category_id = any (public.my_category_ids())) then
    raise exception 'You can only add expenses to categories you head';
  end if;
  if p_event_id is not null then
    select category_id into v_event_category from public.events where id = p_event_id;
    if not found then raise exception 'Event not found'; end if;
    if v_event_category is not null and v_event_category <> p_category_id then
      raise exception 'That event belongs to a different category';
    end if;
  end if;
end;
$$;
revoke all on function public._check_can_file(uuid, uuid) from public, anon, authenticated;

create or replace function public.create_expense(
  p_id uuid,
  p_title text,
  p_description text,
  p_expense_date date,
  p_amount numeric,
  p_payee public.payee_type,
  p_payment_method public.spend_method,
  p_vendor_id uuid,
  p_category_id uuid,
  p_event_id uuid,
  p_attachments jsonb default '[]'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public._check_can_file(p_category_id, p_event_id);
  if p_expense_date > current_date + 1 then
    raise exception 'Expense date cannot be in the future';
  end if;

  insert into public.expenses (id, user_id, title, description, expense_date, amount, payee, payment_method, vendor_id, category_id, event_id)
  values (coalesce(p_id, gen_random_uuid()), auth.uid(), trim(p_title), nullif(trim(p_description), ''),
          p_expense_date, p_amount, p_payee,
          case when p_payee = 'self' then p_payment_method end,
          p_vendor_id, p_category_id, p_event_id)
  returning id into p_id;

  perform public._add_attachments(p_id, p_attachments);

  insert into public.expense_activity (expense_id, actor_id, action)
  values (p_id, auth.uid(), 'submitted');

  return p_id;
end;
$$;

create or replace function public.update_expense(
  p_id uuid,
  p_title text,
  p_description text,
  p_expense_date date,
  p_amount numeric,
  p_payee public.payee_type,
  p_payment_method public.spend_method,
  p_vendor_id uuid,
  p_category_id uuid,
  p_event_id uuid,
  p_attachments jsonb default '[]'::jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v public.expenses;
begin
  select * into v from public.expenses where id = p_id for update;
  if not found or v.user_id <> auth.uid() then
    raise exception 'Expense not found';
  end if;
  if v.status not in ('submitted', 'rejected') then
    raise exception 'Only submitted or rejected expenses can be edited';
  end if;
  perform public._check_can_file(p_category_id, p_event_id);
  if p_expense_date > current_date + 1 then
    raise exception 'Expense date cannot be in the future';
  end if;

  update public.expenses set
    title = trim(p_title),
    description = nullif(trim(p_description), ''),
    expense_date = p_expense_date,
    amount = p_amount,
    payee = p_payee,
    payment_method = case when p_payee = 'self' then p_payment_method end,
    vendor_id = p_vendor_id,
    category_id = p_category_id,
    event_id = p_event_id,
    status = 'submitted',
    submitted_at = case when v.status = 'rejected' then now() else submitted_at end,
    rejected_by = null,
    rejected_at = null,
    rejection_reason = null
  where id = p_id;

  perform public._add_attachments(p_id, p_attachments);

  insert into public.expense_activity (expense_id, actor_id, action)
  values (p_id, auth.uid(), case when v.status = 'rejected' then 'resubmitted' else 'edited' end);
end;
$$;

grant execute on function
  public.create_expense(uuid, text, text, date, numeric, public.payee_type, public.spend_method, uuid, uuid, uuid, jsonb),
  public.update_expense(uuid, text, text, date, numeric, public.payee_type, public.spend_method, uuid, uuid, uuid, jsonb),
  public.my_category_ids(),
  public.can_view_expense(uuid)
to authenticated;
