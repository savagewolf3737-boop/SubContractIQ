-- Manual rollback. NOT a migration: run it only deliberately, after a backup.
-- Removes enforcement. The two new columns are kept on purpose: they are harmless to the old
-- code, and keeping them means no information is lost and the new webhook keeps working.
begin;
drop trigger if exists subcontractors_require_access on public.subcontractors;
drop trigger if exists documents_require_access on public.documents;
drop function if exists public.my_access();
drop function if exists private.require_access();
drop function if exists private.company_has_access(uuid);
commit;
