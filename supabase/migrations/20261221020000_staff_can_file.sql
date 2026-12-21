-- Approvers (founders) and accounts can file petty expenses in any category, like heads do in theirs.
-- Self-approval stays blocked (approve_expenses), so the other founder approves a founder's expense.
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
  if public.my_role() not in ('approver', 'accounts') and not (p_category_id = any (public.my_category_ids())) then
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
