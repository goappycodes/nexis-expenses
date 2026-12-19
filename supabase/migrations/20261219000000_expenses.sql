-- =====================================================================
-- NEXIS Expenses — schema, row-level security, workflow functions, storage
--
-- Roles
--   member    submits expenses, sees only their own
--   approver  (Ritesh, Aman) approves/rejects, sees everything, manages team
--   accounts  (Sumit) reimburses approved expenses, sees everything
--
-- Workflow
--   submitted -> approved -> reimbursed
--   submitted -> rejected -> (edited) -> submitted
--   submitted -> withdrawn (by the submitter)
--
-- All status changes go through SECURITY DEFINER functions below, so the
-- browser never updates workflow columns directly.
-- =====================================================================

-- ---------- Types ----------
do $$ begin
  create type public.app_role as enum ('member', 'approver', 'accounts');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.expense_status as enum ('submitted', 'approved', 'rejected', 'reimbursed', 'withdrawn');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.spend_method as enum ('cash', 'upi');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.payout_method as enum ('cash', 'upi', 'bank_transfer');
exception when duplicate_object then null; end $$;

-- ---------- Profiles ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text not null default '',
  phone text,
  role public.app_role not null default 'member',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    'member' -- roles are only ever granted by an approver (or the bootstrap script)
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Role of the signed-in user (NULL for inactive users / anon).
create or replace function public.my_role()
returns public.app_role
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid() and active
$$;

create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.my_role() in ('approver', 'accounts'), false)
$$;

-- ---------- Payout details (where a member wants to be reimbursed) ----------
create table if not exists public.payout_details (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  preferred_method public.payout_method not null default 'upi',
  upi_id text,
  account_holder text,
  bank_name text,
  account_number text,
  ifsc text,
  updated_at timestamptz not null default now()
);

-- ---------- Lookups ----------
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  active boolean not null default true,
  sort_order int not null default 100,
  created_at timestamptz not null default now()
);

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  event_date date,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

insert into public.categories (name, sort_order) values
  ('Travel', 10),
  ('Food & Refreshments', 20),
  ('Printing & Stationery', 30),
  ('Venue & Logistics', 40),
  ('Marketing & Promotions', 50),
  ('Software & Subscriptions', 60),
  ('Office Supplies', 70),
  ('Guest & Speaker', 80),
  ('Miscellaneous', 999)
on conflict (name) do nothing;

-- ---------- Expenses ----------
create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  ref_no bigint generated always as identity (start with 1001) unique,
  user_id uuid not null references public.profiles (id),
  title text not null check (char_length(title) between 2 and 200),
  description text,
  expense_date date not null,
  amount numeric(12, 2) not null check (amount > 0),
  payment_method public.spend_method not null,
  category_id uuid not null references public.categories (id),
  event_id uuid references public.events (id),
  status public.expense_status not null default 'submitted',
  submitted_at timestamptz not null default now(),

  approved_by uuid references public.profiles (id),
  approved_at timestamptz,
  approval_note text,

  rejected_by uuid references public.profiles (id),
  rejected_at timestamptz,
  rejection_reason text,

  reimbursed_by uuid references public.profiles (id),
  reimbursed_at timestamptz,
  reimbursed_on date,
  reimbursement_method public.payout_method,
  reimbursement_reference text,
  reimbursement_note text,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists expenses_user_idx on public.expenses (user_id);
create index if not exists expenses_status_idx on public.expenses (status);
create index if not exists expenses_date_idx on public.expenses (expense_date desc);
create index if not exists expenses_category_idx on public.expenses (category_id);
create index if not exists expenses_event_idx on public.expenses (event_id);

create table if not exists public.expense_attachments (
  id uuid primary key default gen_random_uuid(),
  expense_id uuid not null references public.expenses (id) on delete cascade,
  storage_path text not null unique,
  file_name text not null,
  mime_type text,
  size_bytes bigint,
  uploaded_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now()
);
create index if not exists expense_attachments_expense_idx on public.expense_attachments (expense_id);

