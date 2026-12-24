-- Who changed what, and when. IDs only: no names, file names or contents.
-- Written by triggers; nobody can add, change or remove entries from the browser.
create table public.audit_events (
  id          bigint generated always as identity primary key,
  company_id  uuid not null references public.companies (id) on delete restrict,
  actor_id    uuid,
  action      text not null check (action in ('created', 'updated', 'archived', 'restored')),
  entity      text not null,
  entity_id   uuid not null,
  occurred_at timestamptz not null default now()
);

create index audit_events_by_company on public.audit_events (company_id, occurred_at desc);

alter table public.audit_events enable row level security;

revoke all on public.audit_events from public, anon, authenticated;
grant select on public.audit_events to authenticated;

create policy audit_events_select_by_owner on public.audit_events
  for select to authenticated
  using (company_id in (select private.my_owned_company_ids()));

create function private.write_audit_event() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  after_row  jsonb := to_jsonb(new);
  before_row jsonb;
  what       text := 'created';
begin
  if tg_op = 'UPDATE' then
    before_row := to_jsonb(old);
    what := case
      when before_row ->> 'archived_at' is null and after_row ->> 'archived_at' is not null then 'archived'
      when before_row ->> 'archived_at' is not null and after_row ->> 'archived_at' is null then 'restored'
      else 'updated'
    end;
  end if;

  insert into public.audit_events (company_id, actor_id, action, entity, entity_id)
  values (
    coalesce(after_row ->> 'company_id', after_row ->> 'id')::uuid,
    auth.uid(), what, tg_table_name, (after_row ->> 'id')::uuid
  );
  return new;
end $$;
revoke execute on function private.write_audit_event() from public;

create trigger companies_audit after insert or update on public.companies
  for each row execute function private.write_audit_event();
create trigger subcontractors_audit after insert or update on public.subcontractors
  for each row execute function private.write_audit_event();
create trigger documents_audit after insert or update on public.documents
  for each row execute function private.write_audit_event();
