-- Fix: admin_companies() failed on the real project with
--   42804 structure of query does not match function result type
--   Returned type character varying(255) does not match expected type text in column 3.
-- Cause: column 3 (owner_email) returned auth.users.email, which Supabase declares as varchar(255),
-- while the function declares the column as text. PL/pgSQL requires an exact type match.
-- The local test database had declared that column as text, so the mismatch was never seen until now.
-- Fix: cast to text. Same signature, same return columns, same checks: nothing else changes.
create or replace function public.admin_companies()
returns table (id uuid, name text, owner_email text, status text, created_at timestamptz,
               subcontractors int, documents int, last_activity timestamptz, subscription_status text)
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.assert_admin();
begin
  insert into public.admin_audit_events (admin_id, action) values (me, 'listed_companies');
  return query
    select c.id, c.name,
      (select u.email::text from public.company_memberships m join auth.users u on u.id = m.user_id
        where m.company_id = c.id and m.role = 'owner' limit 1),
      c.status, c.created_at,
      (select count(*)::int from public.subcontractors s where s.company_id = c.id),
      (select count(*)::int from public.documents d where d.company_id = c.id),
      (select max(a.occurred_at) from public.audit_events a where a.company_id = c.id),
      (select cs.status from public.company_subscriptions cs where cs.company_id = c.id)
    from public.companies c
    order by c.created_at desc;
end $$;

-- Re-state the grants so they are correct whatever state the function was in.
revoke execute on function public.admin_companies() from public, anon;
grant execute on function public.admin_companies() to authenticated;
