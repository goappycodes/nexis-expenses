-- Accounts (Summit) can manage categories, events and budgets, like the founders.
-- Team and category heads stay founders-only.
drop policy if exists categories_write on public.categories;
create policy categories_write on public.categories
  for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

drop policy if exists events_write on public.events;
create policy events_write on public.events
  for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

-- Who a category is usually paid to; the expense form preselects it (still changeable).
alter table public.categories add column if not exists default_payee public.payee_type;

-- Repair and Maintenance: requested by accounts; usually paid straight to the vendor.
insert into public.categories (name, sort_order, description, default_payee, budget_start, budget_end)
values (
  'Repair and Maintenance',
  60,
  'Repairs and upkeep of the campus: electrical, plumbing, carpentry, painting, AC and appliance service, inverter/battery, pest control.',
  'vendor',
  '2026-04-01',
  '2027-03-31'
)
on conflict (name) do update set default_payee = excluded.default_payee;

-- Campus Life no longer covers repairs.
update public.categories
set description = 'Campus festivals and student activities (Freshers, Diwali, Saraswati Puja, outings, sports turfs) plus day-to-day campus running: refreshments, office supplies, cleaning, fuel.'
where name = 'Campus Life';
