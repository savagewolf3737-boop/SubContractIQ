-- Billing state, written only by the Stripe webhook (server side, service role in an Edge Function).
-- Kept separate from companies.status, which stays an administrative control.
create table public.company_subscriptions (
  company_id             uuid primary key references public.companies (id) on delete restrict,
  stripe_customer_id     text not null,
  stripe_subscription_id text,
  status                 text not null check (status in
    ('incomplete', 'incomplete_expired', 'trialing', 'active', 'past_due', 'canceled', 'unpaid', 'paused')),
  current_period_end     timestamptz,
  updated_at             timestamptz not null default now()
);
alter table public.company_subscriptions enable row level security;
revoke all on public.company_subscriptions from public, anon, authenticated;

create trigger company_subscriptions_updated_at before update on public.company_subscriptions
  for each row execute function private.set_updated_at();

-- What the signed-in owner may see about their own billing (works even if the company is suspended).
create function public.my_subscription()
returns table (status text, current_period_end timestamptz)
language sql stable security definer set search_path = '' as $$
  select s.status, s.current_period_end
  from public.company_subscriptions s
  join public.company_memberships m on m.company_id = s.company_id
  where m.user_id = auth.uid() and m.role = 'owner'
$$;
revoke execute on function public.my_subscription() from public, anon;
grant execute on function public.my_subscription() to authenticated;

-- Admin list now also shows the subscription state (a status word only).
drop function public.admin_companies();
create function public.admin_companies()
returns table (id uuid, name text, owner_email text, status text, created_at timestamptz,
               subcontractors int, documents int, last_activity timestamptz, subscription_status text)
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
      (select max(a.occurred_at) from public.audit_events a where a.company_id = c.id),
      (select cs.status from public.company_subscriptions cs where cs.company_id = c.id)
    from public.companies c
    order by c.created_at desc;
end $$;
revoke execute on function public.admin_companies() from public, anon;
grant execute on function public.admin_companies() to authenticated;
