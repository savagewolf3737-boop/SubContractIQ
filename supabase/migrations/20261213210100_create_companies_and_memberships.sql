-- Companies and who belongs to them. Created together because each table's
-- access rule depends on the membership table.
create table public.companies (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(btrim(name)) between 2 and 120),
  status     text not null default 'active' check (status in ('active', 'suspended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.company_memberships (
  company_id uuid not null references public.companies (id) on delete restrict,
  user_id    uuid not null references auth.users (id) on delete restrict,
  role       text not null check (role in ('owner', 'member')),
  created_at timestamptz not null default now(),
  primary key (company_id, user_id),
  -- MVP rule: one company per user. Drop this constraint to allow more later.
  constraint one_company_per_user unique (user_id)
);

alter table public.companies enable row level security;
alter table public.company_memberships enable row level security;

-- The single place that answers "which companies may this user act for?".
-- A suspended company is never returned, so every rule built on this refuses it.
create function private.my_company_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select m.company_id
  from public.company_memberships m
  join public.companies c on c.id = m.company_id
  where m.user_id = (select auth.uid()) and c.status = 'active'
$$;

create function private.my_owned_company_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select m.company_id
  from public.company_memberships m
  join public.companies c on c.id = m.company_id
  where m.user_id = (select auth.uid()) and m.role = 'owner' and c.status = 'active'
$$;

revoke execute on function private.my_company_ids() from public;
revoke execute on function private.my_owned_company_ids() from public;
grant execute on function private.my_company_ids() to authenticated;
grant execute on function private.my_owned_company_ids() to authenticated;

-- Supabase grants everything on new tables by default. Remove it, then grant
-- only what the app needs. There is no insert or delete from the browser, and
-- "status" and "role" can never be changed from the browser.
revoke all on public.companies, public.company_memberships from public, anon, authenticated;
grant select on public.companies, public.company_memberships to authenticated;
grant update (name) on public.companies to authenticated;

create policy companies_select on public.companies
  for select to authenticated
  using (id in (select private.my_company_ids()));

create policy companies_update_by_owner on public.companies
  for update to authenticated
  using (id in (select private.my_owned_company_ids()))
  with check (id in (select private.my_owned_company_ids()));

create policy memberships_select on public.company_memberships
  for select to authenticated
  using (company_id in (select private.my_company_ids()));

create trigger companies_updated_at before update on public.companies
  for each row execute function private.set_updated_at();
