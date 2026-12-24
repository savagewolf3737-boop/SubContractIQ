create table public.subcontractors (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references public.companies (id) on delete restrict,
  name         text not null check (char_length(btrim(name)) between 1 and 160),
  trade        text check (char_length(trade) <= 120),
  contact_name text check (char_length(contact_name) <= 120),
  email        text check (char_length(email) <= 254),
  phone        text check (char_length(phone) <= 40),
  archived_at  timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  -- Lets child tables require "same company" through a composite foreign key.
  unique (company_id, id)
);

alter table public.subcontractors enable row level security;

revoke all on public.subcontractors from public, anon, authenticated;
grant select on public.subcontractors to authenticated;
grant insert (company_id, name, trade, contact_name, email, phone)
  on public.subcontractors to authenticated;
-- company_id is deliberately absent: a record can never move between companies.
grant update (name, trade, contact_name, email, phone, archived_at)
  on public.subcontractors to authenticated;

create policy subcontractors_select on public.subcontractors
  for select to authenticated
  using (company_id in (select private.my_company_ids()));

create policy subcontractors_insert on public.subcontractors
  for insert to authenticated
  with check (company_id in (select private.my_company_ids()));

create policy subcontractors_update on public.subcontractors
  for update to authenticated
  using (company_id in (select private.my_company_ids()))
  with check (company_id in (select private.my_company_ids()));

create trigger subcontractors_updated_at before update on public.subcontractors
  for each row execute function private.set_updated_at();
