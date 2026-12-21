-- Team members (category heads included) see only the expenses they submitted.
-- Approvers (founders) and accounts still see everything.
-- Heads keep their category budgets on the dashboard as totals only (my_budget_totals), never individual expenses.

create or replace function public.can_view_expense(p_expense_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_staff() or exists (
    select 1 from public.expenses e
    where e.id = p_expense_id and e.user_id = auth.uid()
  )
$$;

drop policy if exists expenses_read on public.expenses;
create policy expenses_read on public.expenses
  for select to authenticated using (user_id = auth.uid() or public.is_staff());

-- Budget totals for the categories the caller heads (and those categories' events).
-- Spend counts everything not rejected or withdrawn; category spend is limited to the budget period.
create or replace function public.my_budget_totals()
returns table (kind text, id uuid, committed numeric, paid numeric, pending numeric, item_count int)
language sql
stable
security definer
set search_path = public
as $$
  select 'category', c.id,
    coalesce(sum(e.amount), 0),
    coalesce(sum(e.amount) filter (where e.status = 'reimbursed'), 0),
    coalesce(sum(e.amount) filter (where e.status = 'submitted'), 0),
    count(e.id)::int
  from public.categories c
  left join public.expenses e
    on e.category_id = c.id
   and e.status not in ('rejected', 'withdrawn')
   and (c.budget_start is null or e.expense_date >= c.budget_start)
   and (c.budget_end is null or e.expense_date <= c.budget_end)
  where c.id = any (public.my_category_ids())
  group by c.id
  union all
  select 'event', ev.id,
    coalesce(sum(e.amount), 0),
    coalesce(sum(e.amount) filter (where e.status = 'reimbursed'), 0),
    coalesce(sum(e.amount) filter (where e.status = 'submitted'), 0),
    count(e.id)::int
  from public.events ev
  left join public.expenses e on e.event_id = ev.id and e.status not in ('rejected', 'withdrawn')
  where ev.category_id = any (public.my_category_ids())
  group by ev.id
$$;

revoke all on function public.my_budget_totals() from public, anon;
grant execute on function public.my_budget_totals() to authenticated;
