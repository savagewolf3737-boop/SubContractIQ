-- The only way to create a company. The caller becomes its owner.
create function public.create_company(company_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me     uuid := auth.uid();
  new_id uuid;
begin
  if me is null then
    raise exception 'You must be signed in' using errcode = '42501';
  end if;
  if not exists (select 1 from auth.users u where u.id = me and u.email_confirmed_at is not null) then
    raise exception 'Confirm your email address first' using errcode = '42501';
  end if;
  if exists (select 1 from public.company_memberships m where m.user_id = me) then
    raise exception 'You already belong to a company' using errcode = '23505';
  end if;

  insert into public.companies (name) values (btrim(company_name)) returning id into new_id;
  insert into public.company_memberships (company_id, user_id, role) values (new_id, me, 'owner');
  return new_id;
end $$;

-- Tells the signed-in user about their own membership, including when the
-- company is suspended (the normal tables then show them nothing).
create function public.my_account()
returns table (company_id uuid, company_name text, company_status text, role text)
language sql stable security definer set search_path = '' as $$
  select c.id, c.name, c.status, m.role
  from public.company_memberships m
  join public.companies c on c.id = m.company_id
  where m.user_id = auth.uid()
$$;

revoke execute on function public.create_company(text) from public, anon;
revoke execute on function public.my_account() from public, anon;
grant execute on function public.create_company(text) to authenticated;
grant execute on function public.my_account() to authenticated;
