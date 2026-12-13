-- A private bucket with no access rules for signed-in or anonymous users, so
-- every upload, download and listing from the browser is refused. Do not add
-- storage policies until malware scanning exists (docs/PRODUCTION-BLOCKERS.md).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('company-documents', 'company-documents', false, 10485760,
        array['application/pdf', 'image/jpeg', 'image/png']);
