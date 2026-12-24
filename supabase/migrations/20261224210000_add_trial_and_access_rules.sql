-- Card-first 7-day trial (run by Stripe) and read-only access without a subscription.
-- EXISTING companies are grandfathered: billing_required = false, access exactly as before.
-- NEW companies get billing_required = true. No existing row is updated by hand, nothing is
-- written to company_subscriptions rows, and companies.status (admin suspend) is untouched.
-- The browser cannot change billing_required: only companies.name is granted for update.
alter table public.companies add column billing_required boolean not null default false;
alter table public.companies alter column billing_required set default true;

alter table public.company_subscriptions add column cancel_at_period_end boolean not null default false;

-- past_due keeps access while Stripe retries the card.
create function private.company_has_access(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.companies c where c.id = target and not c.billing_required)
      or exists (select 1 from public.company_subscriptions s
                 where s.company_id = target and s.status in ('active', 'trialing', 'past_due'))
$$;
revoke execute on function private.company_has_access(uuid) from public, anon, authenticated;

-- Runs in addition to Row Level Security; it only ever refuses more.
-- Other companies' rows are left for RLS to refuse, so nothing is revealed about them.
create function private.require_access() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.company_id in (select private.my_company_ids())
     and not private.company_has_access(new.company_id) then
    raise exception 'A free trial or subscription is needed to make changes. See the Account page.'
      using errcode = '42501';
  end if;
  return new;
end $$;
revoke execute on function private.require_access() from public, anon, authenticated;

create trigger subcontractors_require_access before insert or update on public.subcontractors
  for each row execute function private.require_access();
create trigger documents_require_access before insert or update on public.documents
  for each row execute function private.require_access();

create function public.my_access()
returns table (has_access boolean, has_subscribed boolean, cancel_at_period_end boolean)
language sql stable security definer set search_path = '' as $$
  select private.company_has_access(m.company_id), s.company_id is not null, coalesce(s.cancel_at_period_end, false)
  from public.company_memberships m
  left join public.company_subscriptions s on s.company_id = m.company_id
  where m.user_id = auth.uid()
$$;
revoke execute on function public.my_access() from public, anon;
grant execute on function public.my_access() to authenticated;
