-- Catch mistyped years, and stop new documents being added to an archived
-- subcontractor. Existing documents stay editable.
alter table public.documents
  add constraint documents_dates_sensible check (
    (issue_date is null or issue_date between date '1990-01-01' and date '2100-12-31') and
    (expiry_date is null or expiry_date between date '1990-01-01' and date '2100-12-31')
  );

-- Runs with the caller's own rights, so Row Level Security still applies.
create function private.refuse_archived_subcontractor() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.subcontractor_id = old.subcontractor_id then
    return new;
  end if;
  if exists (select 1 from public.subcontractors s
             where s.id = new.subcontractor_id and s.archived_at is not null) then
    raise exception 'That subcontractor is archived. Restore it first.' using errcode = '23514';
  end if;
  return new;
end $$;
revoke execute on function private.refuse_archived_subcontractor() from public;

create trigger documents_refuse_archived_subcontractor
  before insert or update on public.documents
  for each row execute function private.refuse_archived_subcontractor();
