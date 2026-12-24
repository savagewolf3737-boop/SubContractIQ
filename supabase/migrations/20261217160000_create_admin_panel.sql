-- Private admin panel (platform administrators only).
-- Rules: admin identity lives in the database; every admin function checks it AND a multi-factor
-- (aal2) session; every call is audited; administrators get counts, dates and status only,
-- never subcontractor or document details. No new access is granted on customer tables.

create table public.platform_admins (
  user_id    uuid primary key references auth.users (id) on delete restrict,
  created_at timestamptz not null default now()
);
-- Rows are added only by the owner, in the SQL editor. No screen can add one.
alter table public.platform_admins enable row level security;
revoke all on public.platform_admins from public, anon, authenticated;

create table public.admin_audit_events (
  id          bigint generated always as identity primary key,
  admin_id    uuid not null,
  action      text not null check (action in ('viewed_overview', 'listed_companies', 'suspended_company', 'reactivated_company')),
  company_id  uuid references public.companies (id) on delete restrict,
  reason      text,
  occurred_at timestamptz not null default now()
);
alter table public.admin_audit_events enable row level security;
revoke all on public.admin_audit_events from public, anon, authenticated;

-- Refuses anyone who is not a platform administrator on a multi-factor session.
create function private.assert_admin() returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null
     or not exists (select 1 from public.platform_admins a where a.user_id = me)
     or coalesce(auth.jwt() ->> 'aal', '') <> 'aal2' then
    raise exception 'Not permitted' using errcode = '42501';
  end if;
  return me;
end $$;
revoke execute on function private.assert_admin() from public, anon, authenticated;

create function public.admin_overview()
returns table (companies_active int, companies_suspended int, subcontractors int, documents int, signups_last_7_days int)
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.assert_admin();
begin
  insert into public.admin_audit_events (admin_id, action) values (me, 'viewed_overview');
  return query select
    (select count(*)::int from public.companies where status = 'active'),
    (select count(*)::int from public.companies where status = 'suspended'),
    (select count(*)::int from public.subcontractors),
    (select count(*)::int from public.documents),
    (select count(*)::int from auth.users where created_at > now() - interval '7 days');
end $$;

create function public.admin_companies()
returns table (id uuid, name text, owner_email text, status text, created_at timestamptz,
               subcontractors int, documents int, last_activity timestamptz)
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.assert_admin();
begin
  insert into public.admin_audit_events (admin_id, action) values (me, 'listed_companies');
  return query
    select c.id, c.name,
      (select u.email from public.company_memberships m join auth.users u on u.id = m.user_id
        where m.company_id = c.id and m.role = 'owner' limit 1),
      c.status, c.created_at,
      (select count(*)::int from public.subcontractors s where s.company_id = c.id),
      (select count(*)::int from public.documents d where d.company_id = c.id),
      (select max(a.occurred_at) from public.audit_events a where a.company_id = c.id)
    from public.companies c
    order by c.created_at desc;
end $$;

create function public.admin_set_company_status(target_company uuid, new_status text, reason text)
returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.assert_admin();
begin
  if new_status not in ('active', 'suspended') then
    raise exception 'Status must be active or suspended' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(reason, ''))) < 10 then
    raise exception 'A written reason of at least 10 characters is required' using errcode = '22023';
  end if;
  update public.companies set status = new_status where id = target_company;
  if not found then
    raise exception 'Company not found' using errcode = 'P0002';
  end if;
  insert into public.admin_audit_events (admin_id, action, company_id, reason)
  values (me, case when new_status = 'suspended' then 'suspended_company' else 'reactivated_company' end,
          target_company, btrim(reason));
end $$;

revoke execute on function public.admin_overview() from public, anon;
revoke execute on function public.admin_companies() from public, anon;
revoke execute on function public.admin_set_company_status(uuid, text, text) from public, anon;
grant execute on function public.admin_overview() to authenticated;
grant execute on function public.admin_companies() to authenticated;
grant execute on function public.admin_set_company_status(uuid, text, text) to authenticated;