create table if not exists public.expense_activity (
  id bigint generated always as identity primary key,
  expense_id uuid not null references public.expenses (id) on delete cascade,
  actor_id uuid references public.profiles (id),
  action text not null,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists expense_activity_expense_idx on public.expense_activity (expense_id, created_at);

-- ---------- Flat view for lists, search, filters and reports ----------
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
  e.updated_at
from public.expenses e
join public.profiles p on p.id = e.user_id
join public.categories c on c.id = e.category_id
left join public.events ev on ev.id = e.event_id
left join public.profiles ap on ap.id = e.approved_by
left join public.profiles rp on rp.id = e.reimbursed_by;

-- ---------- updated_at ----------
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists profiles_touch on public.profiles;
create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();
drop trigger if exists expenses_touch on public.expenses;
create trigger expenses_touch before update on public.expenses
  for each row execute function public.touch_updated_at();
drop trigger if exists payout_touch on public.payout_details;
create trigger payout_touch before update on public.payout_details
  for each row execute function public.touch_updated_at();

-- =====================================================================
-- Row-level security
-- =====================================================================
alter table public.profiles enable row level security;
alter table public.payout_details enable row level security;
alter table public.categories enable row level security;
alter table public.events enable row level security;
alter table public.expenses enable row level security;
alter table public.expense_attachments enable row level security;
alter table public.expense_activity enable row level security;

-- Profiles: everyone on the team can see names; users edit only name/phone.
drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles
  for select to authenticated using (true);

drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

revoke update on public.profiles from authenticated;
grant update (full_name, phone) on public.profiles to authenticated;

-- Payout details: owner manages; approvers and accounts can read.
drop policy if exists payout_read on public.payout_details;
create policy payout_read on public.payout_details
  for select to authenticated using (user_id = auth.uid() or public.is_staff());

drop policy if exists payout_insert on public.payout_details;
create policy payout_insert on public.payout_details
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists payout_update on public.payout_details;
create policy payout_update on public.payout_details
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Categories & events: readable by all, managed by approvers.
drop policy if exists categories_read on public.categories;
create policy categories_read on public.categories
  for select to authenticated using (true);
drop policy if exists categories_write on public.categories;
create policy categories_write on public.categories
  for all to authenticated
  using (public.my_role() = 'approver') with check (public.my_role() = 'approver');

drop policy if exists events_read on public.events;
create policy events_read on public.events
  for select to authenticated using (true);
drop policy if exists events_write on public.events;
create policy events_write on public.events
  for all to authenticated
  using (public.my_role() = 'approver') with check (public.my_role() = 'approver');

-- Expenses: read own, staff read all. No direct writes (functions only).
drop policy if exists expenses_read on public.expenses;
create policy expenses_read on public.expenses
  for select to authenticated using (user_id = auth.uid() or public.is_staff());
revoke insert, update, delete on public.expenses from authenticated, anon;

drop policy if exists attachments_read on public.expense_attachments;
create policy attachments_read on public.expense_attachments
  for select to authenticated using (
    public.is_staff()
    or exists (select 1 from public.expenses e where e.id = expense_id and e.user_id = auth.uid())
  );
revoke insert, update, delete on public.expense_attachments from authenticated, anon;

drop policy if exists activity_read on public.expense_activity;
create policy activity_read on public.expense_activity
  for select to authenticated using (
    public.is_staff()
    or exists (select 1 from public.expenses e where e.id = expense_id and e.user_id = auth.uid())
  );
revoke insert, update, delete on public.expense_activity from authenticated, anon;

-- =====================================================================
-- Workflow functions
-- =====================================================================

-- Inserts attachment rows from a JSON array of
-- {storage_path, file_name, mime_type, size_bytes}. Paths must live in the
-- caller's own folder: <uid>/<expense_id>/...
create or replace function public._add_attachments(p_expense_id uuid, p_attachments jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  a jsonb;
  v_prefix text := auth.uid()::text || '/' || p_expense_id::text || '/';
begin
  if p_attachments is null then return; end if;
  for a in select * from jsonb_array_elements(p_attachments) loop
    if left(a ->> 'storage_path', length(v_prefix)) <> v_prefix then
      raise exception 'Attachment path is outside your folder';
    end if;
    insert into public.expense_attachments (expense_id, storage_path, file_name, mime_type, size_bytes, uploaded_by)
    values (
      p_expense_id,
      a ->> 'storage_path',
      coalesce(nullif(a ->> 'file_name', ''), 'attachment'),
      a ->> 'mime_type',
      nullif(a ->> 'size_bytes', '')::bigint,
      auth.uid()
    )
    on conflict (storage_path) do nothing;
  end loop;
end;
$$;
revoke all on function public._add_attachments(uuid, jsonb) from public, anon, authenticated;

create or replace function public.create_expense(
  p_id uuid,
  p_title text,
  p_description text,
  p_expense_date date,
  p_amount numeric,
  p_payment_method public.spend_method,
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
  if public.my_role() is null then
    raise exception 'Your account is not active';
  end if;
  if p_expense_date > current_date + 1 then
    raise exception 'Expense date cannot be in the future';
  end if;

  insert into public.expenses (id, user_id, title, description, expense_date, amount, payment_method, category_id, event_id)
  values (coalesce(p_id, gen_random_uuid()), auth.uid(), trim(p_title), nullif(trim(p_description), ''),
          p_expense_date, p_amount, p_payment_method, p_category_id, p_event_id)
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
  p_payment_method public.spend_method,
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
  if p_expense_date > current_date + 1 then
    raise exception 'Expense date cannot be in the future';
  end if;

  update public.expenses set
    title = trim(p_title),
    description = nullif(trim(p_description), ''),
    expense_date = p_expense_date,
    amount = p_amount,
    payment_method = p_payment_method,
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

create or replace function public.withdraw_expense(p_id uuid)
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
    raise exception 'Only pending or rejected expenses can be withdrawn';
  end if;
  update public.expenses set status = 'withdrawn' where id = p_id;
  insert into public.expense_activity (expense_id, actor_id, action) values (p_id, auth.uid(), 'withdrawn');
end;
$$;

create or replace function public.delete_attachment(p_attachment_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_path text;
begin
  select a.storage_path into v_path
  from public.expense_attachments a
  join public.expenses e on e.id = a.expense_id
  where a.id = p_attachment_id
    and e.user_id = auth.uid()
    and e.status in ('submitted', 'rejected');
  if v_path is null then
    raise exception 'Attachment cannot be removed';
  end if;
  delete from public.expense_attachments where id = p_attachment_id;
  return v_path;
end;
$$;

-- Approvers approve anything still submitted, except their own expenses
-- (the other approver approves those).
create or replace function public.approve_expenses(p_ids uuid[], p_note text default null)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count int;
begin
  if public.my_role() is distinct from 'approver' then
    raise exception 'Only approvers can approve expenses';
  end if;
  if exists (select 1 from public.expenses where id = any (p_ids) and user_id = auth.uid()) then
    raise exception 'You cannot approve your own expense';
  end if;

  with done as (
    update public.expenses set
      status = 'approved',
      approved_by = auth.uid(),
      approved_at = now(),
      approval_note = nullif(trim(p_note), '')
    where id = any (p_ids) and status = 'submitted'
    returning id
  ), logged as (
    insert into public.expense_activity (expense_id, actor_id, action, note)
    select id, auth.uid(), 'approved', nullif(trim(p_note), '') from done
    returning 1
  )
  select count(*) into v_count from logged;

  return v_count;
end;
$$;

create or replace function public.reject_expense(p_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v public.expenses;
begin
  if public.my_role() is distinct from 'approver' then
    raise exception 'Only approvers can reject expenses';
  end if;
  if coalesce(trim(p_reason), '') = '' then
    raise exception 'Please give a reason';
  end if;
  select * into v from public.expenses where id = p_id for update;
  if not found then raise exception 'Expense not found'; end if;
  if v.status not in ('submitted', 'approved') then
    raise exception 'This expense can no longer be rejected';
  end if;
  update public.expenses set
    status = 'rejected',
    rejected_by = auth.uid(),
    rejected_at = now(),
    rejection_reason = trim(p_reason),
    approved_by = null,
    approved_at = null,
    approval_note = null
  where id = p_id;
  insert into public.expense_activity (expense_id, actor_id, action, note)
  values (p_id, auth.uid(), 'rejected', trim(p_reason));
end;
$$;

create or replace function public.reimburse_expenses(
  p_ids uuid[],
  p_method public.payout_method,
  p_paid_on date,
  p_reference text default null,
  p_note text default null
)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count int;
begin
  if public.my_role() is distinct from 'accounts' then
    raise exception 'Only accounts can record reimbursements';
  end if;

  with done as (
    update public.expenses set
      status = 'reimbursed',
      reimbursed_by = auth.uid(),
      reimbursed_at = now(),
      reimbursed_on = coalesce(p_paid_on, current_date),
      reimbursement_method = p_method,
      reimbursement_reference = nullif(trim(p_reference), ''),
      reimbursement_note = nullif(trim(p_note), '')
    where id = any (p_ids) and status = 'approved'
    returning id
  ), logged as (
    insert into public.expense_activity (expense_id, actor_id, action, note)
    select id, auth.uid(), 'reimbursed',
      concat_ws(' · ', replace(p_method::text, '_', ' '), nullif(trim(p_reference), ''), nullif(trim(p_note), ''))
    from done
    returning 1
  )
  select count(*) into v_count from logged;

  return v_count;
end;
$$;

grant execute on function
  public.create_expense(uuid, text, text, date, numeric, public.spend_method, uuid, uuid, jsonb),
  public.update_expense(uuid, text, text, date, numeric, public.spend_method, uuid, uuid, jsonb),
  public.withdraw_expense(uuid),
  public.delete_attachment(uuid),
  public.approve_expenses(uuid[], text),
  public.reject_expense(uuid, text),
  public.reimburse_expenses(uuid[], public.payout_method, date, text, text),
  public.my_role(),
  public.is_staff()
to authenticated;

-- =====================================================================
-- Storage: private "receipts" bucket, files under <uid>/<expense_id>/...
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit)
values ('receipts', 'receipts', false, 10485760)
on conflict (id) do update set public = false, file_size_limit = 10485760;

drop policy if exists receipts_upload_own on storage.objects;
create policy receipts_upload_own on storage.objects
  for insert to authenticated
  with check (bucket_id = 'receipts' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists receipts_read on storage.objects;
create policy receipts_read on storage.objects
  for select to authenticated
  using (bucket_id = 'receipts' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_staff()));

drop policy if exists receipts_delete_own on storage.objects;
create policy receipts_delete_own on storage.objects
  for delete to authenticated
  using (bucket_id = 'receipts' and (storage.foldername(name))[1] = auth.uid()::text);
