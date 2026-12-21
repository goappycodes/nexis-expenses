-- Petty-expense categories and recurring NEXIS events, from how petty cash was actually spent
-- (cash pool + HDFC 5994 petty account, FY 2025-26 and 2026-27). Major spends (salaries,
-- security, legal, sponsorships, hoardings, bulk printing) stay outside this app.

alter table public.categories add column if not exists description text;

-- Admissions: school visits and admission marketing have their own budget (Aman's note).
insert into public.categories (name, sort_order, budget_start, budget_end)
select 'Admissions', 50, date '2026-04-01', date '2027-03-31'
where not exists (select 1 from public.categories where lower(name) = 'admissions');

update public.categories c set description = d.description, sort_order = d.sort_order
from (values
  ('Events', 10, 'Flagship events: Biznex, Pitchtank, NexMUN, Udaan, Parents'' Conclave, Nexx Connect. Mementoes, trophies, decor, food, transport for them.'),
  ('Campus Life', 20, 'Campus festivals and student activities (Freshers, Diwali, Saraswati Puja, outings, sports turfs) plus day-to-day campus running: refreshments, office supplies, small repairs, cleaning, fuel.'),
  ('VON', 30, 'Voice of NEXIS and its clubs, e.g. One Person Club.'),
  ('Academics', 40, 'Industry visits, masterclasses and guest sessions, hackathons, School of AI.'),
  ('Admissions', 50, 'School visits and fetes, admission marketing, brochures and printables, local media, influencer gifting.')
) as d(name, sort_order, description)
where lower(c.name) = lower(d.name);

insert into public.events (name, category_id)
select e.name, c.id
from (values
  ('Biznex', 'Events'),
  ('Pitchtank', 'Events'),
  ('NexMUN', 'Events'),
  ('Udaan', 'Events'),
  ('Parents'' Conclave', 'Events'),
  ('Nexx Connect', 'Events'),
  ('Orientation & Freshers'' Day', 'Campus Life'),
  ('Diwali', 'Campus Life'),
  ('Saraswati Puja', 'Campus Life'),
  ('Holi', 'Campus Life'),
  ('Independence Day', 'Campus Life'),
  ('Teachers'' Day', 'Campus Life'),
  ('Christmas', 'Campus Life'),
  ('Masterchef', 'Campus Life'),
  ('Student outing', 'Campus Life'),
  ('Voice of NEXIS', 'VON'),
  ('One Person Club', 'VON'),
  ('Industry visit', 'Academics'),
  ('Masterclass / guest session', 'Academics'),
  ('AI Hackathon', 'Academics'),
  ('School fete', 'Admissions')
) as e(name, category)
join public.categories c on lower(c.name) = lower(e.category)
where not exists (select 1 from public.events x where lower(x.name) = lower(e.name));
