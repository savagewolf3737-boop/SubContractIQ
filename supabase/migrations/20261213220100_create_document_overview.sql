-- Document status is worked out from the expiry date every time it is read.
--   expired  : the expiry date is before today
--   expiring : today up to 30 days ahead
--   valid    : more than 30 days ahead
--   no_expiry: no date recorded (never counted as valid)
create function private.document_status(expiry date, today date) returns text
language sql immutable set search_path = '' as $$
  select case
    when expiry is null then 'no_expiry'
    when expiry < today then 'expired'
    when expiry <= today + 30 then 'expiring'
    else 'valid'
  end
$$;
revoke execute on function private.document_status(date, date) from public;
grant execute on function private.document_status(date, date) to authenticated;

-- security_invoker makes the view obey the caller's Row Level Security.
-- Without it the view would show every company's documents.
create view public.document_overview with (security_invoker = true) as
  select d.id, d.company_id, d.subcontractor_id,
         s.name as subcontractor_name,
         (s.archived_at is not null) as subcontractor_archived,
         d.category, d.title, d.reference, d.issue_date, d.expiry_date, d.archived_at,
         private.document_status(d.expiry_date, (now() at time zone 'Europe/London')::date) as status
  from public.documents d
  join public.subcontractors s on s.company_id = d.company_id and s.id = d.subcontractor_id;

revoke all on public.document_overview from public, anon, authenticated;
grant select on public.document_overview to authenticated;
