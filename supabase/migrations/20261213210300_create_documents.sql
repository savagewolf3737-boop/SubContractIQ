-- A record of a document the customer says they hold. Nothing here is verified.
-- Status (valid / expiring / expired) is calculated from expiry_date, never stored.
create table public.documents (
  id               uuid primary key default gen_random_uuid(),
  company_id       uuid not null references public.companies (id) on delete restrict,
  subcontractor_id uuid not null,
  category         text not null check (category in (
                     'public_liability', 'employers_liability', 'professional_indemnity',
                     'cis', 'certification', 'health_and_safety', 'other')),
  title            text not null check (char_length(btrim(title)) between 1 and 160),
  reference        text check (char_length(reference) <= 120),
  issue_date       date,
  expiry_date      date,
  archived_at      timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (company_id, id),
  foreign key (company_id, subcontractor_id)
    references public.subcontractors (company_id, id) on delete restrict,
  check (issue_date is null or expiry_date is null or expiry_date >= issue_date)
);

create index documents_by_expiry on public.documents (company_id, expiry_date)
  where archived_at is null;
create index documents_by_subcontractor on public.documents (company_id, subcontractor_id);

alter table public.documents enable row level security;

revoke all on public.documents from public, anon, authenticated;
grant select on public.documents to authenticated;
grant insert (company_id, subcontractor_id, category, title, reference, issue_date, expiry_date)
  on public.documents to authenticated;
grant update (subcontractor_id, category, title, reference, issue_date, expiry_date, archived_at)
  on public.documents to authenticated;

create policy documents_select on public.documents
  for select to authenticated
  using (company_id in (select private.my_company_ids()));

create policy documents_insert on public.documents
  for insert to authenticated
  with check (company_id in (select private.my_company_ids()));

create policy documents_update on public.documents
  for update to authenticated
  using (company_id in (select private.my_company_ids()))
  with check (company_id in (select private.my_company_ids()));

create trigger documents_updated_at before update on public.documents
  for each row execute function private.set_updated_at();
