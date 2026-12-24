-- Metadata about stored files. Uploads are NOT enabled: the browser can only
-- read this table. A later, server-side upload function will write to it.
create table public.document_files (
  id                uuid primary key default gen_random_uuid(),
  company_id        uuid not null references public.companies (id) on delete restrict,
  document_id       uuid not null,
  storage_path      text not null unique,
  original_filename text not null check (char_length(original_filename) between 1 and 255),
  mime_type         text not null check (mime_type in ('application/pdf', 'image/jpeg', 'image/png')),
  size_bytes        bigint not null check (size_bytes > 0 and size_bytes <= 10485760),
  scan_status       text not null default 'pending'
                      check (scan_status in ('pending', 'clean', 'infected', 'failed')),
  created_at        timestamptz not null default now(),
  foreign key (company_id, document_id)
    references public.documents (company_id, id) on delete restrict,
  -- A file must be stored under its own company's folder.
  check (storage_path like company_id::text || '/%')
);

create index document_files_by_document on public.document_files (company_id, document_id);

alter table public.document_files enable row level security;

revoke all on public.document_files from public, anon, authenticated;
grant select on public.document_files to authenticated;

create policy document_files_select on public.document_files
  for select to authenticated
  using (company_id in (select private.my_company_ids()));
